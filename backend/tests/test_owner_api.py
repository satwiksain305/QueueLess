from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.api.owner import create_queue, get_business
from app.api.schemas import QueueCreate
from app.security.auth import VerifiedOwner


class NoBusinessDatabase:
    def __init__(self):
        self.statement = None

    def scalar(self, statement):
        self.statement = statement
        return None

    def execute(self, statement):
        class EmptyInsertResult:
            @staticmethod
            def scalar_one_or_none():
                return uuid4()

        return EmptyInsertResult()


def test_owner_business_query_is_scoped_to_verified_owner_and_hides_other_businesses():
    owner = VerifiedOwner(id=uuid4(), email="owner@example.test", session_id=uuid4())
    database = NoBusinessDatabase()

    with pytest.raises(HTTPException) as response:
        get_business(owner=owner, db=database)

    assert response.value.status_code == 404
    assert "owner_id" in str(database.statement)
    assert database.statement.compile().params["owner_id_1"] == owner.id


def test_queue_creation_without_an_owned_business_returns_not_found():
    owner = VerifiedOwner(id=uuid4(), email="owner@example.test", session_id=uuid4())
    database = NoBusinessDatabase()

    with pytest.raises(HTTPException) as response:
        create_queue(
            payload=QueueCreate(name="Counter", default_service_minutes=5),
            owner=owner,
            db=database,
        )

    assert response.value.status_code == 404
    assert "owner_id" in str(database.statement)
