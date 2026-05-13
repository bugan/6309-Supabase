import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { ProtectionCard } from '../components/ProtectionCard'
import { Button } from '../components/ui/Button'
import { IconArrowButton } from '../components/ui/Button'
import { fetchVeiculoById } from '../services/veiculos'
import { fetchPlanosProtecao } from '../services/protecao'
import type { Veiculo } from '../types/veiculo'
import type { PlanoProtecao } from '../types/protecao'
import { TIER_BY_NAME } from '../types/protecao'

// ─── Types ────────────────────────────────────────────────────────────────────

interface SearchState {
  location?: string
  pickupDate?: string
  pickupTime?: string
  returnDate?: string
  returnTime?: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function calcDays(from?: string, to?: string): number {
  if (!from || !to) return 1
  const diff = new Date(to).getTime() - new Date(from).getTime()
  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)))
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '—'
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}

function buildFeatures(v: Veiculo) {
  const transLabel =
    v.transmissao === 'manual' ? 'Câmbio manual' :
    v.transmissao === 'cvt'    ? 'Câmbio CVT'    :
                                 'Câmbio automático'
  return [
    v.ar_condicionado          ? { icon: 'ac_unit',                  label: 'Ar cond.'  } : null,
    v.trava_eletrica           ? { icon: 'lock',                     label: 'Travas'    } : null,
    v.freio_abs                ? { icon: 'settings',                 label: 'Freio ABS' } : null,
                                 { icon: 'settings_input_component', label: transLabel  },
    v.capacidade_passageiros   ? { icon: 'groups',   label: `${v.capacidade_passageiros} pessoas` } : null,
    v.capacidade_malas         ? { icon: 'luggage',  label: `${v.capacidade_malas} malas`         } : null,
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

// ─── Main component ───────────────────────────────────────────────────────────

export function CarDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state: locationState } = useLocation()
  const searchState = locationState as SearchState | null

  const [vehicle, setVehicle] = useState<Veiculo | null>(null)
  const [plans, setPlans] = useState<PlanoProtecao[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentImageIndex, setCurrentImageIndex] = useState(0)
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setError(null)
    Promise.all([fetchVeiculoById(id), fetchPlanosProtecao()])
      .then(([v, p]) => { setVehicle(v); setPlans(p) })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-neutral-background">
        <Header isLoggedIn={false} />
        <div className="flex-1 flex items-center justify-center">
          <span className="material-icons text-[48px] text-neutral-details animate-spin">sync</span>
        </div>
      </div>
    )
  }

  if (error || !vehicle) {
    return (
      <div className="min-h-screen flex flex-col bg-neutral-background">
        <Header isLoggedIn={false} />
        <div className="flex-1 flex flex-col items-center justify-center gap-md">
          <span className="material-icons text-[64px] text-neutral-details">error_outline</span>
          <p className="font-inter text-body-lg text-neutral-text">
            {error ?? 'Veículo não encontrado.'}
          </p>
          <Button variant="ghost" onClick={() => navigate('/carros')} icon="arrow_back">
            Voltar para lista
          </Button>
        </div>
      </div>
    )
  }

  // ── Derived values ──────────────────────────────────────────────────────────

  const sortedImages = [...vehicle.imagens_veiculo].sort((a, b) => a.ordem - b.ordem)
  const displayImages: (string | null)[] = sortedImages.length > 0
    ? sortedImages.map((i) => i.url)
    : [null]

  const title = vehicle.ano
    ? `${vehicle.marcas.nome} ${vehicle.modelo} ${vehicle.ano}`
    : `${vehicle.marcas.nome} ${vehicle.modelo}`

  const catLabel = vehicle.categoria.charAt(0).toUpperCase() + vehicle.categoria.slice(1)
  const transLabel =
    vehicle.transmissao === 'manual' ? 'Manual' :
    vehicle.transmissao === 'cvt'    ? 'CVT'    :
                                       'Automático'
  const subtitle = `${catLabel} — ${transLabel}`
  const group = vehicle.grupos?.nome ?? `Categoria ${catLabel}`
  const features = buildFeatures(vehicle)

  const pickupDate     = searchState?.pickupDate
  const pickupTime     = searchState?.pickupTime ?? '—'
  const returnDate     = searchState?.returnDate
  const returnTime     = searchState?.returnTime ?? '—'
  const pickupLocation = searchState?.location ?? '—'
  const days = calcDays(pickupDate, returnDate)

  const pricePerDay    = Number(vehicle.preco_por_dia)
  const vehicleTotal   = pricePerDay * days
  const selectedPlan   = plans.find((p) => p.id === selectedPlanId) ?? null
  const protectionTotal = selectedPlan ? Number(selectedPlan.preco_por_dia) * days : 0
  const grandTotal     = vehicleTotal + protectionTotal

  // ── Handlers ────────────────────────────────────────────────────────────────

  function handleProtectionSelect(planId: string) {
    setSelectedPlanId((prev) => (prev === planId ? null : planId))
  }

  function handlePrevImage() {
    setCurrentImageIndex((i) => (i === 0 ? displayImages.length - 1 : i - 1))
  }

  function handleNextImage() {
    setCurrentImageIndex((i) => (i === displayImages.length - 1 ? 0 : i + 1))
  }

  function handleReserve() {
    navigate(`/reserva/${vehicle.id}`, {
      state: {
        vehicleId:             vehicle.id,
        vehicleTitle:          title,
        vehicleSubtitle:       subtitle,
        vehicleGroup:          group,
        pricePerDay,
        pickupDate:            pickupDate ?? '',
        pickupTime,
        pickupLocation,
        returnDate:            returnDate ?? '',
        returnTime,
        returnLocation:        pickupLocation,
        days,
        protectionId:          selectedPlan?.id ?? null,
        protectionTitle:       selectedPlan?.nome ?? null,
        protectionPricePerDay: selectedPlan ? Number(selectedPlan.preco_por_dia) : 0,
        grandTotal,
      },
    })
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col bg-neutral-background">
      <Header isLoggedIn={false} />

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
                R${pricePerDay}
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

              <SummarySection title="Veículo" onEdit={() => navigate('/carros')}>
                <div className="flex flex-col gap-xs">
                  <p className="font-exo font-bold text-heading-xs text-neutral-text">{title}</p>
                  <p className="font-inter text-body-md text-neutral-text">
                    {subtitle}.<br />{group}.
                  </p>
                </div>
              </SummarySection>

              <Divider />

              <SummarySection title="Retirada">
                <div className="flex flex-col gap-xxs font-inter text-body-md text-neutral-text">
                  <div className="flex gap-xs">
                    <span className="font-exo font-bold text-heading-xs">Data:</span>
                    <span className="self-center">{formatDate(pickupDate)}</span>
                  </div>
                  <div className="flex gap-xs">
                    <span className="font-exo font-bold text-heading-xs">Horário:</span>
                    <span className="self-center">{pickupTime}</span>
                  </div>
                  <div className="flex gap-xs">
                    <span className="font-exo font-bold text-heading-xs">Local:</span>
                    <span className="self-center">{pickupLocation}</span>
                  </div>
                </div>
              </SummarySection>

              <Divider />

              <SummarySection title="Devolução">
                <div className="flex flex-col gap-xxs font-inter text-body-md text-neutral-text">
                  <div className="flex gap-xs">
                    <span className="font-exo font-bold text-heading-xs">Data:</span>
                    <span className="self-center">{formatDate(returnDate)}</span>
                  </div>
                  <div className="flex gap-xs">
                    <span className="font-exo font-bold text-heading-xs">Horário:</span>
                    <span className="self-center">{returnTime}</span>
                  </div>
                  <div className="flex gap-xs">
                    <span className="font-exo font-bold text-heading-xs">Local:</span>
                    <span className="self-center">{pickupLocation}</span>
                  </div>
                </div>
              </SummarySection>

              <Divider />

              <SummarySection title="Diárias">
                <SummaryRow
                  label={`${days}×R$${pricePerDay},00`}
                  value={`R$${vehicleTotal},00`}
                />
              </SummarySection>

              <Divider />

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
                      label={`${days}×R$${Number(selectedPlan.preco_por_dia)},00`}
                      value={`R$${protectionTotal},00`}
                    />
                  </div>
                )}
              </SummarySection>
            </div>

            <div className="bg-primary flex flex-col gap-md px-lg py-lg">
              <div className="flex items-center justify-between">
                <span className="font-exo font-bold text-heading-md text-white">Valor total:</span>
                <span className="font-exo font-bold text-heading-md text-white">R${grandTotal},00</span>
              </div>

              <Button variant="secondary" className="w-full" onClick={handleReserve}>
                Confirmar reserva
              </Button>
            </div>
          </div>
        </aside>
      </main>

      <Footer />
    </div>
  )
}

export default CarDetailPage
