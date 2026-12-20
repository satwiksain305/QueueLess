import hashlib
import json
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.schemas import QueueCreate
from app.db.models import (
    Business,
    CustomerSession,
    FlexTurnRequest,
    IdempotencyKey,
    Queue,
    QueueEvent,
    Ticket,
)
from app.db.session import get_db, get_owner_db
from app.queue_engine import (
    ACTIVE,
    conflict,
    estimate,
    event,
    flex,
    move_to_tail,
    slot,
    transition,
    waiting,
)
from app.security.auth import VerifiedOwner, get_current_owner
from app.security.customer import digest_customer_credential, issue_customer_credential

router = APIRouter(prefix="/v1")
Owner = Annotated[VerifiedOwner, Depends(get_current_owner)]
OwnerDB = Annotated[Session, Depends(get_owner_db, scope="function")]
Key = Annotated[UUID, Header(alias="Idempotency-Key")]


def customer_db(db=Depends(get_db, scope="function")):
    try:
        yield db
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(503, "Queue storage temporarily unavailable.") from exc


DB = Annotated[Session, Depends(customer_db, scope="function")]


def now():
    return datetime.now(UTC)


def context(db, name, value):
    db.execute(
        text("SELECT set_config(:name, :value, true)"),
        {"name": f"queueless.{name}", "value": str(value)},
    )


def require(row):
    if row is None:
        raise HTTPException(404, "Not found.")
    return row


def owned(db, owner, queue_id, lock=False):
    query = select(Queue).join(Business).where(Queue.id == queue_id, Business.owner_id == owner.id)
    return require(db.scalar(query.with_for_update(of=Queue) if lock else query))


def public_queue(db, code, kind="join", lock=False):
    if not 1 <= len(code) <= 32:
        raise HTTPException(404, "Not found.")
    context(db, f"{kind}_code", code)
    column = Queue.join_code if kind == "join" else Queue.cast_code
    query = select(Queue).where(column == code)
    queue = require(db.scalar(query.with_for_update() if lock else query))
    context(db, "queue_id", queue.id)
    return queue


def identity(db, authorization, lock=False):
    parts = (authorization or "").split()
    if len(parts) != 2 or parts[0].lower() != "bearer" or len(parts[1]) != 43:
        raise HTTPException(401, "Customer credential required.")
    digest = digest_customer_credential(parts[1])
    context(db, "customer_digest", digest)
    query = select(CustomerSession).where(
        CustomerSession.credential_digest == digest, CustomerSession.expires_at > now()
    )
    session = db.scalar(query.with_for_update() if lock else query)
    if session is None:
        raise HTTPException(401, "Customer credential expired or invalid.")
    context(db, "customer_id", session.id)
    return session


Credential = Annotated[str | None, Header(alias="Authorization")]


def private_ticket(db, customer, ticket_id, lock=False):
    ticket = require(
        db.scalar(
            select(Ticket).where(Ticket.id == ticket_id, Ticket.customer_session_id == customer.id)
        )
    )
    context(db, "queue_id", ticket.queue_id)
    query = select(Queue).where(Queue.id == ticket.queue_id)
    queue = require(db.scalar(query.with_for_update() if lock else query))
    if lock:
        db.refresh(ticket)
    return queue, ticket


def replay(db, kind, actor_id, key, command):
    fingerprint = hashlib.sha256(json.dumps(command, sort_keys=True).encode()).hexdigest()
    claimed = db.execute(
        insert(IdempotencyKey)
        .values(
            actor_kind=kind,
            actor_id=actor_id,
            key=key,
            command_fingerprint=fingerprint,
            result_status=200,
            result_body={},
        )
        .on_conflict_do_nothing(constraint="uq_idempotency_actor_key")
        .returning(IdempotencyKey.id)
    ).scalar_one_or_none()
    if claimed is not None:
        return db.get(IdempotencyKey, claimed), False
    prior = db.scalar(
        select(IdempotencyKey).where(
            IdempotencyKey.actor_kind == kind,
            IdempotencyKey.actor_id == actor_id,
            IdempotencyKey.key == key,
        )
    )
    if prior:
        if prior.command_fingerprint != fingerprint:
            conflict("idempotency_key_reused")
        return prior, True
    raise HTTPException(503, "Request receipt unavailable.")


def owner_receipt(db, owner, key, queue, command):
    return replay(db, "owner", owner.id, key, [str(queue.id), *command])


def result(receipt, queue, response, ticket=None, status=200):
    data = {"queue_id": queue.id, "queue_version": queue.version}
    if ticket:
        data.update(ticket_id=ticket.id, token=token(ticket), status=ticket.status)
    receipt.result_body = jsonable_encoder(data)
    receipt.result_status = status
    response.status_code = status
    return receipt.result_body


def token(ticket):
    return f"{ticket.token_number:03d}" if ticket else None


def ticket_view(ticket, request):
    return dict(
        ticket_id=ticket.id,
        token=token(ticket),
        status=ticket.status,
        joined_at=ticket.joined_at,
        called_at=ticket.called_at,
        service_started_at=ticket.service_started_at,
        ended_at=ticket.ended_at,
        flexturn=dict(
            request_id=request.id,
            status=request.status,
            requested_at=request.requested_at,
            resolved_at=request.resolved_at,
        )
        if request
        else None,
    )


class Intake(BaseModel):
    action: Literal["open", "pause", "resume", "close"]


class Transition(BaseModel):
    action: Literal["start_service", "complete", "mark_missed", "recall", "cancel"]


class Decision(BaseModel):
    decision: Literal["approve", "decline"]


class SettingsPatch(BaseModel):
    name: str | None = Field(None, max_length=80)
    default_service_minutes: int | None = Field(None, ge=1, le=120)
    arrival_buffer_minutes: int | None = Field(None, ge=0, le=60)
    flexturn_enabled: bool | None = None


@router.post("/public/customer-session", status_code=201)
def bootstrap(db: DB):
    raw, digest = issue_customer_credential()
    expiry = now() + timedelta(days=7)
    context(db, "customer_digest", digest)
    db.add(CustomerSession(credential_digest=digest, expires_at=expiry))
    return {"credential": raw, "expires_at": expiry}


@router.get("/public/queues/{join_code}")
def join_page(join_code: str, db: DB):
    queue = public_queue(db, join_code)
    context(db, "public_business_id", queue.business_id)
    business = require(db.get(Business, queue.business_id))
    return dict(
        business_name=business.name, queue_name=queue.name, intake_status=queue.intake_status
    )


def active_customer_ticket(db, queue, customer):
    return db.scalar(
        select(Ticket).where(
            Ticket.queue_id == queue.id,
            Ticket.customer_session_id == customer.id,
            Ticket.status.in_(ACTIVE),
        )
    )


@router.get("/public/queues/{join_code}/my-ticket")
def my_ticket(join_code: str, db: DB, authorization: Credential = None):
    customer = identity(db, authorization)
    ticket = active_customer_ticket(db, public_queue(db, join_code), customer)
    return {"ticket_id": ticket.id if ticket else None}


@router.post("/public/queues/{join_code}/join", status_code=201)
def join(join_code: str, db: DB, key: Key, response: Response, authorization: Credential = None):
    customer = identity(db, authorization, lock=True)
    queue = public_queue(db, join_code, lock=True)
    receipt, repeated = replay(db, "customer", customer.id, key, ["join", str(queue.id)])
    if repeated:
        response.status_code = receipt.result_status
        return receipt.result_body
    existing = active_customer_ticket(db, queue, customer)
    if existing:
        return result(receipt, queue, response, existing)
    if queue.intake_status != "open":
        conflict(f"queue_{queue.intake_status}")
    active_count = db.scalar(
        select(func.count())
        .select_from(Ticket)
        .where(Ticket.queue_id == queue.id, Ticket.status.in_(ACTIVE))
    )
    if active_count >= 200:
        conflict("queue_full")
    ticket = Ticket(
        queue_id=queue.id,
        customer_session_id=customer.id,
        token_number=queue.next_token,
        joined_at=now(),
        status="waiting",
    )
    queue.next_token += 1
    move_to_tail(queue, ticket)
    customer.expires_at = now() + timedelta(days=7)
    db.add(ticket)
    db.flush()
    event(db, queue, "ticket_joined", "customer", customer.id, ticket)
    return result(receipt, queue, response, ticket, 201)


@router.get("/tickets/{ticket_id}")
def ticket_snapshot(ticket_id: UUID, db: DB, authorization: Credential = None):
    queue, ticket = private_ticket(db, identity(db, authorization), ticket_id)
    instant = now()
    ahead = None
    if ticket.status == "waiting":
        ahead = db.scalar(
            select(func.count())
            .select_from(Ticket)
            .where(
                Ticket.queue_id == queue.id,
                Ticket.status == "waiting",
                Ticket.service_position < ticket.service_position,
            )
        )
    samples = db.execute(
        select(Ticket.ended_at, Ticket.service_started_at)
        .where(
            Ticket.queue_id == queue.id,
            Ticket.status == "completed",
            Ticket.ended_at >= instant - timedelta(days=7),
        )
        .order_by(Ticket.ended_at.desc(), Ticket.id)
        .limit(10)
    ).all()
    oldest = db.scalar(
        select(func.min(Ticket.joined_at)).where(
            Ticket.queue_id == queue.id, Ticket.status == "waiting"
        )
    )
    active = slot(db, queue)
    pulse, smart = estimate(
        instant,
        ahead,
        active,
        oldest,
        queue.slot_freed_at,
        [(end - start).total_seconds() for end, start in samples],
        queue.default_service_minutes * 60,
        queue.arrival_buffer_minutes * 60,
        queue.intake_status,
    )
    context(db, "public_business_id", queue.business_id)
    business = require(db.get(Business, queue.business_id))
    return {
        **ticket_view(ticket, flex(db, ticket)),
        "queue_name": queue.name,
        "intake_status": queue.intake_status,
        "join_path": f"/q/{queue.join_code}",
        "timezone": business.timezone,
        "queue_version": queue.version,
        "server_time": instant,
        "pulse": pulse,
        "smart_arrival": smart,
        "people_ahead": ahead + int(active is not None) if ahead is not None else None,
        "flexturn_enabled": queue.flexturn_enabled,
    }


@router.post("/tickets/{ticket_id}/cancel")
@router.post("/tickets/{ticket_id}/flexturn", status_code=201)
def customer_command(
    ticket_id: UUID,
    db: DB,
    key: Key,
    response: Response,
    authorization: Credential = None,
    *,
    request: Request,
):
    customer = identity(db, authorization, lock=True)
    queue, ticket = private_ticket(db, customer, ticket_id, lock=True)
    action = request.url.path.rsplit("/", 1)[-1]
    receipt, repeated = replay(db, "customer", customer.id, key, [action, str(ticket.id)])
    if repeated:
        response.status_code = receipt.result_status
        return receipt.result_body
    if action == "cancel":
        transition(db, queue, ticket, action, now(), "customer", customer.id)
        return result(receipt, queue, response, ticket)
    if not queue.flexturn_enabled:
        conflict("flexturn_disabled")
    if ticket.status != "waiting":
        conflict("invalid_transition")
    if flex(db, ticket):
        conflict("flexturn_already_requested")
    db.add(FlexTurnRequest(ticket_id=ticket.id, status="pending"))
    event(db, queue, "flexturn_requested", "customer", customer.id, ticket)
    return result(receipt, queue, response, ticket, 201)


@router.get("/public/cast/{cast_code}")
def cast(cast_code: str, db: DB):
    queue = public_queue(db, cast_code, "cast")
    current = slot(db, queue)
    return dict(
        queue_name=queue.name,
        intake_status=queue.intake_status,
        current_token=token(current),
        upcoming_tokens=[token(ticket) for ticket in db.scalars(waiting(db, queue).limit(5))],
        stage=current.status if current else "idle",
        queue_version=queue.version,
        server_time=now(),
    )


@router.get("/queues/{queue_id}")
def queue_snapshot(queue_id: UUID, db: OwnerDB, owner: Owner, offset: int = 0):
    if offset < 0 or offset > 10000:
        raise HTTPException(422, "Invalid offset.")
    queue = owned(db, owner, queue_id)
    rows = list(db.scalars(waiting(db, queue).offset(offset).limit(51)))
    missed = db.scalars(
        select(Ticket)
        .where(Ticket.queue_id == queue.id, Ticket.status == "missed")
        .order_by(Ticket.ended_at.desc(), Ticket.id)
        .limit(10)
    ).all()
    active = slot(db, queue)
    count = db.scalar(
        select(func.count())
        .select_from(Ticket)
        .where(Ticket.queue_id == queue.id, Ticket.status == "waiting")
    )
    visible_tickets = rows[:50] + missed + ([active] if active else [])
    requests = (
        {
            item.ticket_id: item
            for item in db.scalars(
                select(FlexTurnRequest).where(
                    FlexTurnRequest.ticket_id.in_([ticket.id for ticket in visible_tickets])
                )
            )
        }
        if visible_tickets
        else {}
    )
    return dict(
        queue_id=queue.id,
        name=queue.name,
        intake_status=queue.intake_status,
        queue_version=queue.version,
        server_time=now(),
        waiting_count=count,
        active_count=count + int(active is not None),
        settings={field: getattr(queue, field) for field in QueueCreate.model_fields},
        links=dict(join_path=f"/q/{queue.join_code}", cast_path=f"/cast/{queue.cast_code}"),
        active_ticket=ticket_view(active, requests.get(active.id)) if active else None,
        missed_tickets=[ticket_view(ticket, requests.get(ticket.id)) for ticket in missed],
        waiting_tickets=dict(
            items=[ticket_view(item, requests.get(item.id)) for item in rows[:50]],
            next_cursor=offset + 50 if len(rows) > 50 else None,
        ),
    )


@router.patch("/queues/{queue_id}")
def configure(
    queue_id: UUID, payload: SettingsPatch, db: OwnerDB, owner: Owner, key: Key, response: Response
):
    changes = payload.model_dump(exclude_none=True)
    if "name" in changes:
        changes["name"] = changes["name"].strip()
    if not changes or changes.get("name") == "":
        raise HTTPException(422, "Provide valid queue settings.")
    queue = owned(db, owner, queue_id, lock=True)
    receipt, repeated = owner_receipt(db, owner, key, queue, ["settings", changes])
    if repeated:
        return receipt.result_body
    for field, value in changes.items():
        setattr(queue, field, value)
    event(db, queue, "queue_configured", "owner", owner.id, **changes)
    return result(receipt, queue, response)


@router.post("/queues/{queue_id}/intake")
def intake(
    queue_id: UUID, payload: Intake, db: OwnerDB, owner: Owner, key: Key, response: Response
):
    queue = owned(db, owner, queue_id, lock=True)
    action = payload.action
    receipt, repeated = owner_receipt(db, owner, key, queue, ["intake", action])
    if repeated:
        return receipt.result_body
    allowed, target = {
        "open": (("closed",), "open"),
        "pause": (("open",), "paused"),
        "resume": (("paused",), "open"),
        "close": (("open", "paused"), "closed"),
    }[action]
    if queue.intake_status not in allowed:
        conflict("invalid_transition")
    if action == "close" and (slot(db, queue) or db.scalar(waiting(db, queue).limit(1))):
        conflict("queue_has_active_tickets")
    queue.intake_status = target
    event(db, queue, "intake_changed", "owner", owner.id, action=action, status=target)
    return result(receipt, queue, response)


@router.post("/queues/{queue_id}/call-next")
def call_next(queue_id: UUID, db: OwnerDB, owner: Owner, key: Key, response: Response):
    queue = owned(db, owner, queue_id, lock=True)
    receipt, repeated = owner_receipt(db, owner, key, queue, ["call-next"])
    if repeated:
        return receipt.result_body
    if slot(db, queue):
        conflict("slot_occupied")
    ticket = db.scalar(waiting(db, queue).limit(1))
    if not ticket:
        conflict("no_waiting_ticket")
    transition(db, queue, ticket, "call_next", now(), "owner", owner.id)
    return result(receipt, queue, response, ticket)


@router.post("/queues/{queue_id}/tickets/{ticket_id}/transition")
def owner_transition(
    queue_id: UUID,
    ticket_id: UUID,
    payload: Transition,
    db: OwnerDB,
    owner: Owner,
    key: Key,
    response: Response,
):
    queue = owned(db, owner, queue_id, lock=True)
    receipt, repeated = owner_receipt(
        db, owner, key, queue, ["transition", str(ticket_id), payload.action]
    )
    if repeated:
        return receipt.result_body
    ticket = require(
        db.scalar(select(Ticket).where(Ticket.id == ticket_id, Ticket.queue_id == queue.id))
    )
    transition(db, queue, ticket, payload.action, now(), "owner", owner.id)
    return result(receipt, queue, response, ticket)


@router.post("/queues/{queue_id}/flexturn/{request_id}/decision")
def decide(
    queue_id: UUID,
    request_id: UUID,
    payload: Decision,
    db: OwnerDB,
    owner: Owner,
    key: Key,
    response: Response,
):
    queue = owned(db, owner, queue_id, lock=True)
    receipt, repeated = owner_receipt(
        db, owner, key, queue, ["decision", str(request_id), payload.decision]
    )
    if repeated:
        return receipt.result_body
    request, ticket = require(
        db.execute(
            select(FlexTurnRequest, Ticket)
            .join(Ticket)
            .where(FlexTurnRequest.id == request_id, Ticket.queue_id == queue.id)
        ).one_or_none()
    )
    if request.status != "pending" or ticket.status != "waiting":
        conflict("request_already_resolved")
    request.status = "approved" if payload.decision == "approve" else "declined"
    request.resolved_at = now()
    request.resolved_by_owner_id = owner.id
    if request.status == "approved":
        move_to_tail(queue, ticket)
    event(db, queue, "flexturn_resolved", "owner", owner.id, ticket, status=request.status)
    return result(receipt, queue, response, ticket)


@router.get("/queues/{queue_id}/events")
def history(queue_id: UUID, db: OwnerDB, owner: Owner, offset: int = 0):
    if offset < 0 or offset > 10000:
        raise HTTPException(422, "Invalid offset.")
    queue = owned(db, owner, queue_id)
    rows = list(
        db.scalars(
            select(QueueEvent)
            .where(QueueEvent.queue_id == queue.id)
            .order_by(QueueEvent.created_at.desc(), QueueEvent.id.desc())
            .offset(offset)
            .limit(51)
        )
    )
    return dict(
        items=[
            dict(
                event_id=row.id,
                ticket_id=row.ticket_id,
                event_type=row.event_type,
                actor_type=row.actor_type,
                payload=row.payload,
                created_at=row.created_at,
            )
            for row in rows[:50]
        ],
        next_cursor=offset + 50 if len(rows) > 50 else None,
    )


@router.get("/analytics")
def analytics(
    db: OwnerDB,
    owner: Owner,
    start: Annotated[date, Query(alias="from")],
    end: Annotated[date, Query(alias="to")],
    queue_id: UUID | None = None,
):
    if end < start or (end - start).days >= 90 or end == date.max:
        raise HTTPException(422, "Select at most 90 calendar days.")
    business = require(db.scalar(select(Business).where(Business.owner_id == owner.id)))
    if queue_id:
        owned(db, owner, queue_id)
    tz = ZoneInfo(business.timezone)
    lower = datetime.combine(start, datetime.min.time(), tz)
    upper = datetime.combine(end + timedelta(days=1), datetime.min.time(), tz)
    filters = [
        Queue.business_id == business.id,
        Ticket.joined_at >= lower,
        Ticket.joined_at < upper,
    ]
    if queue_id:
        filters.append(Queue.id == queue_id)
    counts = dict.fromkeys((*ACTIVE, "completed", "missed", "cancelled"), 0)
    counts.update(
        dict(
            db.execute(
                select(Ticket.status, func.count())
                .join(Queue)
                .where(*filters)
                .group_by(Ticket.status)
            ).all()
        )
    )
    first_call = (
        select(func.min(QueueEvent.created_at))
        .where(QueueEvent.ticket_id == Ticket.id, QueueEvent.event_type == "ticket_called")
        .correlate(Ticket)
        .scalar_subquery()
    )
    wait = func.extract("epoch", first_call - Ticket.joined_at)
    duration = func.extract("epoch", Ticket.ended_at - Ticket.service_started_at)
    average_wait, samples, average_duration = db.execute(
        select(
            func.avg(wait),
            func.count(first_call),
            func.avg(duration).filter(Ticket.status == "completed"),
        )
        .select_from(Ticket)
        .join(Queue)
        .where(*filters)
    ).one()
    issued = sum(counts.values())
    served = counts["completed"]
    return {
        "from": start,
        "to": end,
        "timezone": business.timezone,
        "queue_id": queue_id,
        "issued_count": issued,
        "status_counts": counts,
        "customers_served": served,
        "average_wait_to_call_seconds": average_wait,
        "called_sample_count": samples,
        "average_service_seconds": average_duration,
        "completion_rate": served / issued if issued else None,
    }
