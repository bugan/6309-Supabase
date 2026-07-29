# Modelos de Dados — Hermex

## TypeScript Types (`src/types/`)

### veiculo.ts

```ts
interface Marca {
  nome: string
  logo_url: string | null
}

interface Grupo {
  nome: string
}

interface ImagemVeiculo {
  url: string
  ordem: number
}

interface Veiculo {
  id: string
  created_at: string
  modelo: string
  ano: number
  categoria: string
  transmissao: 'manual' | 'automatico'
  preco_por_dia: number
  placa: string
  cor: string
  capacidade_passageiros: number
  capacidade_malas: number
  ar_condicionado: boolean
  trava_eletrica: boolean
  freio_abs: boolean
  direcao_hidraulica: boolean
  eletrico: boolean
  disponivel: boolean
  marca_id: string
  grupo_id: string | null
  marcas: Marca
  grupos: Grupo | null
  imagens_veiculo: ImagemVeiculo[]
}
```

---

### protecao.ts

```ts
type ProtectionTier = 'basic' | 'standard' | 'advanced'

interface CoberturaPlan {
  descricao: string
  ordem: number
}

interface PlanoProtecao {
  id: string
  nome: string
  preco_por_dia: number
  coberturas_plano: CoberturaPlan[]
}

// Mapeamento de nome do banco para tier visual
const TIER_BY_NAME: Record<string, ProtectionTier> = {
  'Básica': 'basic',
  'Padrão': 'standard',
  'Avançada': 'advanced',
}
```

---

### reservas.ts

```ts
interface ReserveCarRequest {
  veiculo_id: string
  start_at: string          // ISO 8601 com timezone
  end_at: string            // ISO 8601 com timezone
  filial_retirada_id?: string
  filial_devolucao_id?: string
  observacoes?: string
}

interface ReserveCarAccepted {
  job_id: string
  status: 'pending'
  message: string
}

interface ReserveStatusResponse {
  job_id: string
  veiculo_id: string
  user_id: string
  status: 'pending' | 'success' | 'error'
  locacao_id: string | null
  error_message: string | null
  created_at: string
  updated_at: string
}

type ReserveCarErrorCode =
  | 'CAR_UNAVAILABLE'        // 409 — veículo já reservado
  | 'VALIDATION_ERROR'       // 400 — dados inválidos
  | 'UNAUTHORIZED'           // 401 — não autenticado
  | 'FORBIDDEN'              // 403 — sem permissão
  | 'IDEMPOTENCY_CONFLICT'   // 422 — chave de idempotência conflitante
  | 'SERVER_ERROR'           // 500 — erro interno

interface ReserveCarError {
  code: ReserveCarErrorCode
  message: string
  details?: unknown
  statusCode: number
}

interface ReservationFormValues {
  pickupDate: string        // YYYY-MM-DD
  pickupTime: string        // HH:00
  returnDate: string        // YYYY-MM-DD
  returnTime: string        // HH:00
}

interface ReservationFormErrors {
  pickupDate?: string
  pickupTime?: string
  returnDate?: string
  returnTime?: string
  period?: string           // erro de período (duração mínima/máxima)
}

type ReserveCarStatus = 'idle' | 'submitting' | 'success' | 'error'
```

---

## Banco de Dados — Schema Resumido

### Tabela: `veiculos`
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| modelo | text | |
| ano | integer | |
| categoria | text | |
| transmissao | text | |
| preco_por_dia | numeric | |
| placa | text UNIQUE | |
| cor | text | |
| capacidade_passageiros | integer | |
| capacidade_malas | integer | |
| ar_condicionado | boolean | |
| trava_eletrica | boolean | |
| freio_abs | boolean | |
| direcao_hidraulica | boolean | |
| eletrico | boolean | |
| disponivel | boolean | |
| marca_id | uuid FK → marcas | |
| grupo_id | uuid FK → grupos | |

### Tabela: `locacoes`
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| cliente_id | uuid FK → clientes | |
| veiculo_id | uuid FK → veiculos | |
| plano_protecao_id | uuid FK → planos_protecao | nullable |
| filial_retirada_id | uuid FK → filiais | nullable |
| filial_devolucao_id | uuid FK → filiais | nullable |
| inicio | timestamptz | Data/hora de início |
| fim | timestamptz | Data/hora de fim |
| status | text | pendente/confirmada/em_andamento/concluida/cancelada |
| observacoes | text | nullable |

### Tabela: `reservas_status`
| Coluna | Tipo | Descrição |
|---|---|---|
| job_id | uuid PK | |
| veiculo_id | uuid FK → veiculos | |
| user_id | uuid FK → auth.users | |
| status | text | pending/success/error |
| locacao_id | uuid FK → locacoes | nullable — preenchido em success |
| error_message | text | nullable — preenchido em error |
| idempotency_key | text | |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### Tabela: `bloqueios_veiculo`
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| veiculo_id | uuid FK → veiculos | |
| locacao_id | uuid FK → locacoes | nullable |
| inicio | timestamptz | |
| fim | timestamptz | |
| motivo | text | 'reserva', 'manutencao', 'manual' |

### Tabela: `requisicoes_idempotencia`
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| chave | text | Idempotency-Key do header |
| usuario_id | uuid FK → auth.users | |
| veiculo_id | uuid FK → veiculos | |
| payload_hash | text | Hash do body da requisição |
| locacao_id | uuid FK → locacoes | |
| resposta | jsonb | Response cacheada |
| UNIQUE | (chave, usuario_id) | |

---

## RPC Functions

### `veiculos_disponiveis(p_data_retirada, p_data_devolucao, p_localidade)`
Retorna veículos sem conflito de datas com `bloqueios_veiculo` e `locacoes`.

### `reserva_enqueue(p_veiculo_id, p_user_id, p_start_at, p_end_at, p_idempotency_key, ...)`
- Verifica idempotência via `reservas_status`
- Insere job em `reservas_status` (status=pending)
- Enfileira mensagem no pgmq
- Retorna `{ job_id }`

### `reservar_veiculo_atomico(p_job_id, p_veiculo_id, p_cliente_id, p_start_at, p_end_at, ...)`
- Lock pessimista (`FOR UPDATE NOWAIT`)
- Detecta sobreposição de datas
- INSERT em `locacoes` + `bloqueios_veiculo`
- Cache em `requisicoes_idempotencia`
- Retorna `{ locacao_id }`

### `reserva_queue_read(p_batch_size, p_visibility_timeout)`
Wrapper de `pgmq.read()`.

### `reserva_queue_delete(p_queue_name, p_msg_id)`
Wrapper de `pgmq.delete()`.
