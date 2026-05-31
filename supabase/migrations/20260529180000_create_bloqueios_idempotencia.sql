-- ── bloqueios_veiculo ──────────────────────────────────────────────────────
-- Registra períodos em que um veículo está indisponível (reserva ou bloqueio manual).
-- Usada na checagem de sobreposição além da tabela locacoes.
CREATE TABLE IF NOT EXISTS public.bloqueios_veiculo (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL    DEFAULT now(),
  veiculo_id  uuid        NOT NULL    REFERENCES public.veiculos(id) ON DELETE CASCADE,
  locacao_id  uuid                    REFERENCES public.locacoes(id) ON DELETE CASCADE,
  inicio      timestamptz NOT NULL,
  fim         timestamptz NOT NULL,
  motivo      varchar(100),
  CONSTRAINT bloqueios_veiculo_intervalo_check CHECK (fim > inicio)
);

-- Índice para a query de sobreposição de datas
CREATE INDEX IF NOT EXISTS idx_bloqueios_veiculo_periodo
  ON public.bloqueios_veiculo (veiculo_id, inicio, fim);

ALTER TABLE public.bloqueios_veiculo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "autenticados_leem_bloqueios"
  ON public.bloqueios_veiculo FOR SELECT
  TO authenticated USING (true);

-- Somente a função SECURITY DEFINER (rodando como owner) escreve nessa tabela
CREATE POLICY "service_role_gerencia_bloqueios"
  ON public.bloqueios_veiculo FOR ALL
  TO service_role USING (true) WITH CHECK (true);


-- ── requisicoes_idempotencia ───────────────────────────────────────────────
-- Garante que requisições com a mesma Idempotency-Key retornem o mesmo resultado.
CREATE TABLE IF NOT EXISTS public.requisicoes_idempotencia (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   timestamptz NOT NULL    DEFAULT now(),
  chave        varchar(255) NOT NULL,
  usuario_id   uuid        NOT NULL    REFERENCES auth.users(id) ON DELETE CASCADE,
  veiculo_id   uuid        NOT NULL    REFERENCES public.veiculos(id),
  payload_hash text        NOT NULL,
  locacao_id   uuid                    REFERENCES public.locacoes(id),
  resposta     jsonb       NOT NULL,
  CONSTRAINT requisicoes_idempotencia_uq UNIQUE (chave, usuario_id)
);

ALTER TABLE public.requisicoes_idempotencia ENABLE ROW LEVEL SECURITY;

-- Usuário só visualiza suas próprias chaves de idempotência
CREATE POLICY "usuario_le_proprias_requisicoes"
  ON public.requisicoes_idempotencia FOR SELECT
  TO authenticated USING (usuario_id = auth.uid());

CREATE POLICY "service_role_gerencia_idempotencia"
  ON public.requisicoes_idempotencia FOR ALL
  TO service_role USING (true) WITH CHECK (true);


-- ── Índice de performance para a query de sobreposição em locacoes ─────────
CREATE INDEX IF NOT EXISTS idx_locacoes_veiculo_periodo
  ON public.locacoes (veiculo_id, status, data_retirada, data_devolucao);
