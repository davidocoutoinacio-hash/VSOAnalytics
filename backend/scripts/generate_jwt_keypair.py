"""Gera um par de chaves RSA novo pra assinatura RS256 do JWT (ver core/security.py) e imprime
as linhas prontas pra colar no .env do ambiente -- nunca reutilize o mesmo par entre dev/staging/
produção. A chave privada nunca deve sair do backend do Vora; qualquer outro serviço do
ecossistema valida token só com a chave pública, via GET /auth/.well-known/jwks.json.

Uso: python3 scripts/generate_jwt_keypair.py >> /caminho/do/.env
(ou copie a saída manualmente -- ela já vem no formato KEY=valor, uma por linha)
"""

from __future__ import annotations

import base64

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa


def main() -> None:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    priv_pem = key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    pub_pem = key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )

    print(f"JWT_PRIVATE_KEY_B64={base64.b64encode(priv_pem).decode()}")
    print(f"JWT_PUBLIC_KEY_B64={base64.b64encode(pub_pem).decode()}")


if __name__ == "__main__":
    main()
