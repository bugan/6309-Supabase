import { supabase } from '../lib/supabase'

export interface Cliente {
  id: string
  nome: string | null
  cpf: string | null
  telefone: string | null
  cnh_numero: string | null
  cnh_validade: string | null
}

export async function fetchCliente(userId: string): Promise<Cliente | null> {
  const { data, error } = await supabase
    .from('clientes')
    .select('id, nome, cpf, telefone, cnh_numero, cnh_validade')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data
}

export async function upsertCliente(cliente: Partial<Cliente> & { id: string }): Promise<void> {
  const { error } = await supabase
    .from('clientes')
    .upsert(cliente, { onConflict: 'id' })

  if (error) throw new Error(error.message)
}
