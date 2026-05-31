-- ── reservar_veiculo_atomico ───────────────────────────────────────────────
-- RPC chamada pela Edge Function reserve-car.
-- Executa toda a lógica de reserva em uma única transação, garantindo:
--   1. Idempotência via Idempotency-Key
--   2. Lock pessimista no veículo (FOR UPDATE) para serializar concorrência
--   3. Checagem de sobreposição de datas
--   4. Inserção atômica em locacoes + bloqueios_veiculo
--
-- SECURITY DEFINER: roda como owner para contornar RLS nas tabelas auxiliares.
-- A verificação de identidade é feita via auth.uid() = p_cliente_id.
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
  -- 0. Verificação de identidade: o chamador só pode reservar para si mesmo
  IF auth.uid() IS DISTINCT FROM p_cliente_id THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = 'P0003';
  END IF;

  -- 1. Idempotência: se a chave já existe, retornar a resposta armazenada
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_cached
    FROM public.requisicoes_idempotencia
    WHERE chave = p_idempotency_key AND usuario_id = p_cliente_id;

    IF FOUND THEN
      -- Detectar payload diferente com mesma chave (requisição inválida)
      v_payload_hash := md5(p_veiculo_id::text || p_start_at::text || p_end_at::text || p_cliente_id::text);
      IF v_cached.payload_hash <> v_payload_hash THEN
        RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE = 'P0004';
      END IF;
      RETURN v_cached.resposta;
    END IF;
  END IF;

  -- 2. Lock pessimista na linha do veículo para serializar reservas concorrentes.
  --    NOWAIT = falha imediata se outro processo já travou o mesmo veículo.
  PERFORM id
  FROM public.veiculos
  WHERE id = p_veiculo_id AND disponivel = true
  FOR UPDATE NOWAIT;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'VEICULO_INDISPONIVEL' USING ERRCODE = 'P0001';
  END IF;

  -- 3. Checagem de sobreposição em locacoes.
  --    Condição clássica de intervalo: existente.inicio < novo.fim AND existente.fim > novo.inicio
  --    Os campos date+time são combinados e comparados com os parâmetros timestamptz (UTC).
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

  -- 5. Inserir a locação — status inicial 'pendente' até confirmação de pagamento
  INSERT INTO public.locacoes (
    veiculo_id,
    cliente_id,
    data_retirada,
    hora_retirada,
    data_devolucao,
    hora_devolucao,
    filial_retirada_id,
    filial_devolucao_id,
    status
  ) VALUES (
    p_veiculo_id,
    p_cliente_id,
    p_start_at::date,
    p_start_at::time,
    p_end_at::date,
    p_end_at::time,
    p_filial_retirada_id,
    p_filial_devolucao_id,
    'pendente'
  )
  RETURNING id INTO v_locacao_id;

  -- 6. Registrar o bloqueio do veículo para o período reservado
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

  -- 8. Persistir chave de idempotência para retorno futuro idêntico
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
    -- Outro processo está processando o mesmo veículo agora; tentar novamente
    RAISE EXCEPTION 'VEICULO_BLOQUEADO' USING ERRCODE = 'P0002';
END;
$$;

-- Permitir que usuários autenticados chamem a função
GRANT EXECUTE ON FUNCTION public.reservar_veiculo_atomico TO authenticated;
