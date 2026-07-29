import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ── Tipos ──────────────────────────────────────────────────────────────────

interface ReservaPayload {
  job_id:              string
  veiculo_id:          string
  user_id:             string
  start_at:            string
  end_at:              string
  filial_retirada_id:  string | null
  filial_devolucao_id: string | null
  observacoes:         string | null
  idempotency_key:     string | null
}

interface QueueMessage {
  msg_id:      number
  read_ct:     number
  enqueued_at: string
  vt:          string
  message:     ReservaPayload
}

// ── Handler principal ──────────────────────────────────────────────────────

Deno.serve(async (_req: Request) => {
  // service_role: bypassa RLS e tem acesso às funções de fila
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  console.info(`[process-reserve-queue] iniciando lote`, JSON.stringify({ ts: new Date().toISOString() }))

  // ── 1. Ler até 10 mensagens da fila (visibility timeout = 30 s) ──────────
  const { data: messages, error: readErr } = await supabase
    .rpc('reserva_queue_read', { batch_size: 10 })

  if (readErr) {
    console.error(`[process-reserve-queue] erro ao ler fila`, JSON.stringify({ error: readErr.message }))
    return new Response(JSON.stringify({ error: 'Falha ao ler a fila' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const batch = (messages ?? []) as QueueMessage[]

  if (batch.length === 0) {
    console.info(`[process-reserve-queue] fila vazia`, JSON.stringify({ ts: new Date().toISOString() }))
    return new Response(JSON.stringify({ processed: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  console.info(`[process-reserve-queue] mensagens recebidas`, JSON.stringify({ count: batch.length }))

  let successCount = 0
  let errorCount   = 0

  // ── 2. Processar cada mensagem ───────────────────────────────────────────
  for (const msg of batch) {
    const payload = msg.message
    const msgId   = msg.msg_id

    console.info(`[process-reserve-queue] processando mensagem`, JSON.stringify({
      msg_id:     msgId,
      job_id:     payload.job_id,
      veiculo_id: payload.veiculo_id,
      user_id:    payload.user_id,
    }))

    try {
      // Chama a RPC atômica com os dados do payload
      const { data: rpcData, error: rpcError } = await supabase.rpc('reservar_veiculo_atomico', {
        p_veiculo_id:          payload.veiculo_id,
        p_start_at:            payload.start_at,
        p_end_at:              payload.end_at,
        p_cliente_id:          payload.user_id,
        p_filial_retirada_id:  payload.filial_retirada_id  ?? null,
        p_filial_devolucao_id: payload.filial_devolucao_id ?? null,
        p_observacoes:         payload.observacoes         ?? null,
        p_idempotency_key:     payload.idempotency_key     ?? null,
      })

      if (rpcError) {
        const rpcMsg = rpcError.message ?? ''

        // Erros de negócio: não reprocessar — registrar erro e deletar da fila
        if (
          rpcMsg.includes('VEICULO_INDISPONIVEL') ||
          rpcMsg.includes('VEICULO_BLOQUEADO')    ||
          rpcMsg.includes('IDEMPOTENCY_CONFLICT') ||
          rpcMsg.includes('FORBIDDEN')
        ) {
          console.warn(`[process-reserve-queue] erro de negócio`, JSON.stringify({
            msg_id:     msgId,
            job_id:     payload.job_id,
            veiculo_id: payload.veiculo_id,
            error:      rpcMsg,
          }))

          await supabase
            .from('reservas_status')
            .update({ status: 'error', error_message: rpcMsg, updated_at: new Date().toISOString() })
            .eq('job_id', payload.job_id)

          await supabase.rpc('reserva_queue_delete', { p_msg_id: msgId })
          errorCount++
          continue
        }

        // Erro inesperado: deixa na fila para reprocessamento via visibility timeout
        console.error(`[process-reserve-queue] erro inesperado na RPC`, JSON.stringify({
          msg_id:     msgId,
          job_id:     payload.job_id,
          veiculo_id: payload.veiculo_id,
          code:       rpcError.code,
          error:      rpcMsg,
        }))
        continue
      }

      // ── Sucesso ──────────────────────────────────────────────────────────
      const locacaoId = (rpcData as Record<string, unknown>).locacao_id as string

      await supabase
        .from('reservas_status')
        .update({
          status:     'success',
          locacao_id: locacaoId,
          updated_at: new Date().toISOString(),
        })
        .eq('job_id', payload.job_id)

      await supabase.rpc('reserva_queue_delete', { p_msg_id: msgId })

      console.info(`[process-reserve-queue] reserva processada com sucesso`, JSON.stringify({
        msg_id:     msgId,
        job_id:     payload.job_id,
        locacao_id: locacaoId,
        veiculo_id: payload.veiculo_id,
        user_id:    payload.user_id,
      }))
      successCount++

    } catch (err) {
      // Exceção inesperada: deixa na fila para reprocessamento
      const errMsg = err instanceof Error ? err.message : String(err)
      console.error(`[process-reserve-queue] exceção inesperada`, JSON.stringify({
        msg_id:  msgId,
        job_id:  payload.job_id,
        error:   errMsg,
      }))
    }
  }

  console.info(`[process-reserve-queue] lote concluído`, JSON.stringify({
    total:   batch.length,
    success: successCount,
    errors:  errorCount,
    pending: batch.length - successCount - errorCount,
    ts:      new Date().toISOString(),
  }))

  return new Response(
    JSON.stringify({ processed: batch.length, success: successCount, errors: errorCount }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
})
