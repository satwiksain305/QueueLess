import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from unittest.mock import Mock
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql

from app.db.models import Queue, Ticket
from app.db.session import get_engine, get_session_factory
from app.main import create_app
from app.queue_engine import allocation_for_join, estimate, waiting_metrics
from app.security.auth import VerifiedOwner, get_current_owner


@pytest.mark.parametrize(
    ("status", "count", "expected"),
    [("waiting", 0, 0), ("waiting", 3, 3), ("called", 3, None)],
)
def test_waiting_metrics_uses_one_scoped_aggregate(status, count, expected):
    db = Mock()
    oldest = datetime.now(UTC)
    db.execute.return_value.one.return_value = (count, oldest)
    ticket = Ticket(queue_id=uuid4(), status=status, service_position=7)
    assert waiting_metrics(db, ticket) == (expected, oldest)
    db.execute.assert_called_once()
    query = db.execute.call_args.args[0].compile(dialect=postgresql.dialect())
    assert "FILTER (WHERE" in str(query)
    assert "min(" in str(query)
    assert set(query.params.values()) == {ticket.queue_id, "waiting", 7}


def test_join_allocates_independent_token_and_position_only_below_capacity():
    db = Mock()
    queue = Queue(id=uuid4(), next_token=5, next_position=9)
    db.scalar.return_value = 199
    customer = uuid4()
    instant = datetime.now(UTC)
    ticket = allocation_for_join(db, queue, customer, instant)
    assert (ticket.token_number, ticket.service_position) == (5, 9)
    assert ticket.customer_session_id == customer
    assert ticket.queue_id == queue.id
    db.scalar.return_value = 200
    with pytest.raises(HTTPException) as exc:
        allocation_for_join(db, queue, uuid4(), instant)
    assert exc.value.status_code == 409
    assert (queue.next_token, queue.next_position) == (6, 10)


def test_estimate_uses_observed_duration_and_early_buffer():
    now = datetime.now(UTC)
    pulse, result = estimate(now, 3, None, now, None, [500, 600, 700], 300, 300, "open")
    assert pulse == "moving_steadily"
    assert result["estimated_wait_seconds"] == 1800
    assert result["window_end"] == now + timedelta(seconds=1500)
    assert result["window_start"] == now + timedelta(seconds=1200)


@pytest.mark.parametrize(
    ("intake", "elapsed", "expected"),
    [
        ("paused", 0, "insufficient_data"),
        ("open", 601, "delayed"),
    ],
)
def test_estimate_suppresses_unreliable_arrival_windows(intake, elapsed, expected):
    now = datetime.now(UTC)
    pulse, result = estimate(
        now, 4, None, now - timedelta(seconds=elapsed), None, [], 300, 300, intake
    )
    assert pulse == expected
    assert result["mode"] == "unavailable"


def test_public_contract_requires_customer_credential_or_database():
    with TestClient(create_app()) as client:
        paths = client.get("/openapi.json").json()["paths"]
        assert "/api/v1/public/cast/{cast_code}" in paths
        assert "/api/v1/queues/{queue_id}/call-next" in paths
        assert client.get(f"/api/v1/queues/{uuid4()}").status_code == 401


@pytest.fixture
def postgres_api(monkeypatch):
    database = os.getenv("QUEUELESS_TEST_DATABASE_URL")
    owner_id = os.getenv("QUEUELESS_TEST_OWNER_ID")
    if not database or not owner_id or os.getenv("QUEUELESS_RUN_POSTGRES_TESTS") != "1":
        pytest.skip("Opt in with a dedicated migrated PostgreSQL test project and fixture owner.")
    monkeypatch.setenv("QUEUELESS_DATABASE_URL", database)
    get_session_factory.cache_clear()
    get_engine.cache_clear()
    app = create_app()

    def authenticated():
        return VerifiedOwner(UUID(owner_id), None, uuid4())

    app.dependency_overrides[get_current_owner] = authenticated
    try:
        with TestClient(app) as client:
            yield client, app, authenticated
    finally:
        get_engine().dispose()
        get_session_factory.cache_clear()
        get_engine.cache_clear()


def test_postgres_queue_lifecycle(postgres_api):
    client, app, authenticated = postgres_api
    prefix = "/api/v1"

    def keyed(method, path, body=None, customer=None, key=None):
        headers = {"Idempotency-Key": key or str(uuid4())}
        if customer:
            headers["Authorization"] = f"Bearer {customer}"
        return client.request(method, prefix + path, json=body, headers=headers)

    creation = keyed(
        "POST", "/queues", {"name": f"Integration {uuid4()}", "flexturn_enabled": True}
    )
    assert creation.status_code == 201
    queue = creation.json()
    owner_path = "/queues/" + queue["queue_id"]
    join_path = "/public/queues/" + queue["join_code"] + "/join"
    assert keyed("POST", owner_path + "/intake", {"action": "open"}).status_code == 200
    assert keyed("POST", owner_path + "/call-next").json()["detail"] == "no_waiting_ticket"
    credentials = [
        client.post(prefix + "/public/customer-session").json()["credential"] for _ in range(3)
    ]
    keys = [str(uuid4()) for _ in credentials]

    def join(index):
        return keyed("POST", join_path, customer=credentials[index], key=keys[index])

    with ThreadPoolExecutor(max_workers=4) as executor:
        responses = list(executor.map(join, [0, 1, 2, 0]))
    assert all(response.status_code == 201 for response in responses)
    tickets = [response.json() for response in responses[:3]]
    assert responses[3].json() == tickets[0]
    assert {ticket["token"] for ticket in tickets} == {"001", "002", "003"}
    assert keyed("POST", join_path, customer=credentials[0]).status_code == 200
    earliest = min(tickets, key=lambda ticket: ticket["token"])
    index = tickets.index(earliest)
    ticket_path = "/tickets/" + earliest["ticket_id"]
    assert (
        client.get(
            prefix + ticket_path,
            headers={"Authorization": f"Bearer {credentials[(index + 1) % 3]}"},
        ).status_code
        == 404
    )
    assert keyed("POST", ticket_path + "/flexturn", customer=credentials[index]).status_code == 201
    assert keyed("POST", ticket_path + "/flexturn", customer=credentials[index]).status_code == 409
    waiting = client.get(prefix + owner_path).json()["waiting_tickets"]["items"]
    decision = owner_path + "/flexturn/" + waiting[0]["flexturn"]["request_id"] + "/decision"
    assert keyed("POST", decision, {"decision": "approve"}).status_code == 200
    assert keyed("POST", owner_path + "/intake", {"action": "pause"}).status_code == 200
    newcomer = client.post(prefix + "/public/customer-session").json()["credential"]
    assert keyed("POST", join_path, customer=newcomer).json()["detail"] == "queue_paused"

    with ThreadPoolExecutor(max_workers=2) as executor:
        calls = list(executor.map(lambda _: keyed("POST", owner_path + "/call-next"), range(2)))
    assert sorted(response.status_code for response in calls) == [200, 409]
    called = next(response.json() for response in calls if response.status_code == 200)
    assert called["token"] == "002"
    route = owner_path + "/tickets/" + called["ticket_id"] + "/transition"
    assert keyed("POST", route, {"action": "complete"}).status_code == 409
    assert keyed("POST", route, {"action": "start_service"}).status_code == 200
    cast = client.get(prefix + "/public/cast/" + queue["cast_code"]).json()
    assert set(cast) == {
        "queue_name",
        "intake_status",
        "current_token",
        "upcoming_tokens",
        "stage",
        "server_time",
        "queue_version",
    }
    assert cast["upcoming_tokens"] == ["003", "001"]
    assert keyed("POST", route, {"action": "complete"}).status_code == 200
    assert client.get(prefix + owner_path + "/events").json()["items"]

    assert keyed("POST", owner_path + "/intake", {"action": "resume"}).status_code == 200
    missed = keyed("POST", owner_path + "/call-next").json()
    assert missed["token"] == "003"
    missed_route = owner_path + "/tickets/" + missed["ticket_id"] + "/transition"
    assert keyed("POST", missed_route, {"action": "mark_missed"}).status_code == 200
    assert keyed("POST", missed_route, {"action": "recall"}).status_code == 200
    recalled = client.get(prefix + owner_path).json()["waiting_tickets"]["items"]
    assert [item["token"] for item in recalled] == ["001", "003"]
    assert recalled[1]["ticket_id"] == missed["ticket_id"]
    assert recalled[1]["called_at"] is None
    assert keyed("POST", missed_route, {"action": "recall"}).status_code == 409

    snapshot = client.get(
        prefix + ticket_path, headers={"Authorization": f"Bearer {credentials[index]}"}
    ).json()
    assert snapshot["people_ahead"] == 0
    assert snapshot["smart_arrival"]["mode"] == "head_over_now"
    joined = datetime.fromisoformat(snapshot["joined_at"])
    local_date = joined.astimezone(ZoneInfo(snapshot["timezone"])).date().isoformat()
    analytics = client.get(
        prefix + "/analytics",
        params={"from": local_date, "to": local_date, "queue_id": queue["queue_id"]},
    ).json()
    assert analytics["issued_count"] == 3
    assert analytics["customers_served"] == 1
    assert analytics["called_sample_count"] == 2
    assert analytics["completion_rate"] == pytest.approx(1 / 3)
    assert float(analytics["average_service_seconds"]) >= 0

    app.dependency_overrides[get_current_owner] = lambda: VerifiedOwner(uuid4(), None, uuid4())
    try:
        assert client.get(prefix + owner_path).status_code == 404
        assert keyed("POST", owner_path + "/call-next").status_code == 404
    finally:
        app.dependency_overrides[get_current_owner] = authenticated
