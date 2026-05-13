import { supabase } from '../lib/supabase'
import type { Veiculo } from '../types/veiculo'

export interface FiltrosVeiculo {
  dataRetirada?: string  // YYYY-MM-DD
  dataDevolucao?: string // YYYY-MM-DD
  localidade?: string    // cidade ou nome da filial (busca parcial, case-insensitive)
}

export async function fetchVeiculos(filtros?: FiltrosVeiculo): Promise<Veiculo[]> {
  const { data, error } = await supabase.rpc('veiculos_disponiveis', {
    p_data_retirada:  filtros?.dataRetirada  ?? null,
    p_data_devolucao: filtros?.dataDevolucao ?? null,
    p_localidade:     filtros?.localidade    ?? null,
  })

  if (error) throw new Error(error.message)

  return (data ?? []) as Veiculo[]
}

export async function fetchVeiculoById(id: string): Promise<Veiculo> {
  const { data, error } = await supabase
    .from('veiculos')
    .select('*, marcas(nome, logo_url), grupos(nome), imagens_veiculo(url, ordem)')
    .eq('id', id)
    .single()

  if (error) throw new Error(error.message)
  return data as Veiculo
}
