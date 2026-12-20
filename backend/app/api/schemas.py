from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator


class BusinessCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    timezone: str = Field(default="Asia/Kolkata", min_length=1, max_length=100)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("Name must contain at least one non-space character.")
        return value

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("Use a valid IANA time zone.") from exc
        return value


class QueueCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    default_service_minutes: int = Field(default=5, ge=1, le=120)
    arrival_buffer_minutes: int = Field(default=5, ge=0, le=60)
    flexturn_enabled: bool = False

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("Name must contain at least one non-space character.")
        return value


class BusinessUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    timezone: str | None = Field(default=None, min_length=1, max_length=100)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("Name must contain at least one non-space character.")
        return value

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return value
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("Use a valid IANA time zone.") from exc
        return value

    def requested_changes(self) -> dict[str, str]:
        changes = self.model_dump(exclude_unset=True, exclude_none=True)
        if not changes:
            raise ValueError("At least one business field is required.")
        return changes


class OwnerView(BaseModel):
    id: UUID
    email: str | None


class BusinessView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    timezone: str


class OwnerSessionView(BaseModel):
    owner: OwnerView
    business: BusinessView | None


class QueueView(BaseModel):
    queue_id: UUID
    name: str
    join_code: str
    cast_code: str
    intake_status: str
    default_service_minutes: int
    arrival_buffer_minutes: int
    flexturn_enabled: bool
    queue_version: int
    created_at: datetime
