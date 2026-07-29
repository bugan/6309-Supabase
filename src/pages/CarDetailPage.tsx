import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { ProtectionCard } from '../components/ProtectionCard'
import { ReservationForm } from '../components/ReservationForm'
import { Button } from '../components/ui/Button'
import { IconArrowButton } from '../components/ui/Button'
import { fetchVeiculoById } from '../services/veiculos'
import { fetchPlanosProtecao } from '../services/protecao'
import { useReserveCar } from '../hooks/useReserveCar'
import { useAuth } from '../contexts/AuthContext'
import type { Veiculo } from '../types/veiculo'
import type { PlanoProtecao } from '../types/protecao'
import type { ReservationFormValues, ReserveCarError } from '../types/reservas'
import { TIER_BY_NAME } from '../types/protecao'

// ─── Constants ────────────────────────────────────────────────────────────────

const FORM_ID = 'reservation-dates-form'

// ─── Types ────────────────────────────────────────────────────────────────────

interface SearchState {
  location?: string
  pickupDate?: string
  pickupTime?: string
  returnDate?: string
  returnTime?: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Calcula o número de diárias a partir dos valores do formulário */
function calcDays(v: ReservationFormValues): number {
  if (!v.pickupDate || !v.pickupTime || !v.returnDate || !v.returnTime) return 1
  const start = new Date(`${v.pickupDate}T${v.pickupTime}:00`).getTime()
  const end   = new Date(`${v.returnDate}T${v.returnTime}:00`).getTime()
  const diff  = end - start
  if (diff <= 0) return 1
  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)))
}

/** Converte data + horário em ISO 8601 UTC */
function toISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString()
}

function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function buildFeatures(v: Veiculo) {
  const transLabel =
    v.transmissao === 'manual' ? 'Câmbio manual' :
    v.transmissao === 'cvt'    ? 'Câmbio CVT'    :
                                 'Câmbio automático'
  return [
    v.ar_condicionado        ? { icon: 'ac_unit',                  label: 'Ar cond.'  } : null,
    v.trava_eletrica         ? { icon: 'lock',                     label: 'Travas'    } : null,
    v.freio_abs              ? { icon: 'settings',                 label: 'Freio ABS' } : null,
                               { icon: 'settings_input_component', label: transLabel  },
    v.capacidade_passageiros ? { icon: 'groups',  label: `${v.capacidade_passageiros} pessoas` } : null,
    v.capacidade_malas       ? { icon: 'luggage', label: `${v.capacidade_malas} malas`         } : null,
  ].filter(Boolean) as { icon: string; label: string }[]
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Divider() {
  return <hr className="border-t border-neutral-details w-full" />
}

interface SummaryRowProps { label: string; value: string }
function SummaryRow({ label, value }: SummaryRowProps) {
  return (
    <div className="flex items-center justify-between w-full font-inter text-body-md text-neutral-text">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

interface SummarySectionProps { title: string; onEdit?: () => void; children: React.ReactNode }
function SummarySection({ title, onEdit, children }: SummarySectionProps) {
  return (
    <div className="flex flex-col gap-xs w-full">
      <div className="flex items-center justify-between w-full">
        <h3 className="font-exo font-bold text-heading-sm text-neutral-text">{title}</h3>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="flex items-center gap-xs font-inter text-body-md text-neutral-text hover:text-primary transition-colors cursor-pointer px-md py-sm"
          >
            <span className="material-icons text-[16px]">edit</span>
            Editar
          </button>
        )}
      </div>
      {children}
    </div>
  )
}

// ── Feedback de status da reserva ─────────────────────────────────────────────

interface ReservationFeedbackProps {
  error:       ReserveCarError | null
  isRetriable: boolean
  onRetry:     () => void
}

function ReservationFeedback({ error, isRetriable, onRetry }: ReservationFeedbackProps) {
  if (!error) return null

  const isUnavailable = error.code === 'CAR_UNAVAILABLE'

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="rounded-xs border border-feedback-negative bg-feedback-negative/10 p-md flex flex-col gap-xs"
    >
      <div className="flex items-start gap-xs">
        <span className="material-icons text-[20px] text-feedback-negative shrink-0 mt-0.5">
          {isUnavailable ? 'event_busy' : 'error_outline'}
        </span>
        <p className="font-inter text-body-md text-feedback-negative">
          {error.message}
        </p>
      </div>

      {isUnavailable && (
        <p className="font-inter text-body-sm text-neutral-text">
          Tente ajustar as datas ou escolher outro veículo.
        </p>
      )}

      {error.code === 'VALIDATION_ERROR' && error.message.includes('perfil') && (
        <a
          href="/perfil"
          className="font-inter text-body-sm text-primary underline underline-offset-2 hover:text-primary-dark"
        >
          Ir para Meu Perfil →
        </a>
      )}

      {isRetriable && (
        <button
          type="button"
          onClick={onRetry}
          className="font-inter text-body-sm text-primary underline underline-offset-2 hover:text-primary-dark self-start"
        >
          Tentar novamente
        </button>
      )}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function CarDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state: locationState } = useLocation()
  const searchState = locationState as SearchState | null

  // ── Data fetching ──────────────────────────────────────────────────────────

  const [vehicle,  setVehicle]  = useState<Veiculo | null>(null)
  const [plans,    setPlans]    = useState<PlanoProtecao[]>([])
  const [loading,  setLoading]  = useState(true)
  const [fetchErr, setFetchErr] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setFetchErr(null)
    Promise.all([fetchVeiculoById(id), fetchPlanosProtecao()])
      .then(([v, p]) => { setVehicle(v); setPlans(p) })
      .catch((err: Error) => setFetchErr(err.message))
      .finally(() => setLoading(false))
  }, [id])

  // ── Gallery ────────────────────────────────────────────────────────────────

  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  const [selectedPlanId,    setSelectedPlanId]    = useState<string | null>(null)

  // ── Form state (drives live price calculation) ─────────────────────────────

  const [formDates, setFormDates] = useState<ReservationFormValues>({
    pickupDate: searchState?.pickupDate ?? '',
    pickupTime: searchState?.pickupTime ?? '',
    returnDate: searchState?.returnDate ?? '',
    returnTime: searchState?.returnTime ?? '',
  })

  // ── Reservation hook + auth ────────────────────────────────────────────────

  const { status, error, result, isRetriable, reserve, reset } = useReserveCar()
  const { user } = useAuth()

  // Navegar para /perfil/reservas ao receber 202 com job_id para polling
  useEffect(() => {
    if (status === 'success' && result) {
      navigate('/perfil/reservas', {
        state: { pendingJobId: result.job_id },
      })
    }
  }, [status, result, navigate])

  // ── Loading / Error screens ────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-neutral-background">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <span className="material-icons text-[48px] text-neutral-details animate-spin">sync</span>
        </div>
      </div>
    )
  }

  if (fetchErr || !vehicle) {
    return (
      <div className="min-h-screen flex flex-col bg-neutral-background">
        <Header />
        <div className="flex-1 flex flex-col items-center justify-center gap-md">
          <span className="material-icons text-[64px] text-neutral-details">error_outline</span>
          <p className="font-inter text-body-lg text-neutral-text">
            {fetchErr ?? 'Veículo não encontrado.'}
          </p>
          <Button variant="ghost" onClick={() => navigate('/carros')} icon="arrow_back">
            Voltar para lista
          </Button>
        </div>
      </div>
    )
  }

  // ── Derived values ─────────────────────────────────────────────────────────

  const sortedImages = [...vehicle.imagens_veiculo].sort((a, b) => a.ordem - b.ordem)
  const displayImages: (string | null)[] = sortedImages.length > 0
    ? sortedImages.map((i) => i.url)
    : [null]

  const title = vehicle.ano
    ? `${vehicle.marcas.nome} ${vehicle.modelo} ${vehicle.ano}`
    : `${vehicle.marcas.nome} ${vehicle.modelo}`

  const catLabel = vehicle.categoria
    ? vehicle.categoria.charAt(0).toUpperCase() + vehicle.categoria.slice(1)
    : ''
  const transLabel =
    vehicle.transmissao === 'manual' ? 'Manual' :
    vehicle.transmissao === 'cvt'    ? 'CVT'    :
                                       'Automático'
  const subtitle = `${catLabel} — ${transLabel}`
  const group    = vehicle.grupos?.nome ?? `Categoria ${catLabel}`
  const features = buildFeatures(vehicle)

  const pricePerDay     = Number(vehicle.preco_por_dia)
  const days            = calcDays(formDates)
  const vehicleTotal    = pricePerDay * days
  const selectedPlan    = plans.find((p) => p.id === selectedPlanId) ?? null
  const protectionTotal = selectedPlan ? Number(selectedPlan.preco_por_dia) * days : 0
  const grandTotal      = vehicleTotal + protectionTotal

  const isSubmitting = status === 'submitting'
  const pickupLocation = searchState?.location ?? '—'

  // ── Handlers ───────────────────────────────────────────────────────────────

  function handleProtectionSelect(planId: string) {
    setSelectedPlanId((prev) => (prev === planId ? null : planId))
  }

  function handlePrevImage() {
    setCurrentImageIndex((i) => (i === 0 ? displayImages.length - 1 : i - 1))
  }

  function handleNextImage() {
    setCurrentImageIndex((i) => (i === displayImages.length - 1 ? 0 : i + 1))
  }

  /** Chamado pelo ReservationForm após validação de datas bem-sucedida */
  function handleFormSubmit(values: ReservationFormValues) {
    // Verificação de autenticação antes de sair para a rede
    if (!user) {
      navigate(`/auth`, { state: { redirect: `/carros/${vehicle.id}` } })
      return
    }

    reserve({
      veiculo_id:          vehicle.id,
      start_at:            toISO(values.pickupDate, values.pickupTime),
      end_at:              toISO(values.returnDate,  values.returnTime),
      filial_retirada_id:  null,
      filial_devolucao_id: null,
    })
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col bg-neutral-background">
      <Header />

      <div className="max-w-[1480px] mx-auto w-full px-md md:px-lg pt-md">
        <Breadcrumbs
          items={[
            { label: 'Início', href: '/' },
            { label: 'Carros', href: '/carros' },
            { label: title },
          ]}
        />
      </div>

      <main className="flex-1 max-w-[1480px] mx-auto w-full px-md md:px-lg py-lg flex flex-col lg:flex-row gap-lg items-start">

        {/* ── Left column ── */}
        <div className="flex flex-col gap-lg flex-1 min-w-0">

          {/* Vehicle card */}
          <section className="bg-white rounded-xs shadow-elevation-2 flex flex-col gap-lg p-lg">

            {/* Image gallery */}
            <div className="relative w-full aspect-[16/9] bg-neutral-divisor rounded-xs overflow-hidden flex items-center justify-center">
              {displayImages[currentImageIndex] ? (
                <img
                  src={displayImages[currentImageIndex] as string}
                  alt={`${title} – imagem ${currentImageIndex + 1}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="material-icons text-[96px] text-neutral-details">directions_car</span>
              )}

              <div className="absolute inset-0 flex items-center justify-between px-xs pointer-events-none">
                <IconArrowButton
                  direction="left"
                  onClick={handlePrevImage}
                  aria-label="Imagem anterior"
                  className="pointer-events-auto shadow-elevation-2 bg-white"
                />
                <IconArrowButton
                  direction="right"
                  onClick={handleNextImage}
                  aria-label="Próxima imagem"
                  className="pointer-events-auto shadow-elevation-2 bg-white"
                />
              </div>

              <div className="absolute bottom-xs left-0 right-0 flex justify-center gap-xs">
                {displayImages.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentImageIndex(idx)}
                    aria-label={`Ir para imagem ${idx + 1}`}
                    className={`w-2 h-2 rounded-full transition-colors cursor-pointer ${
                      idx === currentImageIndex ? 'bg-primary' : 'bg-white opacity-70'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Vehicle info */}
            <div className="flex flex-col gap-xs">
              <h1 className="font-exo font-bold text-heading-md text-neutral-text">{title}</h1>
              <p className="font-inter text-body-md text-neutral-text">{subtitle}</p>
              <p className="font-inter text-body-md text-neutral-text">{group}</p>
            </div>

            <div className="flex items-baseline gap-1">
              <span className="font-exo font-bold text-heading-md text-primary">
                {formatCurrency(pricePerDay)}
              </span>
              <span className="font-inter text-body-lg text-neutral-text">/diária</span>
            </div>

            <Divider />

            {/* Features */}
            <div className="flex flex-col gap-md">
              <h2 className="font-exo font-bold text-heading-xs text-neutral-text">Características</h2>
              <div className="flex flex-wrap gap-xs">
                {features.map((feature) => (
                  <div
                    key={feature.label}
                    className="flex flex-col items-center justify-center gap-xs p-xs rounded-xs bg-white border border-neutral-details w-[88px] h-[88px]"
                  >
                    <span className="material-icons text-[32px] text-neutral-text">{feature.icon}</span>
                    <span className="font-inter text-body-sm text-neutral-text text-center leading-tight">
                      {feature.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── Protection plans ── */}
          <section className="bg-secondary rounded-xs overflow-hidden shadow-elevation-2">
            <div className="bg-secondary px-lg py-xl">
              <h2 className="font-exo font-bold text-heading-md text-white">Adicione mais segurança</h2>
            </div>

            <div className="px-lg pb-lg flex flex-col gap-lg">
              <p className="font-inter text-body-md text-neutral-details">
                Para uma viagem mais segura, escolha uma proteção para o seu aluguel (opcional):
              </p>

              <div className="flex flex-wrap gap-lg justify-start">
                {plans.map((plan) => (
                  <ProtectionCard
                    key={plan.id}
                    tier={TIER_BY_NAME[plan.nome] ?? 'basic'}
                    title={plan.nome}
                    pricePerDay={Number(plan.preco_por_dia)}
                    features={[...plan.coberturas_plano]
                      .sort((a, b) => a.ordem - b.ordem)
                      .map((c) => ({ label: c.descricao }))}
                    selected={selectedPlanId === plan.id}
                    onAdd={() => handleProtectionSelect(plan.id)}
                  />
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* ── Right column: reservation summary ── */}
        <aside className="w-full lg:w-[420px] shrink-0">
          <div className="bg-white rounded-xs shadow-elevation-2 flex flex-col overflow-hidden sticky top-[108px]">

            <div className="bg-primary px-lg py-xl">
              <h2 className="font-exo font-bold text-heading-md text-white">Resumo da sua reserva</h2>
            </div>

            <div className="flex flex-col gap-lg p-lg">

              {/* Veículo */}
              <SummarySection title="Veículo" onEdit={() => navigate('/carros')}>
                <div className="flex flex-col gap-xs">
                  <p className="font-exo font-bold text-heading-xs text-neutral-text">{title}</p>
                  <p className="font-inter text-body-md text-neutral-text">
                    {subtitle}.<br />{group}.
                  </p>
                </div>
              </SummarySection>

              <Divider />

              {/* ── Formulário de datas: Retirada + Devolução ──
                  Substitui o bloco estático anterior. O ReservationForm
                  renderiza internamente os dois campos e um <Divider />.
                  O botão submit fica no footer abaixo via form={FORM_ID}. */}
              <ReservationForm
                formId={FORM_ID}
                initialValues={{
                  pickupDate: formDates.pickupDate,
                  pickupTime: formDates.pickupTime,
                  returnDate: formDates.returnDate,
                  returnTime: formDates.returnTime,
                }}
                onSubmit={handleFormSubmit}
                onValuesChange={setFormDates}
                isSubmitting={isSubmitting}
              />

              <Divider />

              {/* Local de retirada (informativo; sem picker por enquanto) */}
              {pickupLocation !== '—' && (
                <>
                  <SummarySection title="Local de retirada">
                    <p className="font-inter text-body-md text-neutral-text">{pickupLocation}</p>
                  </SummarySection>
                  <Divider />
                </>
              )}

              {/* Diárias */}
              <SummarySection title="Diárias">
                <SummaryRow
                  label={`${days}× ${formatCurrency(pricePerDay)}`}
                  value={formatCurrency(vehicleTotal)}
                />
              </SummarySection>

              <Divider />

              {/* Proteção */}
              <SummarySection
                title="Proteção"
                onEdit={selectedPlanId ? () => setSelectedPlanId(null) : undefined}
              >
                {!selectedPlan ? (
                  <p className="font-inter text-body-md text-neutral-text italic">
                    Nenhuma proteção selecionada
                  </p>
                ) : (
                  <div className="flex flex-col gap-xs">
                    <p className="font-exo font-bold text-heading-xs text-neutral-text">
                      {selectedPlan.nome}
                    </p>
                    <SummaryRow
                      label={`${days}× ${formatCurrency(Number(selectedPlan.preco_por_dia))}`}
                      value={formatCurrency(protectionTotal)}
                    />
                  </div>
                )}
              </SummarySection>
            </div>

            {/* ── Footer do card: feedback + botão ── */}
            <div className="bg-primary flex flex-col gap-md px-lg py-lg">

              {/* Área de mensagem de erro (aria-live já está no componente) */}
              {status === 'error' && (
                <div className="bg-white/10 rounded-xs p-sm">
                  <ReservationFeedback
                    error={error}
                    isRetriable={isRetriable}
                    onRetry={() => {
                      reset()
                      // Re-dispara o form (simula novo clique)
                      document.getElementById(FORM_ID)?.requestSubmit()
                    }}
                  />
                </div>
              )}

              {/* Linha de total */}
              <div className="flex items-center justify-between">
                <span className="font-exo font-bold text-heading-md text-white">Valor total:</span>
                <span className="font-exo font-bold text-heading-md text-white">
                  {formatCurrency(grandTotal)}
                </span>
              </div>

              {/* Botão que aciona o <form id={FORM_ID}> fora do footer */}
              <Button
                variant="secondary"
                className="w-full"
                type="submit"
                form={FORM_ID}
                disabled={isSubmitting}
                aria-busy={isSubmitting}
              >
                {isSubmitting
                  ? (
                    <span className="flex items-center gap-xs">
                      <span className="material-icons text-[18px] animate-spin">sync</span>
                      Reservando…
                    </span>
                  )
                  : !user
                    ? 'Entrar para reservar'
                    : 'Reservar agora'
                }
              </Button>

              {/* Texto auxiliar se não estiver logado */}
              {!user && (
                <p className="font-inter text-body-sm text-white/80 text-center">
                  Você será redirecionado para o login.
                </p>
              )}
            </div>
          </div>
        </aside>
      </main>

      <Footer />
    </div>
  )
}

export default CarDetailPage
