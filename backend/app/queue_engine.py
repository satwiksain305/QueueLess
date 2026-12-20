from datetime import UTC, datetime, timedelta
from statistics import median

from fastapi import HTTPException
from sqlalchemy import select

from app.db.models import FlexTurnRequest, QueueEvent, Ticket

ACTIVE = ("waiting", "called", "in_service")
SLOT = ("called", "in_service")


def conflict(code):
    raise HTTPException(409, code)


def waiting(db, queue):
    return (
        select(Ticket)
        .where(Ticket.queue_id == queue.id, Ticket.status == "waiting")
        .order_by(Ticket.service_position)
    )


def slot(db, queue):
    return db.scalar(select(Ticket).where(Ticket.queue_id == queue.id, Ticket.status.in_(SLOT)))


def move_to_tail(queue, ticket):
    ticket.service_position = queue.next_position
    queue.next_position += 1


def event(db, queue, kind, actor, actor_id, ticket=None, **payload):
    queue.version += 1
    db.add(
        QueueEvent(
            created_at=datetime.now(UTC),
            queue_id=queue.id,
            ticket_id=ticket.id if ticket else None,
            event_type=kind,
            actor_type=actor,
            actor_id=actor_id,
            payload=payload,
        )
    )


def flex(db, ticket):
    return db.scalar(select(FlexTurnRequest).where(FlexTurnRequest.ticket_id == ticket.id))


def void_flex(db, queue, ticket, now, actor, actor_id):
    request = flex(db, ticket)
    if request and request.status == "pending":
        request.status = "voided"
        request.resolved_at = now
        event(db, queue, "flexturn_resolved", actor, actor_id, ticket, status="voided")


def transition(db, queue, ticket, action, now, actor, actor_id):
    rules = {
        "call_next": (("waiting",), "called", "ticket_called"),
        "start_service": (("called",), "in_service", "service_started"),
        "complete": (("in_service",), "completed", "ticket_completed"),
        "mark_missed": (("called",), "missed", "ticket_missed"),
        "cancel": (("waiting", "called"), "cancelled", "ticket_cancelled"),
        "recall": (("missed",), "waiting", "ticket_recalled"),
    }
    allowed, target, kind = rules[action]
    if ticket.status not in allowed:
        conflict("invalid_transition")
    if action == "recall":
        if ticket.customer_session_id is None:
            conflict("customer_session_unavailable")
        if queue.intake_status == "closed":
            conflict("queue_closed")
        if db.scalar(
            select(Ticket.id).where(
                Ticket.queue_id == queue.id,
                Ticket.customer_session_id == ticket.customer_session_id,
                Ticket.status.in_(ACTIVE),
            )
        ):
            conflict("customer_already_active")
        move_to_tail(queue, ticket)
        ticket.called_at = ticket.ended_at = None
    if action in ("call_next", "cancel"):
        void_flex(db, queue, ticket, now, actor, actor_id)
    if target == "called":
        ticket.called_at = now
    elif target == "in_service":
        ticket.service_started_at = now
    elif target in ("completed", "missed", "cancelled"):
        ticket.ended_at = now
        if ticket.status in SLOT:
            queue.slot_freed_at = now
    ticket.status = target
    event(db, queue, kind, actor, actor_id, ticket, action=action)


def estimate(now: datetime, ahead, active, oldest, freed, samples, default, buffer, intake):
    duration = max(1, median(samples)) if len(samples) >= 3 else default
    started = (active.service_started_at or active.called_at) if active else None
    elapsed = max(0, (now - started).total_seconds()) if started else 0
    idle_since = max(oldest, freed or oldest) if oldest else None
    delayed = (
        elapsed >= duration * 2
        if active
        else bool(idle_since and (now - idle_since).total_seconds() >= duration * 2)
    )
    pulse = (
        "delayed"
        if delayed
        else "insufficient_data"
        if len(samples) < 3
        else "moving_quickly"
        if duration < default * 0.8
        else "moving_steadily"
    )
    result = dict(
        mode="unavailable", window_start=None, window_end=None, estimated_wait_seconds=None
    )
    if ahead is None or delayed or intake != "open":
        return pulse, result
    remaining = 0
    if active:
        remaining = duration if active.status == "called" else max(0, duration - elapsed)
    wait = int(ahead * duration + remaining)
    result["estimated_wait_seconds"] = wait
    if wait <= buffer + 300:
        result["mode"] = "head_over_now"
    else:
        end = now + timedelta(seconds=wait - buffer)
        result.update(
            mode="window", window_start=max(now, end - timedelta(minutes=5)), window_end=end
        )
    return pulse, result
