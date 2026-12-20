import pytest
from pydantic import ValidationError

from app.api.schemas import BusinessCreate, QueueCreate
from app.db.models import Business, Queue, Ticket


def test_business_input_trims_names_and_accepts_iana_timezone():
    business = BusinessCreate(name="  Sunday Cafe  ", timezone="Asia/Kolkata")

    assert business.name == "Sunday Cafe"


@pytest.mark.parametrize("timezone", ["Moon/Base", "", "not-a-zone"])
def test_business_rejects_unknown_timezone(timezone):
    with pytest.raises(ValidationError):
        BusinessCreate(name="Cafe", timezone=timezone)


def test_queue_settings_are_bounded_and_name_is_trimmed():
    queue = QueueCreate(
        name="  Main counter ", default_service_minutes=120, arrival_buffer_minutes=0
    )

    assert queue.name == "Main counter"


def test_queue_rejects_out_of_range_settings():
    with pytest.raises(ValidationError):
        QueueCreate(name="Counter", default_service_minutes=121)


def test_models_declare_private_schema_and_one_service_slot_index():
    assert Business.__table__.schema == "queueless"
    assert Queue.__table__.schema == "queueless"
    assert Ticket.__table__.schema == "queueless"
    slot_index = next(
        index for index in Ticket.__table__.indexes if index.name == "uq_tickets_one_service_slot"
    )
    assert slot_index.unique
