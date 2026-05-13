import { useEffect, useState } from 'react'
import { fetchVeiculos, type FiltrosVeiculo } from '../services/veiculos'
import type { Veiculo } from '../types/veiculo'

export function useVeiculos(filtros?: FiltrosVeiculo) {
  const [veiculos, setVeiculos] = useState<Veiculo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const dataRetirada = filtros?.dataRetirada
  const dataDevolucao = filtros?.dataDevolucao
  const localidade = filtros?.localidade

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    fetchVeiculos({ dataRetirada, dataDevolucao, localidade })
      .then((data) => { if (!cancelled) setVeiculos(data) })
      .catch((err: Error) => { if (!cancelled) setError(err.message) })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => { cancelled = true }
  }, [dataRetirada, dataDevolucao, localidade])

  return { veiculos, loading, error }
}
