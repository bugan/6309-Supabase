# Edge Functions — Hermex

Runtime: **Deno** (Supabase Edge Functions)  
Base URL: `https://<project-ref>.supabase.co/functions/v1`

---

## 1. POST `/functions/v1/reserve-car`

**Arquivo:** `supabase/functions/reserve-car/index.ts`

### Request
```http
POST /functions/v1/reserve-car
Authorization: Bearer <jwt-token>
Content-Type: application/json
Idempotency-Key: <uuid>

{
  "veiculo_id": "uuid",
  "start_at": "2026-07-01T08:00:00-03:00",
  "end_at": "2026-07-03T18:00:00-03:00",
  "filial_retirada_id": "uuid",       // opcional
  "filial_devolucao_id": "uuid",      // opcional
  "observacoes": "string"             // opcional
}
```

### Response — Sucesso (202)
```json
{
  "job_id": "uuid",
  "status": "pending",
  "message": "Reserva enfileirada para processamento"
}
```

### Validações
- `Idempotency-Key` header: obrigatório, formato UUID
- `veiculo_id`: obrigatório, formato UUID
- `start_at` / `end_at`: ISO 8601 válido, timezone obrigatório
- `start_at` deve estar no futuro (tolerância de 5 minutos)
- `end_at` deve ser ao menos 1 hora após `start_at`
- Usuário deve estar autenticado (JWT válido)

### Errors
| Status | Código | Condição |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body inválido ou datas malformadas |
| 401 | `UNAUTHORIZED` | JWT ausente ou expirado |
| 404 | — | Veículo não encontrado |
| 500 | `SERVER_ERROR` | Erro interno no enqueue |

---

## 2. GET `/functions/v1/reserve-status`

**Arquivo:** `supabase/functions/reserve-status/index.ts`

### Request
```http
GET /functions/v1/reserve-status?job_id=<uuid>
Authorization: Bearer <jwt-token>
```

### Response — Sucesso (200)
```json
{
  "job_id": "uuid",
  "veiculo_id": "uuid",
  "user_id": "uuid",
  "status": "pending | success | error",
  "locacao_id": "uuid | null",
  "error_message": "string | null",
  "created_at": "2026-07-01T08:00:00Z",
  "updated_at": "2026-07-01T08:00:05Z"
}
```

### Errors
| Status | Condição |
|---|---|
| 400 | `job_id` ausente ou formato UUID inválido |
| 401 | JWT ausente ou expirado |
| 404 | Job não encontrado (ou não pertence ao usuário) |
| 500 | Erro interno |

---

## 3. POST `/functions/v1/process-reserve-queue`

**Arquivo:** `supabase/functions/process-reserve-queue/index.ts`

Chamado pelo **pg_cron** automaticamente. Não é chamado pelo frontend.

### Request (serviço interno)
```http
POST /functions/v1/process-reserve-queue
Authorization: Bearer <service-role-key>
```

### Lógica de Processamento
1. Lê até **10 mensagens** do pgmq queue `'reservas'` (visibility timeout: 30s)
2. Para cada mensagem:
   a. Chama RPC `reservar_veiculo_atomico(job_id, veiculo_id, user_id, start_at, end_at, ...)`
   b. Em sucesso: atualiza `reservas_status.status = 'success'`, seta `locacao_id`
   c. Em erro de negócio (ex: veículo indisponível): atualiza `status = 'error'`, seta `error_message`
   d. Em ambos os casos: deleta a mensagem da fila via `reserva_queue_delete`
3. Erros inesperados (exceções não tratadas): mensagem permanece na fila para retry após visibility timeout

### Response (200)
```json
{
  "processed": 3,
  "success": 2,
  "errors": 1
}
```

### Agendamento via pg_cron
```sql
SELECT cron.schedule(
  'process-reserve-queue',
  '* * * * *',   -- todo minuto
  $$
    SELECT net.http_post(
      url := 'https://<project-ref>.supabase.co/functions/v1/process-reserve-queue',
      headers := '{"Authorization": "Bearer <service-role-key>"}'::jsonb
    );
  $$
);
```

---

## 4. POST `/functions/v1/cadastrar-veiculo`

**Arquivo:** `supabase/functions/cadastrar-veiculo/index.ts`

### Request
```http
POST /functions/v1/cadastrar-veiculo
Authorization: Bearer <anon-key>
Content-Type: multipart/form-data

Fields:
  modelo: string
  marcaId: uuid | ""          # UUID se marca existente
  novaMarcaNome: string        # Usado se marcaId === ""
  novaMarcaLogo: string        # URL do logo da nova marca (opcional)
  ano: number
  cor: string
  categoria: string
  transmissao: "manual" | "automatico"
  placa: string
  precoPorDia: number
  capacidadePassageiros: number
  capacidadeMalas: number
  arCondicionado: "true" | "false"
  travaEletrica: "true" | "false"
  freioAbs: "true" | "false"
  direcaoHidraulica: "true" | "false"
  eletrico: "true" | "false"
  imagens[]: File[]            # Até 6 arquivos de imagem
```

### Response — Sucesso (201)
```json
{
  "id": "uuid-do-veiculo-criado"
}
```

### Lógica Interna
1. Se `marcaId` vazio: INSERT em `marcas` com `novaMarcaNome`
2. INSERT em `veiculos` com todos os dados
3. Para cada imagem: upload para Storage bucket `veiculos` no path `<veiculoId>/<ordem>.ext`
4. INSERT em `imagens_veiculo` com URL pública e ordem

### Errors
| Status | Condição |
|---|---|
| 400 | Campos obrigatórios ausentes |
| 500 | Erro no upload ou inserção |

---

## Variáveis de Ambiente das Edge Functions

As Edge Functions têm acesso automático às seguintes variáveis no ambiente Supabase:
- `SUPABASE_URL` — URL do projeto
- `SUPABASE_SERVICE_ROLE_KEY` — Chave de serviço (acesso total, bypass RLS)
- `SUPABASE_ANON_KEY` — Chave anônima pública

O client de serviço é criado com `createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)` nas funções que precisam de acesso privilegiado.
