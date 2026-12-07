# VSO Analytics

Plataforma SaaS multi-tenant de métricas e gamificação para times operacionais. Cada empresa
(tenant) configura seus próprios indicadores, faixas de desempenho e regras de moedas.

> `vora` é o nome de código histórico e ainda aparece em identificadores técnicos (banco, prefixos
> de cache e de API key).

## Funcionalidades

- Indicadores, metas e faixas de desempenho configuráveis por empresa, com ciclo mensal e dia de
  fechamento próprios
- Ingestão de resultados por lançamento manual, CSV ou API pública com chave
- Painel do colaborador, visão de equipe, carteira de moedas, loja, chat e notificações
- Console administrativo: hierarquia, colaboradores, ingestão, auditoria e base de conhecimento
- Assistente de IA com busca na base de conhecimento de cada empresa (em desenvolvimento)

## Stack

- **Backend:** Python, FastAPI, SQLAlchemy, PostgreSQL 16, Redis
- **Frontend:** Next.js (App Router), TypeScript
- **Assistente:** FAISS + BM25, com LLM via OpenRouter ou DeepSeek

## Rodando localmente

Requer PostgreSQL 16 e Redis (instalados localmente ou via `docker compose up postgres redis`).

```bash
cp .env.example .env   # na raiz; ajuste o que for necessário

# backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python scripts/generate_jwt_keypair.py >> ../.env   # chaves do JWT
uvicorn main:app --reload

# frontend, em outro terminal
cd frontend
npm install
# crie frontend/.env.local com BACKEND_URL, NEXTAUTH_SECRET e NEXTAUTH_URL
npm run dev
```

- Backend: `http://localhost:8000` (Swagger em `/docs`)
- Frontend: `http://localhost:3000`

As tabelas são criadas no startup (sem Alembic; ver `_MIGRATIONS` em `backend/main.py`).

### Dados de demonstração

```bash
cd backend && python seed.py
```

Cria a empresa `demo-empresa` com o usuário `admin@demo.com` / `demo1234`. Use somente em ambiente
local.

## Testes

```bash
cd backend && python -m pytest -v
cd frontend && npm run lint && npm run build
```

## Segurança

- O isolamento entre empresas usa o `tid` do JWT, filtro explícito por `tenant_id`, uma proteção
  no nível do ORM e testes dedicados
- JWT assinado com RS256; chave pública em `GET /auth/.well-known/jwks.json`
- Senhas com bcrypt e API keys armazenadas como hash SHA-256
- Nunca versione o `.env`; gere um par de chaves diferente por ambiente

## Deploy

**Backend** (qualquer host de containers ou `uvicorn main:app --host 0.0.0.0 --port $PORT`):
`DATABASE_URL`, `REDIS_URL`, `JWT_PRIVATE_KEY_B64`, `JWT_PUBLIC_KEY_B64`, `ALLOWED_ORIGINS` e, para
o assistente, `LLM_PROVIDER` com a chave do provedor escolhido.

**Frontend:** `BACKEND_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`.
