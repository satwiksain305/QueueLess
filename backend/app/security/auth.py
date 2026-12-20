from dataclasses import dataclass
from functools import lru_cache
from uuid import UUID

import httpx
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from app.config import Settings, get_settings

bearer = HTTPBearer(auto_error=False)


class InvalidAccessToken(Exception):
    pass


class AuthProviderUnavailable(Exception):
    pass


@dataclass(frozen=True)
class VerifiedOwner:
    id: UUID
    email: str | None
    session_id: UUID


@lru_cache(maxsize=8)
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(url, cache_keys=False, lifespan=300, timeout=3)


def decode_access_token(token: str, settings: Settings) -> VerifiedOwner:
    try:
        if len(token) > 8192:
            raise InvalidAccessToken
        header = jwt.get_unverified_header(token)
        algorithm = header.get("alg")
        if algorithm == "HS256":
            if not settings.supabase_jwt_secret:
                raise InvalidAccessToken
            signing_key: str | jwt.PyJWK = settings.supabase_jwt_secret
            algorithms = ["HS256"]
        elif algorithm in {"ES256", "RS256"}:
            signing_key = _jwks_client(settings.supabase_jwks_url).get_signing_key_from_jwt(token)
            algorithms = [algorithm]
        else:
            raise InvalidAccessToken
        claims = jwt.decode(
            token,
            signing_key,
            algorithms=algorithms,
            audience="authenticated",
            issuer=settings.supabase_issuer,
            options={"require": ["sub", "exp", "iat", "iss", "aud", "session_id", "role"]},
            leeway=10,
        )
        if claims.get("role") != "authenticated" or claims.get("is_anonymous", False) is not False:
            raise InvalidAccessToken
        subject = UUID(claims["sub"])
        session_id = UUID(claims["session_id"])
        email = claims.get("email")
        return VerifiedOwner(
            id=subject, email=email if isinstance(email, str) else None, session_id=session_id
        )
    except InvalidAccessToken:
        raise
    except jwt.exceptions.PyJWKClientConnectionError as exc:
        raise AuthProviderUnavailable from exc
    except (jwt.PyJWTError, ValueError, TypeError, KeyError) as exc:
        raise InvalidAccessToken from exc
    except Exception as exc:
        # Key discovery and signing-key conversion must fail closed.
        raise InvalidAccessToken from exc


def confirm_active_provider_session(token: str, user_id: UUID, settings: Settings) -> None:
    """Check that Supabase still accepts the token and returns the verified user."""
    if not settings.supabase_url or not settings.supabase_publishable_key:
        raise AuthProviderUnavailable
    try:
        response = httpx.get(
            f"{settings.supabase_url}/auth/v1/user",
            headers={
                "apikey": settings.supabase_publishable_key,
                "Authorization": f"Bearer {token}",
            },
            timeout=3.0,
        )
    except httpx.HTTPError as exc:
        raise AuthProviderUnavailable from exc
    if response.status_code in (401, 403):
        raise InvalidAccessToken
    if response.status_code != 200:
        raise AuthProviderUnavailable
    try:
        provider_user_id = UUID(response.json()["id"])
    except (ValueError, TypeError, KeyError) as exc:
        raise AuthProviderUnavailable from exc
    if provider_user_id != user_id:
        raise InvalidAccessToken


def get_current_owner(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    settings: Settings = Depends(get_settings),
) -> VerifiedOwner:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required."
        )
    if not settings.supabase_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication is not configured.",
        )
    try:
        owner = decode_access_token(credentials.credentials, settings)
        confirm_active_provider_session(credentials.credentials, owner.id, settings)
        return owner
    except InvalidAccessToken as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired access token."
        ) from exc
    except AuthProviderUnavailable as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication provider is unavailable.",
        ) from exc
