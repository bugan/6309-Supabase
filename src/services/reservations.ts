import { supabase } from '../lib/supabase'
import type { ReserveCarRequest, ReserveCarResponse, ReserveCarError } from '../types/reservas'

// ── reserveCarAtomic ──────────────────────────────────────────────────────────
// Chama a Edge Function reserve-car com o JWT do usuário logado.
// Lança ReserveCarError em qualquer status HTTP >= 400.
//
// Exemplo de uso:
//   const resultado = await reserveCarAtomic(request, idempotencyKey)
//   // resultado.locacao_id, .status, .start_at, .end_at

export async function reserveCarAtomic(
  request: ReserveCarRequest,
  idempotencyKey: string,
): Promise<ReserveCarResponse> {
  // Obter JWT do usuário — usamos a sessão do cliente Supabase (não service role)
  // para que auth.uid() funcione corretamente na RPC SECURITY DEFINER.
  const { data: { session } } = await supabase.auth.getSession()

  if (!session?.access_token) {
    throw {
      code:       'UNAUTHORIZED',
      message:    'Faça login para continuar.',
      statusCode: 401,
    } satisfies ReserveCarError
  }

  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reserve-car`

  let response: Response
  try {
    response = await fetch(url, {
      method:  'POST',
      headers: {
        'Content-Type':    'application/json',
        'Authorization':   `Bearer ${session.access_token}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(request),
    })
  } catch {
    // Erro de rede (offline, timeout, CORS)
    throw {
      code:       'SERVER_ERROR',
      message:    'Não foi possível conectar ao servidor. Verifique sua conexão.',
      statusCode: 0,
    } satisfies ReserveCarError
  }

  let body: Record<string, unknown>
  try {
    body = await response.json()
  } catch {
    throw {
      code:       'SERVER_ERROR',
      message:    'Resposta inválida do servidor.',
      statusCode: response.status,
    } satisfies ReserveCarError
  }

  if (response.ok) {
    return body as unknown as ReserveCarResponse
  }

  // ── Mapeamento de erros HTTP → ReserveCarError ────────────────────────────
  const { status } = response

  if (status === 409) {
    throw {
      code:       'CAR_UNAVAILABLE',
      message:    'Esse carro não está disponível no período selecionado.',
      details:    body.details as ReserveCarError['details'],
      statusCode: status,
    } satisfies ReserveCarError
  }

  if (status === 401) {
    throw {
      code:       'UNAUTHORIZED',
      message:    'Sua sessão expirou. Faça login novamente.',
      statusCode: status,
    } satisfies ReserveCarError
  }

  if (status === 403) {
    throw {
      code:       'FORBIDDEN',
      message:    'Você não tem permissão para realizar essa reserva.',
      statusCode: status,
    } satisfies ReserveCarError
  }

  if (status === 400) {
    const raw = typeof body.error === 'string' ? body.error : ''
    // FK violation = customer record missing
    const isFkError = raw.toLowerCase().includes('foreign key') ||
                      raw.toLowerCase().includes('não encontrado')
    throw {
      code:       'VALIDATION_ERROR',
      message:    isFkError
        ? 'Complete seu cadastro no perfil antes de reservar.'
        : (raw || 'Dados inválidos. Verifique as informações e tente novamente.'),
      statusCode: status,
    } satisfies ReserveCarError
  }

  if (status === 422) {
    throw {
      code:       'IDEMPOTENCY_CONFLICT',
      message:    'Essa chave de idempotência foi usada com parâmetros diferentes.',
      statusCode: status,
    } satisfies ReserveCarError
  }

  // 500 e demais — retriable
  throw {
    code:       'SERVER_ERROR',
    message:    'Ocorreu um erro interno. Você pode tentar novamente.',
    statusCode: status,
  } satisfies ReserveCarError
}
