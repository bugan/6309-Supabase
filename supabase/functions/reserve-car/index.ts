import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ── Constantes ─────────────────────────────────────────────────────────────

const TOLERANCIA_MINUTOS = 5
const DURACAO_MINIMA_MS  = 60 * 60 * 1000  // 1 hora

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, idempotency-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// ── Helpers ────────────────────────────────────────────────────────────────

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isValidUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
}

// ── Handler principal ──────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return json({ error: 'Método não permitido' }, 405)
  }

  // ── 1. Autenticação ──────────────────────────────────────────────────────
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return json({ error: 'Token de autenticação ausente' }, 401)
  }

  // Idempotency-Key obrigatória — incluída no payload da fila
  const idempotencyKey = req.headers.get('Idempotency-Key')?.trim() || null
  if (!idempotencyKey) {
    return json({ error: 'O header Idempotency-Key é obrigatório' }, 400)
  }

  // ── 2. Cliente com contexto do usuário (anon key + JWT) ──────────────────
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return json({ error: 'Token inválido ou expirado' }, 401)
  }

  // ── 3. Parse do body ─────────────────────────────────────────────────────
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Body deve ser JSON válido' }, 400)
  }

  const {
    veiculo_id,
    start_at,
    end_at,
    filial_retirada_id  = null,
    filial_devolucao_id = null,
    observacoes         = null,
  } = body as Record<string, unknown>

  // ── 4. Validação dos campos obrigatórios ─────────────────────────────────
  if (!veiculo_id || typeof veiculo_id !== 'string' || !isValidUuid(veiculo_id)) {
    return json({ error: 'veiculo_id inválido ou ausente (deve ser UUID)' }, 400)
  }
  if (!start_at || typeof start_at !== 'string') {
    return json({ error: 'start_at é obrigatório (ISO 8601)' }, 400)
  }
  if (!end_at || typeof end_at !== 'string') {
    return json({ error: 'end_at é obrigatório (ISO 8601)' }, 400)
  }

  const startDate = new Date(start_at)
  const endDate   = new Date(end_at)

  if (isNaN(startDate.getTime())) {
    return json({ error: 'start_at não é uma data válida' }, 400)
  }
  if (isNaN(endDate.getTime())) {
    return json({ error: 'end_at não é uma data válida' }, 400)
  }

  const agora = new Date()

  if (startDate < new Date(agora.getTime() - TOLERANCIA_MINUTOS * 60 * 1000)) {
    return json({ error: 'start_at não pode estar no passado' }, 400)
  }

  if (endDate <= startDate) {
    return json({ error: 'end_at deve ser posterior a start_at' }, 400)
  }

  if (endDate.getTime() - startDate.getTime() < DURACAO_MINIMA_MS) {
    return json({ error: 'A duração mínima da reserva é 1 hora' }, 400)
  }

  if (filial_retirada_id !== null) {
    if (typeof filial_retirada_id !== 'string' || !isValidUuid(filial_retirada_id)) {
      return json({ error: 'filial_retirada_id inválido (deve ser UUID)' }, 400)
    }
  }
  if (filial_devolucao_id !== null) {
    if (typeof filial_devolucao_id !== 'string' || !isValidUuid(filial_devolucao_id)) {
      return json({ error: 'filial_devolucao_id inválido (deve ser UUID)' }, 400)
    }
  }

  // ── 5. Verificação de existência do veículo ──────────────────────────────
  const { data: veiculoExiste, error: veiculoErr } = await supabase
    .from('veiculos')
    .select('id')
    .eq('id', veiculo_id)
    .maybeSingle()

  if (veiculoErr) {
    console.error(`[reserve-car] erro ao verificar veículo`, JSON.stringify({ veiculo_id, user_id: user.id, error: veiculoErr.message }))
    return json({ error: 'Erro interno ao verificar o veículo' }, 500)
  }

  if (!veiculoExiste) {
    console.warn(`[reserve-car] veículo não encontrado`, JSON.stringify({ veiculo_id, user_id: user.id }))
    return json({ error: 'Veículo não encontrado', veiculo_id }, 404)
  }

  // ── 6. Enfileirar reserva via RPC atômica ────────────────────────────────
  // reserva_enqueue: insere reservas_status + pgmq.send em uma transação
  console.info(`[reserve-car] enfileirando reserva`, JSON.stringify({
    veiculo_id,
    user_id:  user.id,
    start_at: startDate.toISOString(),
    end_at:   endDate.toISOString(),
  }))

  const { data: enqueueResult, error: enqueueErr } = await supabase.rpc('reserva_enqueue', {
    p_veiculo_id:          veiculo_id,
    p_start_at:            startDate.toISOString(),
    p_end_at:              endDate.toISOString(),
    p_filial_retirada_id:  filial_retirada_id  ?? null,
    p_filial_devolucao_id: filial_devolucao_id ?? null,
    p_observacoes:         typeof observacoes === 'string' ? observacoes : null,
    p_idempotency_key:     idempotencyKey,
  })

  if (enqueueErr) {
    const msg = enqueueErr.message ?? ''

    if (msg.includes('foreign key') || msg.includes('violates')) {
      console.warn(`[reserve-car] FK violation`, JSON.stringify({ veiculo_id, user_id: user.id, msg }))
      return json({ error: 'Dados inválidos: filial não encontrada' }, 400)
    }

    console.error(`[reserve-car] erro ao enfileirar reserva`, JSON.stringify({
      veiculo_id,
      user_id: user.id,
      code:    enqueueErr.code,
      msg,
    }))
    return json({ error: 'Erro interno ao processar a reserva' }, 500)
  }

  const jobId    = (enqueueResult as Record<string, unknown>).job_id as string
  const isIdemp  = (enqueueResult as Record<string, unknown>).idempotent as boolean

  console.info(`[reserve-car] reserva enfileirada`, JSON.stringify({
    job_id:      jobId,
    veiculo_id,
    user_id:     user.id,
    idempotent:  isIdemp,
  }))

  return json({
    job_id:   jobId,
    status:   'pending',
    message:  'Reserva em processamento',
  }, 202)
})

/*
───────────────────────────────────────────────────────────────────────────────
Exemplo de requisição:

  POST /functions/v1/reserve-car
  Authorization: Bearer <JWT do usuário>
  Idempotency-Key: req-550e8400-e29b-41d4-a716-446655440000
  Content-Type: application/json

  {
    "veiculo_id":          "a1b2c3d4-...",
    "start_at":            "2026-06-10T09:00:00Z",
    "end_at":              "2026-06-12T09:00:00Z",
    "filial_retirada_id":  "f1f2f3f4-...",
    "filial_devolucao_id": "f1f2f3f4-...",
    "observacoes":         "Preciso de cadeirinha infantil"
  }

Resposta 202 Accepted:
  {
    "job_id":  "99887766-...",
    "status":  "pending",
    "message": "Reserva em processamento"
  }

Consultar status:
  GET /functions/v1/reserve-status?job_id=99887766-...
  Authorization: Bearer <JWT do usuário>
───────────────────────────────────────────────────────────────────────────────
*/
