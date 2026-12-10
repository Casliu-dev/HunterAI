# HunterAI

SaaS de reescrita e análise de texto para estudantes — humanizador, limpeza de
vestígios em arquivos e detector de IA, num dashboard só.

## Requisitos

- Docker Desktop **ou** Python 3.12 + PostgreSQL 16 + Redis 7
- Node 20+ (dashboard React 19 + Vite + TypeScript)
- Uma `ANTHROPIC_API_KEY`

## Rodando com Docker

```bash
cp .env.example .env
```

Preencha `ANTHROPIC_API_KEY` e `SECRET_KEY` no `.env`, e então:

```bash
docker compose up --build
```

- API: http://localhost:8000
- Dashboard: http://localhost:5173
- Documentação interativa: http://localhost:8000/docs
- Healthcheck: http://localhost:8000/health

## Rodando sem Docker

Com Postgres e Redis já no ar:

```bash
cd apps/api && pip install -e ".[dev]" && alembic upgrade head
```

Em um terminal, a API:

```bash
uvicorn app.main:app --reload
```

Em outro, o worker:

```bash
celery -A app.worker.celery_app worker --loglevel=info
```

Em outro, o frontend:

```bash
cd apps/web && npm install && npm run dev
```

## Detector neural (opcional)

As heurísticas estatísticas rodam sem dependência extra. Para ativar também a
perplexidade via transformers, instale o extra — são ~2 GB por causa do torch:

```bash
pip install -e ".[detector]"
```

Sem ele, deixe `DETECTOR_MODEL` vazio no `.env` e o serviço cai para as
heurísticas puras (zipf + entropia).

## Stack

| Camada | Escolha |
|---|---|
| Frontend | React 19 + Vite + TypeScript, Tailwind, shadcn/ui, TanStack Query |
| Backend | FastAPI + SQLAlchemy 2 + Alembic + Pydantic v2 |
| Banco | PostgreSQL 16 |
| Fila | Celery + Redis |
| LLM | Claude via SDK `anthropic` (Python) |
| Pagamento | Stripe Checkout + webhooks |

## Produtos (3 abas no dashboard)

### 1. Humanizador
Reescreve texto gerado por IA para soar natural e pessoal.
- **Entrada**: documento enviado (.txt, .docx, .pdf) **ou** texto colado direto
- **Tons**: Acadêmico / Neutro / Informal
- **Modelos**: Sonnet 5 (pago, 1 crédito/palavra) ou Haiku 4.5 (gratuito, 0,5 crédito/palavra)
- **Saída**: texto humanizado + lista de alterações (original → reescrito + motivo)

### 2. Detector de IA
Estima a probabilidade de um texto ter sido gerado por IA.
- **Entrada**: documento enviado **ou** texto colado direto
- **Custo**: 0,5 crédito/palavra
- **Método**: perplexidade + burstiness + heurísticas (repetição, diversidade de conectivos, variação de início de sentença)
- **Saída**: probabilidade % + confiança + trechos suspeitos destacados + análise por sentença

### 3. Sanitização
Remove metadados, caracteres invisíveis e vestígios de edição dos arquivos.
- **Entrada**: documento enviado **ou** texto colado direto
- **Custo**: **grátis** (não consome créditos)
- **O que remove**: caracteres invisíveis (zero-width, BOM), tipografia especial (aspas curvas, travessões, reticências), metadados do arquivo (autor, datas, revisões, comentários, core.xml/app.xml no DOCX, /Info + XMP no PDF)
- **Saída**: relatório quantitativo + texto sanitizado para download/cópia

## Sistema de Créditos

- **Ledger append-only** em `credit_ledger` (nunca sobrescreve saldo)
- Humanizar: 1 crédito/palavra (pago) | 0,5 crédito/palavra (gratuito)
- Detectar: 0,5 crédito/palavra
- Sanitizar: grátis
- Planos: FREE (quota mensal) / PRO / TEAM via Stripe

## Autenticação

- JWT access token (30 min) + refresh token opaco (30 dias, hash no banco)
- Logout revoga refresh token (sem blacklist de JWT)
- Senha: bcrypt

## Estrutura

```
apps/api/    FastAPI + Celery + SQLAlchemy + Alembic
apps/web/    React 19 + Vite + TypeScript + Tailwind + shadcn/ui
```

### Backend (apps/api)
```
app/
├── main.py              # FastAPI app, CORS, /health
├── core/                # config, db, security (JWT/bcrypt), deps
├── models/              # User, RefreshToken, Subscription, CreditLedger, Document, Job
├── schemas/             # Pydantic I/O (auth, jobs)
├── api/v1/              # routers: auth, documents, humanize, detect, sanitize, billing
├── services/            # regra de negócio (credits, humanizer, detector, extract, sanitize)
└── worker/              # Celery app + tasks (humanize, detect, sanitize, billing)
```

### Frontend (apps/web)
```
src/
├── pages/               # Dashboard, Documents, Humanize, Detect, Sanitize, Settings, Billing
├── components/ui/       # Button, Card, Input, Badge, Progress, Tabs, Textarea
├── hooks/useApi.ts      # TanStack Query hooks (auth, documents, jobs, billing, credits)
├── services/api.ts      # Axios cliente com interceptors de auth/refresh
├── providers/           # AuthProvider (contexto de usuário/tokens)
├── lib/utils.ts         # cn(), countWords()
└── types/api.ts         # Tipos TypeScript espelhados dos schemas Pydantic
```

## Testes

```bash
# Backend (72 testes)
cd apps/api && .venv/Scripts/python.exe -m pytest tests/ -v

# Lint
cd apps/api && .venv/Scripts/python.exe -m ruff check .

# Migrations (offline, sem banco)
cd apps/api && .venv/Scripts/python.exe -m alembic upgrade head --sql

# Frontend build
cd apps/web && npm run build
```

## Variáveis de ambiente (.env)

```env
# Obrigatórias
ANTHROPIC_API_KEY=sk-ant-...
SECRET_KEY=gere-com-openssl-rand-base64-32
DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/hunterai
REDIS_URL=redis://localhost:6379/0

# Opcionais
HUMANIZE_MODEL=claude-sonnet-5
HUMANIZE_MODEL_FREE=claude-haiku-4-5
DETECTOR_MODEL=              # vazio = heurísticas puras; ou path/ID do modelo HF
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
FRONTEND_URL=http://localhost:5173
MAX_UPLOAD_MB=10
```

## Estado atual

✅ **Pronto**
- Infra: Docker Compose, Dockerfile, .env.example, pyproject.toml
- Backend core: config, db, security, deps, models (6 tabelas), auth (signup/login/refresh/logout/me)
- Serviços: extract (.txt/.docx/.pdf → texto + word_count), sanitize (texto + arquivo), humanizer (chunks paralelos, retry), detector (heurísticas PT-BR)
- API v1: auth, documents, humanize, detect, sanitize (todos com suporte a `document_id` OU `text`)
- Alembic: migration 0001 validada (DDL compila 1:1 com models)
- Testes: 72 passando (extract, sanitize, humanizer, detector)
- Frontend: Dashboard, Documents (drag-drop + progress), Humanize (abas, comparar, copiar/baixar), Detect (3 abas, highlights, sentenças), Sanitize (relatório + prévia), Settings (perfil, senha, notificações, zona de perigo), Billing (Stripe checkout/portal)
- UI: Tabs, Progress colorido, countWords igual ao backend

🚧 **Falta**
- Stripe webhook handler no worker (`apps/api/app/worker/tasks/billing.py` — stub)
- Calibrar pesos do detector com corpus PT-BR rotulado
- Testar humanizer contra API Anthropic real (hoje só mock)
- Testes de integração E2E (precisa Postgres/Redis reais)

## Licença

Proprietário — uso interno.