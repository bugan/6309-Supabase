// ── Request / Response ────────────────────────────────────────────────────────

export interface ReserveCarRequest {
  veiculo_id: string
  start_at: string                  // ISO 8601 UTC — ex: "2026-06-10T09:00:00.000Z"
  end_at: string                    // ISO 8601 UTC — ex: "2026-06-12T09:00:00.000Z"
  filial_retirada_id?: string | null
  filial_devolucao_id?: string | null
  observacoes?: string | null
}

// Resposta 202: reserva enfileirada — use job_id para consultar o status
export interface ReserveCarAccepted {
  job_id:  string
  status:  'pending'
  message: string
}

// Resposta do endpoint GET /reserve-status?job_id=<uuid>
export interface ReserveStatusResponse {
  job_id:        string
  veiculo_id:    string
  user_id:       string
  status:        'pending' | 'success' | 'error'
  locacao_id:    string | null
  error_message: string | null
  created_at:    string
  updated_at:    string
}

// ── Error types ───────────────────────────────────────────────────────────────

export type ReserveCarErrorCode =
  | 'CAR_UNAVAILABLE'       // 409 — conflito de datas
  | 'VALIDATION_ERROR'      // 400 — payload inválido (inclui FK)
  | 'UNAUTHORIZED'          // 401 — sem sessão / sessão expirada
  | 'FORBIDDEN'             // 403 — usuário tentou reservar para outro cliente
  | 'IDEMPOTENCY_CONFLICT'  // 422 — mesma chave com payload diferente
  | 'SERVER_ERROR'          // 500+ — erro inesperado (retriable)

export interface ReserveCarError {
  code: ReserveCarErrorCode
  message: string           // mensagem amigável para exibição
  details?: {
    veiculo_id?: string
    start_at?: string
    end_at?: string
  }
  statusCode: number
}

// ── Form ──────────────────────────────────────────────────────────────────────

export interface ReservationFormValues {
  pickupDate: string        // "YYYY-MM-DD"
  pickupTime: string        // "HH:00"
  returnDate: string        // "YYYY-MM-DD"
  returnTime: string        // "HH:00"
}

export interface ReservationFormErrors {
  pickupDate?: string
  pickupTime?: string
  returnDate?: string
  returnTime?: string
  period?: string           // erro cross-field (duração min/max)
}

// ── State machine ─────────────────────────────────────────────────────────────

export type ReserveCarStatus = 'idle' | 'submitting' | 'success' | 'error'
