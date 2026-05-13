import { supabase } from '../lib/supabase'
import type { PlanoProtecao } from '../types/protecao'

export async function fetchPlanosProtecao(): Promise<PlanoProtecao[]> {
  const { data, error } = await supabase
    .from('planos_protecao')
    .select('id, nome, preco_por_dia, coberturas_plano(descricao, ordem)')
    .order('preco_por_dia', { ascending: true })

  if (error) throw new Error(error.message)
  return (data ?? []) as PlanoProtecao[]
}
