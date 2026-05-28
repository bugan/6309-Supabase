import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { useAuth } from '../contexts/AuthContext'
import { fetchLocacoesByCliente } from '../services/locacoes'
import type { LocacaoComVeiculo } from '../services/locacoes'

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—'
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}

function formatCurrency(value: number | null): string {
  if (value == null) return '—'
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function statusLabel(status: string): { label: string; color: string } {
  switch (status) {
    case 'confirmada':  return { label: 'Confirmada',  color: 'text-feedback-success bg-feedback-success/10' }
    case 'em_andamento': return { label: 'Em andamento', color: 'text-primary bg-primary/10' }
    case 'concluida':   return { label: 'Concluída',   color: 'text-neutral-details bg-neutral-divisor' }
    case 'cancelada':   return { label: 'Cancelada',   color: 'text-feedback-error bg-feedback-error/10' }
    default:            return { label: status,        color: 'text-neutral-details bg-neutral-divisor' }
  }
}

// ── Reservation card ──────────────────────────────────────────────────────────

function ReservationCard({ locacao }: { locacao: LocacaoComVeiculo }) {
  const veiculo   = locacao.veiculos
  const marca     = veiculo?.marcas?.nome ?? ''
  const modelo    = veiculo?.modelo ?? 'Veículo'
  const ano       = veiculo?.ano ? ` ${veiculo.ano}` : ''
  const title     = `${marca} ${modelo}${ano}`.trim()

  const images    = [...(veiculo?.imagens_veiculo ?? [])].sort((a, b) => a.ordem - b.ordem)
  const imageUrl  = images[0]?.url ?? null

  const { label, color } = statusLabel(locacao.status)

  return (
    <article className="bg-white rounded-xs shadow-elevation-2 flex flex-col sm:flex-row overflow-hidden">
      {/* Image */}
      <div className="sm:w-[180px] h-[140px] sm:h-auto bg-neutral-divisor flex items-center justify-center shrink-0">
        {imageUrl ? (
          <img src={imageUrl} alt={title} className="w-full h-full object-cover" />
        ) : (
          <span className="material-icons text-[56px] text-neutral-details">directions_car</span>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 p-lg flex flex-col gap-sm justify-between">
        <div className="flex items-start justify-between gap-md flex-wrap">
          <div>
            <h3 className="font-exo font-bold text-heading-xs text-neutral-text">{title}</h3>
            {locacao.planos_protecao && (
              <p className="font-inter text-body-sm text-neutral-details">
                Proteção: {locacao.planos_protecao.nome}
              </p>
            )}
          </div>
          <span className={`font-inter text-body-sm font-semibold px-sm py-xxs rounded-full shrink-0 ${color}`}>
            {label}
          </span>
        </div>

        <div className="flex flex-wrap gap-lg font-inter text-body-sm text-neutral-text">
          <div className="flex items-center gap-xs">
            <span className="material-icons text-[16px] text-neutral-details">event</span>
            <span>Retirada: <strong>{formatDate(locacao.data_retirada)}</strong></span>
          </div>
          <div className="flex items-center gap-xs">
            <span className="material-icons text-[16px] text-neutral-details">event</span>
            <span>Devolução: <strong>{formatDate(locacao.data_devolucao)}</strong></span>
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-sm">
          <p className="font-exo font-bold text-heading-xs text-neutral-text">
            {formatCurrency(locacao.preco_total)}
          </p>
          <p className="font-inter text-body-xs text-neutral-details">
            Reserva em {formatDate(locacao.created_at?.split('T')[0])}
          </p>
        </div>
      </div>
    </article>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function MyReservationsPage() {
  const { user } = useAuth()
  const [reservas, setReservas]   = useState<LocacaoComVeiculo[]>([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    fetchLocacoesByCliente(user.id)
      .then(setReservas)
      .catch(() => setError('Não foi possível carregar suas reservas.'))
      .finally(() => setLoading(false))
  }, [user])

  return (
    <div className="min-h-screen flex flex-col bg-neutral-background">
      <Header />

      <div className="max-w-[1480px] mx-auto w-full px-md md:px-lg pt-md">
        <Breadcrumbs
          items={[
            { label: 'Início', href: '/' },
            { label: 'Meu perfil', href: '/perfil' },
            { label: 'Minhas reservas' },
          ]}
        />
      </div>

      <main className="flex-1 max-w-[800px] mx-auto w-full px-md md:px-lg py-lg flex flex-col gap-lg">

        <div className="flex items-center justify-between">
          <h1 className="font-exo font-bold text-heading-md text-neutral-text">Minhas reservas</h1>
          <Link
            to="/perfil"
            className="flex items-center gap-xs font-inter text-body-sm text-primary hover:underline"
          >
            <span className="material-icons text-[16px]">arrow_back</span>
            Voltar ao perfil
          </Link>
        </div>

        {loading && (
          <div className="flex justify-center py-xl">
            <span className="material-icons text-[48px] text-neutral-details animate-spin">sync</span>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center gap-md py-xl text-neutral-text">
            <span className="material-icons text-[56px] text-neutral-details">error_outline</span>
            <p className="font-inter text-body-lg">{error}</p>
          </div>
        )}

        {!loading && !error && reservas.length === 0 && (
          <div className="flex flex-col items-center gap-md py-xl text-neutral-text">
            <span className="material-icons text-[56px] text-neutral-details">receipt_long</span>
            <p className="font-inter text-body-lg">Você ainda não tem reservas.</p>
            <Link
              to="/carros"
              className="font-inter text-body-md text-primary hover:underline flex items-center gap-xs"
            >
              <span className="material-icons text-[16px]">directions_car</span>
              Ver veículos disponíveis
            </Link>
          </div>
        )}

        {!loading && reservas.length > 0 && (
          <div className="flex flex-col gap-md">
            {reservas.map((r) => (
              <ReservationCard key={r.id} locacao={r} />
            ))}
          </div>
        )}

      </main>

      <Footer />
    </div>
  )
}
