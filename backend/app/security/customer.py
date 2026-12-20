import hashlib
import hmac
import secrets


def issue_customer_credential() -> tuple[str, str]:
    """Return a high-entropy browser credential and the only value stored in PostgreSQL."""
    raw = secrets.token_urlsafe(32)
    return raw, digest_customer_credential(raw)


def digest_customer_credential(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def credential_matches(raw: str, stored_digest: str) -> bool:
    return hmac.compare_digest(digest_customer_credential(raw), stored_digest)
