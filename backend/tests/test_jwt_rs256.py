"""Fase 5 -- Vora vira a identidade central do ecossistema: assinatura RS256 (a chave privada
nunca sai do backend do Vora) + JWKS público (GET /auth/.well-known/jwks.json), pra qualquer
outro serviço (outro serviço interno, futuros) validar token sem precisar de um segredo compartilhado.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from jose import jwt as jose_jwt

from core.config import get_settings
from core.security import create_access_token, decode_access_token, get_jwks


def test_token_roundtrip_via_rs256():
    token = create_access_token(user_id="user-1", tenant_id="tenant-1", role="tenant_admin")
    payload = decode_access_token(token)
    assert payload["sub"] == "user-1"
    assert payload["tid"] == "tenant-1"
    assert payload["role"] == "tenant_admin"


def test_token_header_carries_kid():
    settings = get_settings()
    token = create_access_token(user_id="user-1", tenant_id="tenant-1", role="employee")
    header = jose_jwt.get_unverified_header(token)
    assert header["alg"] == "RS256"
    assert header["kid"] == settings.jwt_kid


def test_jwks_exposes_matching_public_key():
    jwks = get_jwks()
    assert "keys" in jwks
    assert len(jwks["keys"]) == 1
    key = jwks["keys"][0]
    assert key["kty"] == "RSA"
    assert key["use"] == "sig"
    assert key["kid"] == get_settings().jwt_kid
    # nenhuma chave privada deve vazar pelo endpoint público
    assert "d" not in key and "p" not in key and "q" not in key


def test_tampered_token_is_rejected():
    token = create_access_token(user_id="user-1", tenant_id="tenant-1", role="employee")
    tampered = token[:-4] + ("A" * 4 if token[-4:] != "AAAA" else "BBBB")
    with pytest.raises(ValueError):
        decode_access_token(tampered)


def test_token_signed_with_wrong_key_is_rejected():
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    other_priv_pem = other_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode()

    forged = jose_jwt.encode({"sub": "attacker", "tid": "tenant-1", "role": "tenant_admin"}, other_priv_pem, algorithm="RS256")
    with pytest.raises(ValueError):
        decode_access_token(forged)


if __name__ == "__main__":
    test_token_roundtrip_via_rs256()
    test_token_header_carries_kid()
    test_jwks_exposes_matching_public_key()
    test_tampered_token_is_rejected()
    test_token_signed_with_wrong_key_is_rejected()
    print("OK: RS256/JWKS verified")
