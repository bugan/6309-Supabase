# Serviços e API — Hermex

## 1. Hooks de Dados

### useVeiculos (`src/hooks/useVeiculos.ts`)

```ts
interface VeiculosFiltros {
  dataRetirada?: string    // YYYY-MM-DD
  dataDevolucao?: string   // YYYY-MM-DD
  localidade?: string
}

function useVeiculos(filtros?: VeiculosFiltros): {
  veiculos: Veiculo[]
  loading: boolean
  error: string | null
}
```

- Chama `fetchVeiculos(filtros)` sempre que `filtros` muda (memoized via `JSON.stringify`).
- Implementa cancellation flag para evitar state updates em componentes desmontados.

---

### useReserveCar (`src/hooks/useReserveCar.ts`)

```ts
function useReserveCar(): {
  status: 'idle' | 'submitting' | 'success' | 'error'
  error: ReserveCarError | null
  result: ReserveCarAccepted | null
  isRetriable: boolean
  reserve: (request: ReserveCarRequest) => Promise<void>
  reset: () => void
}
```

**Ciclo de vida do status:**
```
idle → submitting → success
                 ↘ error (isRetriable: true)  → (retry) → submitting
                 ↘ error (isRetriable: false) → reset() → idle
```

**Gerenciamento de Idempotency-Key:**
- Na primeira chamada: gera UUID e salva em `sessionStorage['idempotency-key']`
- Em erros retriable (5xx, network): reutiliza a mesma chave
- Em erros fatais (400, 401, 403, 409, 422): remove a chave para nova tentativa limpa
- Em sucesso: remove a chave do storage

---

## 2. Serviços (src/services/)

### veiculos.ts

```ts
// Busca veículos disponíveis via RPC
fetchVeiculos(filtros?: VeiculosFiltros): Promise<Veiculo[]>
  // → RPC: veiculos_disponiveis(p_data_retirada, p_data_devolucao, p_localidade)

// Busca veículo por ID com dados relacionados
fetchVeiculoById(id: string): Promise<Veiculo>
  // → SELECT veiculos com join em: marcas, grupos, imagens_veiculo
```

---

### protecao.ts

```ts
// Busca todos os planos de proteção com coberturas
fetchPlanosProtecao(): Promise<PlanoProtecao[]>
  // → SELECT planos_protecao ORDER BY preco_por_dia ASC
  // → Inclui coberturas_plano ordenadas por campo ordem
```

---

### clientes.ts

```ts
// Busca cliente pelo user ID
fetchCliente(userId: string): Promise<Cliente | null>
  // → SELECT clientes WHERE id = userId

// Cria ou atualiza registro de cliente
upsertCliente(cliente: {
  id: string
  nome?: string
  cpf?: string
  telefone?: string
  cnh_numero?: string
  cnh_validade?: string
}): Promise<void>
  // → UPSERT clientes ON CONFLICT (id) DO UPDATE
```

---

### locacoes.ts

```ts
// Busca reservas do cliente com dados do veículo e proteção
fetchLocacoesByCliente(clienteId: string): Promise<Locacao[]>
  // → SELECT locacoes WHERE cliente_id = clienteId
  // → Inclui: veiculos (com imagens_veiculo), planos_protecao

// [DEPRECATED] Cria reserva diretamente — substituído pelo fluxo Edge Function
criarLocacao(params): Promise<Locacao>
```

---

### reservations.ts

```ts
// Envia requisição de reserva para Edge Function (retorna 202 Accepted)
reserveCarAtomic(
  request: ReserveCarRequest,
  idempotencyKey: string
): Promise<ReserveCarAccepted>
  // POST /functions/v1/reserve-car
  // Headers: Authorization: Bearer <jwt>, Idempotency-Key: <uuid>
  // Body: { veiculo_id, start_at, end_at, filial_retirada_id?, filial_devolucao_id?, observacoes? }
  // Success: { job_id, status: "pending", message }
  // Errors: throw ReserveCarError com code e statusCode

// Consulta status de um job de reserva
getReserveStatus(jobId: string): Promise<ReserveStatusResponse>
  // GET /functions/v1/reserve-status?job_id=<uuid>
  // Headers: Authorization: Bearer <jwt>
  // Returns: { job_id, veiculo_id, user_id, status, locacao_id, error_message, created_at, updated_at }

// Busca jobs pendentes do usuário atual
fetchPendingJobs(): Promise<ReserveStatusResponse[]>
  // SELECT reservas_status WHERE user_id = auth.uid() AND status = 'pending'
```

---

## 3. Tratamento de Erros — reserveCarAtomic

| HTTP Status | ReserveCarError.code | isRetriable | Mensagem Sugerida |
|---|---|---|---|
| 409 | `CAR_UNAVAILABLE` | false | "Veículo indisponível para o período selecionado" |
| 400 | `VALIDATION_ERROR` | false | "Dados inválidos. Verifique as datas." |
| 401 | `UNAUTHORIZED` | false | "Sessão expirada. Faça login novamente." |
| 403 | `FORBIDDEN` | false | "Você não tem permissão para esta ação." |
| 422 | `IDEMPOTENCY_CONFLICT` | false | "Requisição conflitante em andamento." |
| 500 | `SERVER_ERROR` | true | "Erro interno. Tente novamente." |
| 0 (network) | `SERVER_ERROR` | true | "Não foi possível conectar ao servidor." |
