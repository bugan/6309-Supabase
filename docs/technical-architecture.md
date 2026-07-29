# Arquitetura Técnica — Hermex

## 1. Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 18, TypeScript 5, Vite 6 |
| Estilo | Tailwind CSS 3 |
| Roteamento | React Router DOM 7 |
| Backend-as-a-Service | Supabase (Postgres, Auth, Storage, Edge Functions) |
| Fila assíncrona | pgmq (PostgreSQL Message Queue) |
| Agendamento | pg_cron |
| Runtime Edge Functions | Deno (Supabase Functions) |

---

## 2. Estrutura de Pastas

```
Hermex/
├── src/
│   ├── components/          # Componentes reutilizáveis
│   │   ├── ui/              # Primitivos de UI (Button, TextField, etc.)
│   │   ├── Header/
│   │   ├── Footer/
│   │   ├── CarSearchBar/
│   │   ├── VehicleCard/
│   │   ├── ProtectionCard/
│   │   ├── ReservationForm.tsx
│   │   ├── ProtectedRoute.tsx
│   │   ├── Breadcrumbs/
│   │   └── CategoryIcon/
│   ├── contexts/
│   │   └── AuthContext.tsx   # Estado global de autenticação
│   ├── hooks/
│   │   ├── useVeiculos.ts    # Busca de veículos com filtros
│   │   └── useReserveCar.ts  # Lifecycle de reserva (idle→submitting→success/error)
│   ├── lib/
│   │   └── supabase.ts       # Client Supabase configurado
│   ├── pages/
│   │   ├── HomePage.tsx
│   │   ├── CarListingPage.tsx
│   │   ├── CarDetailPage.tsx
│   │   ├── ReservationPage.tsx  (legacy)
│   │   ├── AuthPage.tsx
│   │   ├── CadastroVeiculoPage.tsx
│   │   ├── ProfilePage.tsx
│   │   └── MyReservationsPage.tsx
│   ├── services/
│   │   ├── veiculos.ts
│   │   ├── protecao.ts
│   │   ├── clientes.ts
│   │   ├── locacoes.ts
│   │   └── reservations.ts
│   ├── types/
│   │   ├── veiculo.ts
│   │   ├── protecao.ts
│   │   └── reservas.ts
│   ├── App.tsx               # Roteamento
│   └── main.tsx              # Entry point + AuthProvider
├── supabase/
│   ├── functions/
│   │   ├── reserve-car/index.ts
│   │   ├── reserve-status/index.ts
│   │   ├── process-reserve-queue/index.ts
│   │   └── cadastrar-veiculo/index.ts
│   └── migrations/
│       ├── 20260529180000_create_bloqueios_idempotencia.sql
│       ├── 20260529180001_create_rpc_reservar_veiculo_atomico.sql
│       └── 20260531000000_pgmq_reservas.sql
├── index.html
├── tailwind.config.ts
├── vite.config.ts
└── package.json
```

---

## 3. Diagrama de Fluxo — Reserva Assíncrona

```
┌─────────────────────────────────────────────────────────────────┐
│  CLIENTE (Browser)                                              │
│                                                                 │
│  CarDetailPage                                                  │
│       │ submit + Idempotency-Key                                │
│       ▼                                                         │
│  useReserveCar.reserve()                                        │
│       │ POST /functions/v1/reserve-car                          │
└───────┼─────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│  SUPABASE EDGE FUNCTION: reserve-car                            │
│                                                                 │
│  1. Valida JWT (auth.uid())                                     │
│  2. Valida body (veiculo_id, start_at, end_at)                  │
│  3. Valida Idempotency-Key header                               │
│  4. Chama RPC reserva_enqueue()                                 │
│       └─ Verifica chave idempotência na reservas_status         │
│       └─ Insere job em reservas_status (status=pending)         │
│       └─ Enfileira mensagem no pgmq 'reservas'                  │
│  5. Retorna 202 { job_id, status: "pending" }                   │
└───────┬─────────────────────────────────────────────────────────┘
        │
        │ 202 Accepted
        ▼
┌─────────────────────────────────────────────────────────────────┐
│  CLIENTE — MyReservationsPage                                   │
│                                                                 │
│  Polling GET /functions/v1/reserve-status?job_id=<uuid>         │
│  a cada 3s, timeout em 2 minutos                                │
└─────────────────────────────────────────────────────────────────┘

        (em paralelo, servidor)
        ▼
┌─────────────────────────────────────────────────────────────────┐
│  pg_cron → EDGE FUNCTION: process-reserve-queue                 │
│                                                                 │
│  1. Lê até 10 msgs do pgmq (30s visibility timeout)             │
│  2. Para cada msg, chama RPC reservar_veiculo_atomico()         │
│       ├─ Lock pessimista (FOR UPDATE NOWAIT)                    │
│       ├─ Detecção de sobreposição de datas                      │
│       ├─ INSERT locacoes + bloqueios_veiculo                    │
│       └─ Cache em requisicoes_idempotencia                      │
│  3. Atualiza reservas_status (success | error)                  │
│  4. Deleta msg da fila                                          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Variáveis de Ambiente

| Variável | Descrição | Obrigatória |
|---|---|---|
| `VITE_SUPABASE_URL` | URL do projeto Supabase | Sim |
| `VITE_SUPABASE_ANON_KEY` | Chave anon pública do Supabase | Sim |

Arquivo: `.env.local` na raiz do projeto.

---

## 5. Autenticação

- Supabase Auth com JWT.
- AuthContext (`src/contexts/AuthContext.tsx`) gerencia `user`, `session`, `loading` e `signOut`.
- ProtectedRoute (`src/components/ProtectedRoute.tsx`) redireciona não-autenticados para `/auth`.
- Edge Functions validam o JWT via `Authorization: Bearer <token>`.

---

## 6. Banco de Dados — Tabelas Principais

| Tabela | Descrição |
|---|---|
| `veiculos` | Catálogo de veículos |
| `marcas` | Marcas de veículos |
| `grupos` | Grupos/categorias de veículos |
| `imagens_veiculo` | Imagens associadas a veículos |
| `clientes` | Perfis de usuários (extends auth.users) |
| `locacoes` | Reservas efetivadas |
| `bloqueios_veiculo` | Períodos bloqueados por reserva ou manual |
| `planos_protecao` | Planos de proteção disponíveis |
| `coberturas_plano` | Coberturas de cada plano |
| `requisicoes_idempotencia` | Cache de respostas para chaves de idempotência |
| `reservas_status` | Status de jobs assíncronos de reserva |
| `filiais` | Filiais de retirada/devolução |
