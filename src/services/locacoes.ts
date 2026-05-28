import { supabase } from '../lib/supabase'

// ── Fetch reservations ────────────────────────────────────────────────────────

export interface LocacaoComVeiculo {
  id: string
  created_at: string
  data_retirada: string
  hora_retirada: string
  data_devolucao: string
  hora_devolucao: string
  status: string
  preco_total: number | null
  veiculos: {
    modelo: string
    ano: number | null
    marcas: { nome: string }
    imagens_veiculo: { url: string; ordem: number }[]
  } | null
  planos_protecao: { nome: string } | null
}

export async function fetchLocacoesByCliente(clienteId: string): Promise<LocacaoComVeiculo[]> {
  const { data, error } = await supabase
    .from('locacoes')
    .select(`
      id,
      created_at,
      data_retirada,
      hora_retirada,
      data_devolucao,
      hora_devolucao,
      status,
      preco_total,
      veiculos (
        modelo,
        ano,
        marcas ( nome ),
        imagens_veiculo ( url, ordem )
      ),
      planos_protecao ( nome )
    `)
    .eq('cliente_id', clienteId)
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return (data ?? []) as LocacaoComVeiculo[]
}

// ── Create reservation ────────────────────────────────────────────────────────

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
