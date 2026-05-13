export interface Marca {
  nome: string
  logo_url: string | null
}

export interface Grupo {
  nome: string
}

export interface ImagemVeiculo {
  url: string
  ordem: number
}

export interface Veiculo {
  id: string
  created_at: string
  modelo: string
  ano: number | null
  categoria: string
  transmissao: string
  preco_por_dia: number
  placa: string | null
  cor: string | null
  capacidade_passageiros: number | null
  capacidade_malas: number | null
  ar_condicionado: boolean
  trava_eletrica: boolean
  freio_abs: boolean
  direcao_hidraulica: boolean
  eletrico: boolean
  disponivel: boolean
  marca_id: string
  grupo_id: string | null
  marcas: Marca
  grupos: Grupo | null
  imagens_veiculo: ImagemVeiculo[]
}
