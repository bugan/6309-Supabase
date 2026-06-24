import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ── Constantes ─────────────────────────────────────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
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

  if (req.method !== 'GET') {
    return json({ error: 'Método não permitido' }, 405)
  }

  // ── 1. Autenticação ──────────────────────────────────────────────────────
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return json({ error: 'Token de autenticação ausente' }, 401)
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

  // ── 3. Extrair e validar job_id da query string ──────────────────────────
  const url    = new URL(req.url)
  const jobId  = url.searchParams.get('job_id')?.trim() ?? null

  if (!jobId) {
    return json({ error: 'O parâmetro job_id é obrigatório' }, 400)
  }

  if (!isValidUuid(jobId)) {
    return json({ error: 'job_id inválido (deve ser UUID)' }, 400)
  }

  // ── 4. Consultar status ──────────────────────────────────────────────────
  // RLS garante que o usuário só vê seus próprios jobs (user_id = auth.uid())
  const { data: statusRecord, error: dbErr } = await supabase
    .from('reservas_status')
    .select('job_id, veiculo_id, user_id, status, locacao_id, error_message, created_at, updated_at')
    .eq('job_id', jobId)
    .maybeSingle()

  if (dbErr) {
    console.error(`[reserve-status] erro ao consultar status`, JSON.stringify({
      job_id:  jobId,
      user_id: user.id,
      error:   dbErr.message,
    }))
    return json({ error: 'Erro interno ao consultar o status' }, 500)
  }

  if (!statusRecord) {
    console.warn(`[reserve-status] job não encontrado`, JSON.stringify({ job_id: jobId, user_id: user.id }))
    return json({ error: 'Job não encontrado', job_id: jobId }, 404)
  }

  console.info(`[reserve-status] status consultado`, JSON.stringify({
    job_id:  jobId,
    user_id: user.id,
    status:  statusRecord.status,
  }))

  return json(statusRecord)
})

/*
───────────────────────────────────────────────────────────────────────────────
Exemplo de requisição:

  GET /functions/v1/reserve-status?job_id=99887766-...
  Authorization: Bearer <JWT do usuário>

Resposta 200 (pending):
  {
    "job_id":        "99887766-...",
    "veiculo_id":    "a1b2c3d4-...",
    "user_id":       "u1u2u3u4-...",
    "status":        "pending",
    "locacao_id":    null,
    "error_message": null,
    "created_at":    "2026-05-31T12:00:00Z",
    "updated_at":    "2026-05-31T12:00:00Z"
  }

Resposta 200 (success):
  {
    "job_id":        "99887766-...",
    "status":        "success",
    "locacao_id":    "loc123-...",
    "error_message": null,
    ...
  }

Resposta 200 (error):
  {
    "job_id":        "99887766-...",
    "status":        "error",
    "locacao_id":    null,
    "error_message": "VEICULO_INDISPONIVEL",
    ...
  }
───────────────────────────────────────────────────────────────────────────────
*/
