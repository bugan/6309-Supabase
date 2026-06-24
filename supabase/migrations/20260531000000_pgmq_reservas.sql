-- ── 1. Extensão pgmq ──────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pgmq;

-- ── 2. Fila de reservas ───────────────────────────────────────────────────────
SELECT pgmq.create('reservas');

-- ── 3. Tabela reservas_status ─────────────────────────────────────────────────
-- Rastreia o estado de cada reserva enfileirada; consultada pelo cliente
-- via GET /functions/v1/reserve-status?job_id=<uuid>
CREATE TABLE IF NOT EXISTS public.reservas_status (
  job_id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id      UUID        NOT NULL,
  user_id         UUID        NOT NULL,
  status          TEXT        NOT NULL    DEFAULT 'pending',
  locacao_id      UUID,
  error_message   TEXT,
  idempotency_key TEXT,
  created_at      TIMESTAMPTZ             DEFAULT now(),
  updated_at      TIMESTAMPTZ             DEFAULT now(),
  CONSTRAINT reservas_status_status_check CHECK (status IN ('pending', 'success', 'error'))
);

-- Índice único de idempotência: mesma chave + mesmo usuário → mesmo job
CREATE UNIQUE INDEX IF NOT EXISTS reservas_status_idempotency_uq
  ON public.reservas_status (idempotency_key, user_id)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.reservas_status ENABLE ROW LEVEL SECURITY;

-- Usuário autenticado só lê seus próprios jobs
CREATE POLICY "usuario_le_proprios_jobs"
  ON public.reservas_status FOR SELECT
  TO authenticated USING (user_id = auth.uid());

-- service_role tem acesso total (worker de processamento)
CREATE POLICY "service_role_gerencia_reservas_status"
  ON public.reservas_status FOR ALL
  TO service_role USING (true) WITH CHECK (true);


-- ── 4. Função: reserva_enqueue ────────────────────────────────────────────────
-- Chamada pela edge function reserve-car (contexto de usuário autenticado).
-- Executa atomicamente: insere reservas_status + enfileira a mensagem no pgmq.
-- SECURITY DEFINER: acessa pgmq e reservas_status sem exigir grants extras.
CREATE OR REPLACE FUNCTION public.reserva_enqueue(
  p_veiculo_id          uuid,
  p_start_at            timestamptz,
  p_end_at              timestamptz,
  p_filial_retirada_id  uuid  DEFAULT NULL,
  p_filial_devolucao_id uuid  DEFAULT NULL,
  p_observacoes         text  DEFAULT NULL,
  p_idempotency_key     text  DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pgmq
AS $$
DECLARE
  v_job_id  uuid;
  v_status  text;
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = 'P0005';
  END IF;

  -- Idempotência: retorna job existente se a mesma chave já foi usada
  IF p_idempotency_key IS NOT NULL THEN
    SELECT job_id, status
      INTO v_job_id, v_status
      FROM public.reservas_status
     WHERE idempotency_key = p_idempotency_key
       AND user_id = v_user_id;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'job_id',     v_job_id,
        'status',     v_status,
        'idempotent', true
      );
    END IF;
  END IF;

  -- Gera job_id e insere registro de status pendente
  v_job_id := gen_random_uuid();

  INSERT INTO public.reservas_status (job_id, veiculo_id, user_id, status, idempotency_key)
  VALUES (v_job_id, p_veiculo_id, v_user_id, 'pending', p_idempotency_key);

  -- Enfileira mensagem atomicamente (rollback se pgmq.send falhar)
  PERFORM pgmq.send(
    'reservas'::text,
    jsonb_build_object(
      'job_id',              v_job_id,
      'veiculo_id',          p_veiculo_id,
      'user_id',             v_user_id,
      'start_at',            p_start_at,
      'end_at',              p_end_at,
      'filial_retirada_id',  p_filial_retirada_id,
      'filial_devolucao_id', p_filial_devolucao_id,
      'observacoes',         p_observacoes,
      'idempotency_key',     p_idempotency_key
    )
  );

  RETURN jsonb_build_object(
    'job_id',     v_job_id,
    'status',     'pending',
    'idempotent', false
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.reserva_enqueue TO authenticated;


-- ── 5. Função: reserva_queue_read ─────────────────────────────────────────────
-- Lê até `batch_size` mensagens da fila com visibility timeout de 30 s.
-- Chamada pelo worker process-reserve-queue via service_role.
CREATE OR REPLACE FUNCTION public.reserva_queue_read(batch_size int DEFAULT 10)
RETURNS TABLE(
  msg_id       bigint,
  read_ct      int,
  enqueued_at  timestamptz,
  vt           timestamptz,
  message      jsonb
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pgmq
AS $$
  SELECT * FROM pgmq.read('reservas'::text, 30, batch_size);
$$;

GRANT EXECUTE ON FUNCTION public.reserva_queue_read TO service_role;


-- ── 6. Função: reserva_queue_delete ──────────────────────────────────────────
-- Remove uma mensagem da fila após processamento bem-sucedido ou erro de negócio.
-- Chamada pelo worker process-reserve-queue via service_role.
CREATE OR REPLACE FUNCTION public.reserva_queue_delete(p_msg_id bigint)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pgmq
AS $$
  SELECT pgmq.delete('reservas'::text, p_msg_id);
$$;

GRANT EXECUTE ON FUNCTION public.reserva_queue_delete TO service_role;


-- ── 7. Atualizar reservar_veiculo_atomico ─────────────────────────────────────
-- Worker chama esta função com service_role (auth.uid() = NULL).
-- A checagem de identidade só se aplica quando há contexto de autenticação JWT.
CREATE OR REPLACE FUNCTION public.reservar_veiculo_atomico(
  p_veiculo_id           uuid,
  p_start_at             timestamptz,
  p_end_at               timestamptz,
  p_cliente_id           uuid,
  p_filial_retirada_id   uuid    DEFAULT NULL,
  p_filial_devolucao_id  uuid    DEFAULT NULL,
  p_observacoes          text    DEFAULT NULL,
  p_idempotency_key      text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_locacao_id     uuid;
  v_payload_hash   text;
  v_cached         requisicoes_idempotencia%ROWTYPE;
  v_conflict_count int;
  v_result         jsonb;
BEGIN
  -- 0. Verificação de identidade: pula quando chamado como service_role
  --    (auth.uid() IS NULL = contexto de service_role — confiável)
  IF auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM p_cliente_id THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = 'P0003';
  END IF;

  -- 1. Idempotência: se a chave já existe, retornar a resposta armazenada
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_cached
      FROM public.requisicoes_idempotencia
     WHERE chave = p_idempotency_key AND usuario_id = p_cliente_id;

    IF FOUND THEN
      v_payload_hash := md5(p_veiculo_id::text || p_start_at::text || p_end_at::text || p_cliente_id::text);
      IF v_cached.payload_hash <> v_payload_hash THEN
        RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE = 'P0004';
      END IF;
      RETURN v_cached.resposta;
    END IF;
  END IF;

  -- 2. Lock pessimista no veículo para serializar reservas concorrentes
  PERFORM id
    FROM public.veiculos
   WHERE id = p_veiculo_id AND disponivel = true
   FOR UPDATE NOWAIT;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'VEICULO_INDISPONIVEL' USING ERRCODE = 'P0001';
  END IF;

  -- 3. Checagem de sobreposição em locacoes
  SELECT COUNT(*) INTO v_conflict_count
    FROM public.locacoes
   WHERE veiculo_id = p_veiculo_id
     AND status IN ('pendente', 'confirmada', 'em_andamento', 'bloqueado')
     AND (data_retirada  + hora_retirada)::timestamp  < p_end_at::timestamp
     AND (data_devolucao + hora_devolucao)::timestamp > p_start_at::timestamp;

  IF v_conflict_count > 0 THEN
    RAISE EXCEPTION 'VEICULO_INDISPONIVEL' USING ERRCODE = 'P0001';
  END IF;

  -- 4. Checagem de sobreposição em bloqueios_veiculo (bloqueios manuais)
  SELECT COUNT(*) INTO v_conflict_count
    FROM public.bloqueios_veiculo
   WHERE veiculo_id = p_veiculo_id
     AND inicio < p_end_at
     AND fim    > p_start_at;

  IF v_conflict_count > 0 THEN
    RAISE EXCEPTION 'VEICULO_INDISPONIVEL' USING ERRCODE = 'P0001';
  END IF;

  -- 5. Inserir a locação
  INSERT INTO public.locacoes (
    veiculo_id, cliente_id,
    data_retirada, hora_retirada, data_devolucao, hora_devolucao,
    filial_retirada_id, filial_devolucao_id, status
  ) VALUES (
    p_veiculo_id, p_cliente_id,
    p_start_at::date, p_start_at::time, p_end_at::date, p_end_at::time,
    p_filial_retirada_id, p_filial_devolucao_id, 'pendente'
  )
  RETURNING id INTO v_locacao_id;

  -- 6. Registrar bloqueio do veículo
  INSERT INTO public.bloqueios_veiculo (veiculo_id, locacao_id, inicio, fim, motivo)
  VALUES (p_veiculo_id, v_locacao_id, p_start_at, p_end_at, 'reserva');

  -- 7. Montar resposta
  v_result := jsonb_build_object(
    'locacao_id', v_locacao_id,
    'veiculo_id', p_veiculo_id,
    'status',     'pendente',
    'start_at',   p_start_at,
    'end_at',     p_end_at
  );

  -- 8. Persistir chave de idempotência
  IF p_idempotency_key IS NOT NULL THEN
    v_payload_hash := md5(p_veiculo_id::text || p_start_at::text || p_end_at::text || p_cliente_id::text);

    INSERT INTO public.requisicoes_idempotencia (
      chave, usuario_id, veiculo_id, payload_hash, locacao_id, resposta
    ) VALUES (
      p_idempotency_key, p_cliente_id, p_veiculo_id, v_payload_hash, v_locacao_id, v_result
    )
    ON CONFLICT (chave, usuario_id) DO NOTHING;
  END IF;

  RETURN v_result;

EXCEPTION
  WHEN lock_not_available THEN
    RAISE EXCEPTION 'VEICULO_BLOQUEADO' USING ERRCODE = 'P0002';
END;
$$;

GRANT EXECUTE ON FUNCTION public.reservar_veiculo_atomico TO authenticated;


-- ── 8. Agendar process-reserve-queue via pg_cron ─────────────────────────────
-- Execute este bloco manualmente no SQL Editor do Supabase após obter a
-- service_role key em: Dashboard > Settings > API > Project API keys
--
--   SELECT cron.schedule(
--     'process-reserve-queue',
--     '* * * * *',
--     $$SELECT net.http_post(
--         url     := 'https://snsjlyihywjskdrexaix.supabase.co/functions/v1/process-reserve-queue',
--         headers := '{"Content-Type":"application/json","Authorization":"Bearer <SERVICE_ROLE_KEY>"}'::jsonb,
--         body    := '{}'::jsonb
--     )$$
--   );
--
-- Para verificar o job:    SELECT * FROM cron.job;
-- Para remover o job:      SELECT cron.unschedule('process-reserve-queue');
