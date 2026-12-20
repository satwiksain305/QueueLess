import hashlib
import json
import secrets
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.schemas import (
    BusinessCreate,
    BusinessUpdate,
    BusinessView,
    OwnerSessionView,
    OwnerView,
    QueueCreate,
    QueueView,
)
from app.db.models import Business, IdempotencyKey, OwnerProfile, Queue, QueueEvent
from app.db.session import get_owner_db
from app.security.auth import VerifiedOwner, get_current_owner

router = APIRouter(prefix="/v1", tags=["owner"])


def ensure_profile(db: Session, owner: VerifiedOwner) -> None:
    db.execute(
        pg_insert(OwnerProfile)
        .values(id=owner.id)
        .on_conflict_do_nothing(index_elements=[OwnerProfile.id])
    )


@router.get("/auth/session", response_model=OwnerSessionView)
def owner_session(
    owner: VerifiedOwner = Depends(get_current_owner),
    db: Session = Depends(get_owner_db, scope="function"),
) -> OwnerSessionView:
    ensure_profile(db, owner)
    business = db.scalar(select(Business).where(Business.owner_id == owner.id))
    return OwnerSessionView(
        owner=OwnerView(id=owner.id, email=owner.email),
        business=BusinessView.model_validate(business) if business is not None else None,
    )


@router.post("/business", response_model=BusinessView, status_code=status.HTTP_201_CREATED)
def create_business(
    payload: BusinessCreate,
    owner: VerifiedOwner = Depends(get_current_owner),
    db: Session = Depends(get_owner_db, scope="function"),
) -> BusinessView:
    ensure_profile(db, owner)
    if db.scalar(select(Business.id).where(Business.owner_id == owner.id)) is not None:
        raise HTTPException(status_code=409, detail="This owner already has a business.")
    business = Business(owner_id=owner.id, name=payload.name, timezone=payload.timezone)
    db.add(business)
    try:
        db.flush()
        db.refresh(business)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Business setup conflicts with an existing record."
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=503, detail="Business setup is temporarily unavailable."
        ) from exc
    return BusinessView.model_validate(business)


@router.get("/business", response_model=BusinessView)
def get_business(
    owner: VerifiedOwner = Depends(get_current_owner),
    db: Session = Depends(get_owner_db, scope="function"),
) -> BusinessView:
    business = db.scalar(select(Business).where(Business.owner_id == owner.id))
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found.")
    return BusinessView.model_validate(business)


@router.patch("/business", response_model=BusinessView)
def update_business(
    payload: BusinessUpdate,
    owner: VerifiedOwner = Depends(get_current_owner),
    db: Session = Depends(get_owner_db, scope="function"),
) -> BusinessView:
    try:
        changes = payload.requested_changes()
    except ValueError as exc:
        raise HTTPException(
            status_code=422, detail="Provide at least one business setting."
        ) from exc
    business = db.scalar(select(Business).where(Business.owner_id == owner.id))
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found.")
    for key, value in changes.items():
        setattr(business, key, value)
    try:
        db.flush()
        db.refresh(business)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=503, detail="Business settings are temporarily unavailable."
        ) from exc
    return BusinessView.model_validate(business)


@router.post("/queues", response_model=QueueView, status_code=status.HTTP_201_CREATED)
def create_queue(
    payload: QueueCreate,
    idempotency_key: UUID = Header(alias="Idempotency-Key"),
    owner: VerifiedOwner = Depends(get_current_owner),
    db: Session = Depends(get_owner_db, scope="function"),
) -> QueueView:
    normalised = json.dumps(payload.model_dump(mode="json"), sort_keys=True, separators=(",", ":"))
    fingerprint = hashlib.sha256(f"POST:/api/v1/queues:{normalised}".encode("utf-8")).hexdigest()
    inserted = db.execute(
        pg_insert(IdempotencyKey)
        .values(
            actor_kind="owner",
            actor_id=owner.id,
            key=idempotency_key,
            command_fingerprint=fingerprint,
            result_status=status.HTTP_201_CREATED,
            result_body={},
        )
        .on_conflict_do_nothing(constraint="uq_idempotency_actor_key")
        .returning(IdempotencyKey.id)
    ).scalar_one_or_none()
    if inserted is None:
        previous = db.scalar(
            select(IdempotencyKey).where(
                IdempotencyKey.actor_kind == "owner",
                IdempotencyKey.actor_id == owner.id,
                IdempotencyKey.key == idempotency_key,
            )
        )
        if previous is None:
            raise HTTPException(
                status_code=503, detail="Queue request could not be replayed safely."
            )
        if previous.command_fingerprint != fingerprint:
            raise HTTPException(
                status_code=409, detail="Idempotency key was used for another request."
            )
        if not previous.result_body:
            raise HTTPException(
                status_code=503, detail="Queue request receipt is not available yet."
            )
        return QueueView.model_validate(previous.result_body)

    business = db.scalar(select(Business).where(Business.owner_id == owner.id))
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found.")
    queue = Queue(
        business_id=business.id,
        name=payload.name,
        join_code=secrets.token_urlsafe(12),
        cast_code=secrets.token_urlsafe(12),
        default_service_minutes=payload.default_service_minutes,
        arrival_buffer_minutes=payload.arrival_buffer_minutes,
        flexturn_enabled=payload.flexturn_enabled,
    )
    db.add(queue)
    try:
        db.flush()
        db.add(
            QueueEvent(
                queue_id=queue.id,
                event_type="queue_created",
                actor_type="owner",
                actor_id=owner.id,
                payload={},
            )
        )
        db.flush()
        db.refresh(queue)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Queue creation conflicts with existing data."
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=503, detail="Queue creation is temporarily unavailable."
        ) from exc
    result = QueueView(
        queue_id=queue.id,
        name=queue.name,
        join_code=queue.join_code,
        cast_code=queue.cast_code,
        intake_status=queue.intake_status,
        default_service_minutes=queue.default_service_minutes,
        arrival_buffer_minutes=queue.arrival_buffer_minutes,
        flexturn_enabled=queue.flexturn_enabled,
        queue_version=queue.version,
        created_at=queue.created_at,
    )
    receipt = db.get(IdempotencyKey, inserted)
    if receipt is None:
        raise HTTPException(status_code=503, detail="Queue request receipt could not be saved.")
    receipt.result_body = result.model_dump(mode="json")
    return result


@router.get("/queues", response_model=list[QueueView])
def list_queues(
    owner: VerifiedOwner = Depends(get_current_owner),
    db: Session = Depends(get_owner_db, scope="function"),
) -> list[QueueView]:
    statement = (
        select(Queue)
        .join(Business, Business.id == Queue.business_id)
        .where(Business.owner_id == owner.id)
        .order_by(Queue.created_at, Queue.id)
        .limit(100)
    )
    queues = db.scalars(statement).all()
    return [
        QueueView(
            queue_id=queue.id,
            name=queue.name,
            join_code=queue.join_code,
            cast_code=queue.cast_code,
            intake_status=queue.intake_status,
            default_service_minutes=queue.default_service_minutes,
            arrival_buffer_minutes=queue.arrival_buffer_minutes,
            flexturn_enabled=queue.flexturn_enabled,
            queue_version=queue.version,
            created_at=queue.created_at,
        )
        for queue in queues
    ]
