import { useState, useCallback } from 'react'
import { reserveCarAtomic } from '../services/reservations'
import type {
  ReserveCarRequest,
  ReserveCarAccepted,
  ReserveCarError,
  ReserveCarStatus,
} from '../types/reservas'

// ── sessionStorage helpers ────────────────────────────────────────────────────
// Persistem a Idempotency-Key enquanto uma tentativa está em andamento.
// Se o usuário recarregar a página durante o submit, a mesma chave é reutilizada,
// prevenindo a criação de reservas duplicadas.

const SESSION_KEY = 'reserve-car:pending-attempt'

interface PendingAttempt {
  key: string
  veiculoId: string
  startAt:   string
  endAt:     string
}

function readAttempt(): PendingAttempt | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as PendingAttempt) : null
  } catch {
    return null
  }
}

function writeAttempt(attempt: PendingAttempt): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(attempt))
  } catch {
    // sessionStorage indisponível (modo privado restritivo) — continuar sem persistência
  }
}

function clearAttempt(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY)
  } catch {}
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export interface UseReserveCarReturn {
  /** Estado atual do ciclo de vida da requisição */
  status: ReserveCarStatus
  /** Erro tipado da última tentativa falha, ou null */
  error: ReserveCarError | null
  /** Dados da resposta bem-sucedida (202 Accepted), ou null */
  result: ReserveCarAccepted | null
  /** true se o erro for retriable (HTTP 500 / erro de rede) */
  isRetriable: boolean
  /**
   * Dispara uma tentativa de reserva.
   * Gerencia Idempotency-Key internamente:
   *  - gera um UUID novo para cada nova tentativa de veiculo+período
   *  - reutiliza a chave armazenada em sessionStorage para o mesmo veiculo+período
   *    (cobre o caso de reload de página durante o submit)
   */
  reserve: (request: ReserveCarRequest) => Promise<void>
  /** Volta ao estado idle e limpa o sessionStorage */
  reset: () => void
}

export function useReserveCar(): UseReserveCarReturn {
  const [status, setStatus] = useState<ReserveCarStatus>('idle')
  const [error,  setError]  = useState<ReserveCarError | null>(null)
  const [result, setResult] = useState<ReserveCarAccepted | null>(null)

  const reserve = useCallback(async (request: ReserveCarRequest) => {
    // Previne double-submit enquanto já há uma requisição em voo
    if (status === 'submitting') return

    setStatus('submitting')
    setError(null)

    // ── Resolução da Idempotency-Key ────────────────────────────────────────
    // Se já existe uma tentativa pendente para o mesmo veículo + período,
    // reutilizamos a chave para que o servidor identifique como idempotente
    // (evita criar reserva duplicada em caso de retry ou reload).
    const stored = readAttempt()
    const isSamePeriod =
      stored                                  &&
      stored.veiculoId === request.veiculo_id &&
      stored.startAt   === request.start_at   &&
      stored.endAt     === request.end_at

    const idempotencyKey = isSamePeriod ? stored.key : crypto.randomUUID()

    if (!isSamePeriod) {
      // Nova tentativa → persiste a chave antes de sair para a rede
      writeAttempt({
        key:       idempotencyKey,
        veiculoId: request.veiculo_id,
        startAt:   request.start_at,
        endAt:     request.end_at,
      })
      console.debug('[useReserveCar] nova tentativa, chave gerada')
    } else {
      console.debug('[useReserveCar] reutilizando chave do sessionStorage')
    }

    // ── Chamada à Edge Function ─────────────────────────────────────────────
    try {
      const data = await reserveCarAtomic(request, idempotencyKey)

      clearAttempt()           // sucesso → limpa a chave persistida
      setResult(data)
      setStatus('success')
    } catch (err) {
      const reserveErr = err as ReserveCarError

      // Só mantém a chave se o erro for retriable (500 / rede)
      // Para erros definitivos (409, 400, 401, 403) limpa imediatamente
      if (reserveErr.statusCode !== 500 && reserveErr.statusCode !== 0) {
        clearAttempt()
      }

      setError(reserveErr)
      setStatus('error')
    }
  }, [status])

  const reset = useCallback(() => {
    setStatus('idle')
    setError(null)
    setResult(null)
    clearAttempt()
  }, [])

  return {
    status,
    error,
    result,
    isRetriable: error?.statusCode === 500 || error?.statusCode === 0,
    reserve,
    reset,
  }
}
