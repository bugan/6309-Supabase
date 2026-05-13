export type ProtectionTier = 'basic' | 'standard' | 'advanced'

export interface CoberturaPlan {
  descricao: string
  ordem: number
}

export interface PlanoProtecao {
  id: string
  nome: string
  preco_por_dia: number
  coberturas_plano: CoberturaPlan[]
}

export const TIER_BY_NAME: Record<string, ProtectionTier> = {
  Básica: 'basic',
  Padrão: 'standard',
  Avançada: 'advanced',
}
