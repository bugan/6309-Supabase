export interface Veiculo {
  id: string
  created_at: string
  marca: string
  modelo: string
  ano: number | null
  categoria: string
  transmissao: string
  preco_por_dia: number
  imagem_url: string | null
  placa: string | null
  cor: string | null
  grupo: string | null
  capacidade_passageiros: number | null
  capacidade_malas: number | null
  ar_condicionado: boolean
  trava_eletrica: boolean
  freio_abs: boolean
  direcao_hidraulica: boolean
  eletrico: boolean
  disponivel: boolean
}
