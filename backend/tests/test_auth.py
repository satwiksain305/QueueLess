from datetime import datetime, timedelta, timezone
from uuid import uuid4

import httpx
import jwt
import pytest

from app.config import Settings
from app.security.auth import (
    AuthProviderUnavailable,
    InvalidAccessToken,
    VerifiedOwner,
    confirm_active_provider_session,
    decode_access_token,
    get_current_owner,
)
from app.security.customer import credential_matches, issue_customer_credential

SECRET = "test-only-signing-secret-that-is-not-a-real-project-secret"
SETTINGS = Settings(
    cors_origins=("http://127.0.0.1:5173",),
    supabase_url="https://test-project.supabase.co",
    supabase_publishable_key="test-publishable-key",
    supabase_jwt_secret=SECRET,
    database_url="",
    migration_database_url="",
    database_sslrootcert="",
)


def issue_token(**overrides: object) -> str:
    now = datetime.now(timezone.utc)
    claims: dict[str, object] = {
        "sub": str(uuid4()),
        "session_id": str(uuid4()),
        "role": "authenticated",
        "email": "owner@example.test",
        "iss": SETTINGS.supabase_issuer,
        "aud": "authenticated",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
    }
    claims.update(overrides)
    return jwt.encode(claims, SECRET, algorithm="HS256")


def test_valid_supabase_access_token_returns_only_verified_identity_claims():
    token = issue_token()
    owner = decode_access_token(token, SETTINGS)

    assert owner.id
    assert owner.session_id
    assert owner.email == "owner@example.test"


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": int((datetime.now(timezone.utc) - timedelta(minutes=1)).timestamp())},
        {"aud": "other"},
        {"iss": "https://attacker.example/auth/v1"},
        {"role": "service_role"},
        {"is_anonymous": True},
        {"session_id": "not-a-uuid"},
        {"sub": "not-a-uuid"},
    ],
)
def test_expired_wrong_audience_issuer_role_and_identity_tokens_are_rejected(overrides):
    with pytest.raises(InvalidAccessToken):
        decode_access_token(issue_token(**overrides), SETTINGS)


def test_missing_legacy_secret_does_not_accept_hs256_token():
    settings = Settings(**{**SETTINGS.__dict__, "supabase_jwt_secret": ""})
    with pytest.raises(InvalidAccessToken):
        decode_access_token(issue_token(), settings)


def test_unsupported_algorithm_is_rejected():
    token = jwt.encode(
        {"sub": "x"}, "irrelevant-key-that-is-long-enough-for-test-signing", algorithm="HS384"
    )
    with pytest.raises(InvalidAccessToken):
        decode_access_token(token, SETTINGS)


def test_customer_credentials_store_a_digest_and_compare_in_constant_time():
    raw, stored_digest = issue_customer_credential()

    assert raw != stored_digest
    assert credential_matches(raw, stored_digest)
    assert not credential_matches(f"{raw}wrong", stored_digest)


def test_missing_bearer_token_is_rejected():
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as response:
        get_current_owner(credentials=None, settings=SETTINGS)

    assert response.value.status_code == 401


def test_token_rejected_by_provider_is_denied(monkeypatch):
    owner = VerifiedOwner(id=uuid4(), email=None, session_id=uuid4())
    monkeypatch.setattr(
        "app.security.auth.httpx.get",
        lambda *args, **kwargs: httpx.Response(401, json={"message": "invalid token"}),
    )

    with pytest.raises(InvalidAccessToken):
        confirm_active_provider_session("test-token", owner.id, SETTINGS)


def test_auth_provider_outage_fails_closed(monkeypatch):
    owner = VerifiedOwner(id=uuid4(), email=None, session_id=uuid4())
    monkeypatch.setattr(
        "app.security.auth.httpx.get",
        lambda *args, **kwargs: httpx.Response(503),
    )

    with pytest.raises(AuthProviderUnavailable):
        confirm_active_provider_session("test-token", owner.id, SETTINGS)
