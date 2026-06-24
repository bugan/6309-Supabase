import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { fetchLocacoesByCliente } from '../services/locacoes'
import { fetchPendingJobs } from '../services/reservations'
import type { LocacaoComVeiculo } from '../services/locacoes'

// ── Constantes ────────────────────────────────────────────────────────────────

const POLL_INTERVAL_MS = 3_000
const POLL_TIMEOUT_MS  = 2 * 60 * 1000  // 2 minutos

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
    case 'pendente':     return { label: 'Aguardando confirmação', color: 'text-primary bg-primary/10' }
    case 'confirmada':   return { label: 'Confirmada',             color: 'text-feedback-success bg-feedback-success/10' }
    case 'em_andamento': return { label: 'Em andamento',           color: 'text-primary bg-primary/10' }
    case 'concluida':    return { label: 'Concluída',              color: 'text-neutral-details bg-neutral-divisor' }
    case 'cancelada':    return { label: 'Cancelada',              color: 'text-feedback-error bg-feedback-error/10' }
    default:             return { label: status,                   color: 'text-neutral-details bg-neutral-divisor' }
  }
}

// ── PendingJobCard ────────────────────────────────────────────────────────────

function PendingJobCard({
  errorMessage,
  onDismiss,
}: {
  errorMessage: string | null
  onDismiss:    () => void
}) {
  if (errorMessage !== null) {
    const friendlyMsg =
      errorMessage === 'VEICULO_INDISPONIVEL' || errorMessage === 'VEICULO_BLOQUEADO'
        ? 'O veículo não estava disponível no período selecionado.'
        : errorMessage === 'Tempo de espera esgotado.'
        ? 'Tempo de espera esgotado. A reserva pode ter sido confirmada — recarregue a página.'
        : (errorMessage || 'Ocorreu um erro ao confirmar sua reserva.')

    return (
      <article className="bg-white rounded-xs shadow-elevation-2 p-lg flex items-start gap-md border-l-4 border-feedback-error">
        <span className="material-icons text-feedback-error text-[24px] shrink-0">error_outline</span>
        <div className="flex-1">
          <p className="font-inter font-semibold text-body-md text-neutral-text">
            Falha ao processar reserva
          </p>
          <p className="font-inter text-body-sm text-neutral-details mt-xxs">{friendlyMsg}</p>
        </div>
        <button
          onClick={onDismiss}
          aria-label="Fechar"
          className="text-neutral-details hover:text-neutral-text shrink-0"
        >
          <span className="material-icons text-[20px]">close</span>
        </button>
      </article>
    )
  }

  return (
    <article className="bg-white rounded-xs shadow-elevation-2 p-lg flex items-center gap-md border-l-4 border-primary">
      <span className="material-icons text-primary text-[24px] animate-spin shrink-0">sync</span>
      <div className="flex-1">
        <p className="font-inter font-semibold text-body-md text-neutral-text">
          Reserva em processamento
        </p>
        <p className="font-inter text-body-sm text-neutral-details mt-xxs">
          Confirmando disponibilidade do veículo...
        </p>
      </div>
    </article>
  )
}

// ── ReservationCard ───────────────────────────────────────────────────────────

function ReservationCard({ locacao }: { locacao: LocacaoComVeiculo }) {
  const veiculo  = locacao.veiculos
  const marca    = veiculo?.marcas?.nome ?? ''
  const modelo   = veiculo?.modelo ?? 'Veículo'
  const ano      = veiculo?.ano ? ` ${veiculo.ano}` : ''
  const title    = `${marca} ${modelo}${ano}`.trim()

  const images   = [...(veiculo?.imagens_veiculo ?? [])].sort((a, b) => a.ordem - b.ordem)
  const imageUrl = images[0]?.url ?? null

  const { label, color } = statusLabel(locacao.status)

  return (
    <article className="bg-white rounded-xs shadow-elevation-2 flex flex-col sm:flex-row overflow-hidden">
      <div className="sm:w-[180px] h-[140px] sm:h-auto bg-neutral-divisor flex items-center justify-center shrink-0">
        {imageUrl ? (
          <img src={imageUrl} alt={title} className="w-full h-full object-cover" />
        ) : (
          <span className="material-icons text-[56px] text-neutral-details">directions_car</span>
        )}
      </div>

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
  const { user }    = useAuth()
  const location    = useLocation()

  const [reservas, setReservas]     = useState<LocacaoComVeiculo[]>([])
  const [loading, setLoading]       = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  // job_ids ainda em processamento (polling ativo)
  const [pollingIds, setPollingIds] = useState<string[]>([])
  // job_ids que falharam: id → mensagem de erro (null = genérico)
  const [failedJobs, setFailedJobs] = useState<Record<string, string | null>>({})

  // ── Inicializar lista de jobs pendentes ──────────────────────────────────
  useEffect(() => {
    if (!user) return

    const stateJobId =
      (location.state as { pendingJobId?: string } | null)?.pendingJobId ?? null

    fetchPendingJobs()
      .then(jobs => {
        const ids = jobs.map(j => j.job_id)
        // Incluir o job recém-criado (location.state) se ainda não constar no DB
        if (stateJobId && !ids.includes(stateJobId)) {
          ids.unshift(stateJobId)
        }
        setPollingIds(ids)
      })
      .catch(() => {
        // Falha ao consultar DB — pelo menos mostrar o job do state (se existir)
        if (stateJobId) setPollingIds([stateJobId])
      })
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Carregar locações confirmadas / em andamento ─────────────────────────
  useEffect(() => {
    if (!user) return
    fetchLocacoesByCliente(user.id)
      .then(setReservas)
      .catch(() => setFetchError('Não foi possível carregar suas reservas.'))
      .finally(() => setLoading(false))
  }, [user])

  // ── Polling de todos os jobs pendentes ───────────────────────────────────
  // Roda sempre que a lista de job_ids em polling mudar.
  // Cada resolved/failed remove o job da lista, re-disparando o effect.
  const pollingKey = pollingIds.join(',')

  useEffect(() => {
    if (pollingIds.length === 0 || !user) return

    let active    = true
    const started = Date.now()

    async function checkAll() {
      if (!active) return

      // Timeout global: abortar todos os jobs ainda pendentes
      if (Date.now() - started > POLL_TIMEOUT_MS) {
        if (!active) return
        const timedOut: Record<string, string> = {}
        pollingIds.forEach(id => { timedOut[id] = 'Tempo de espera esgotado.' })
        setFailedJobs(prev => ({ ...prev, ...timedOut }))
        setPollingIds([])
        return
      }

      // Consulta direta ao banco — evita o overhead da edge function e
      // elimina o problema de timing com o flag `active` em chamadas fetch.
      const { data, error: dbError } = await supabase
        .from('reservas_status')
        .select('job_id, status, error_message')
        .in('job_id', pollingIds)

      if (!active) return
      if (dbError || !data) return  // erro de rede — tentar no próximo tick

      const resolved = data.filter(r => r.status === 'success').map(r => r.job_id as string)
      const failed: Record<string, string | null> = {}
      data.filter(r => r.status === 'error').forEach(r => {
        failed[r.job_id as string] = r.error_message as string | null
      })

      if (resolved.length > 0) {
        setPollingIds(prev => prev.filter(id => !resolved.includes(id)))
        fetchLocacoesByCliente(user!.id).then(setReservas).catch(() => {})
      }

      if (Object.keys(failed).length > 0) {
        setPollingIds(prev => prev.filter(id => !(id in failed)))
        setFailedJobs(prev => ({ ...prev, ...failed }))
      }
    }

    checkAll()
    const interval = setInterval(checkAll, POLL_INTERVAL_MS)

    return () => {
      active = false
      clearInterval(interval)
    }
  }, [pollingKey, user]) // eslint-disable-line react-hooks/exhaustive-deps

  const hasPendingCards = pollingIds.length > 0 || Object.keys(failedJobs).length > 0
  const isEmpty         = !loading && !fetchError && reservas.length === 0 && !hasPendingCards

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

        {/* Cards de jobs em processamento (polling) */}
        {pollingIds.map(jobId => (
          <PendingJobCard
            key={jobId}
            errorMessage={null}
            onDismiss={() => setPollingIds(prev => prev.filter(id => id !== jobId))}
          />
        ))}

        {/* Cards de jobs que falharam */}
        {Object.entries(failedJobs).map(([jobId, errMsg]) => (
          <PendingJobCard
            key={jobId}
            errorMessage={errMsg}
            onDismiss={() => setFailedJobs(prev => {
              const next = { ...prev }
              delete next[jobId]
              return next
            })}
          />
        ))}

        {loading && (
          <div className="flex justify-center py-xl">
            <span className="material-icons text-[48px] text-neutral-details animate-spin">sync</span>
          </div>
        )}

        {fetchError && (
          <div className="flex flex-col items-center gap-md py-xl text-neutral-text">
            <span className="material-icons text-[56px] text-neutral-details">error_outline</span>
            <p className="font-inter text-body-lg">{fetchError}</p>
          </div>
        )}

        {isEmpty && (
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
            {reservas.map(r => (
              <ReservationCard key={r.id} locacao={r} />
            ))}
          </div>
        )}

      </main>

      <Footer />
    </div>
  )
}
