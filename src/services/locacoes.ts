import { supabase } from '../lib/supabase'

export interface CriarLocacaoParams {
  veiculoId: string
  dataRetirada: string
  horaRetirada: string
  dataDevolucao: string
  horaDevolucao: string
  precoTotal: number
  planoProtecaoId?: string | null
  clienteId?: string | null
}

export async function criarLocacao(params: CriarLocacaoParams): Promise<void> {
  const { error } = await supabase.from('locacoes').insert({
    veiculo_id: params.veiculoId,
    data_retirada: params.dataRetirada,
    hora_retirada: params.horaRetirada,
    data_devolucao: params.dataDevolucao,
    hora_devolucao: params.horaDevolucao,
    preco_total: params.precoTotal,
    plano_protecao_id: params.planoProtecaoId ?? null,
    cliente_id: params.clienteId ?? null,
    status: 'confirmada',
  })

  if (error) throw new Error(error.message)
}
