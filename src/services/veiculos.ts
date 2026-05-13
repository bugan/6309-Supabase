import { supabase } from '../lib/supabase'
import type { Veiculo } from '../types/veiculo'

export interface FiltrosVeiculo {
  dataRetirada?: string  // YYYY-MM-DD
  dataDevolucao?: string // YYYY-MM-DD
}

export async function fetchVeiculos(filtros?: FiltrosVeiculo): Promise<Veiculo[]> {
  const { data, error } = await supabase
    .from('veiculos')
    .select('*, marcas(nome, logo_url), grupos(nome)')
    .eq('disponivel', true)
    .order('preco_por_dia', { ascending: true })

  if (error) throw new Error(error.message)

  const veiculos = (data ?? []) as Veiculo[]

  if (!filtros?.dataRetirada || !filtros?.dataDevolucao) return veiculos

  // Busca IDs de veículos com locações que se sobrepõem ao período solicitado
  const { data: ocupados } = await supabase
    .from('locacoes')
    .select('veiculo_id')
    .not('status', 'in', '("cancelada","concluida")')
    .lt('data_retirada', filtros.dataDevolucao)
    .gt('data_devolucao', filtros.dataRetirada)

  const idsOcupados = new Set((ocupados ?? []).map((l) => l.veiculo_id as string))

  return veiculos.filter((v) => !idsOcupados.has(v.id))
}
