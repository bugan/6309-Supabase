import { useState, FormEvent } from 'react'
import { useNavigate, useLocation, useParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { Button } from '../components/ui/Button'
import { TextField } from '../components/ui/TextField'
import { supabase } from '../lib/supabase'
import { criarLocacao } from '../services/locacoes'

// ── Types ─────────────────────────────────────────────────────────────────────

interface ReservationState {
  vehicleId: string
  vehicleTitle: string
  vehicleSubtitle: string
  vehicleGroup: string
  pricePerDay: number
  pickupDate: string
  pickupTime: string
  pickupLocation: string
  returnDate: string
  returnTime: string
  returnLocation: string
  days: number
  protectionId: string | null
  protectionTitle: string | null
  protectionPricePerDay: number
  grandTotal: number
}

interface FormValues {
  name: string
  cpf: string
  phone: string
  email: string
}

interface FormErrors {
  name?: string
  cpf?: string
  phone?: string
  email?: string
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '—'
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}

function validateForm(values: FormValues): FormErrors {
  const errors: FormErrors = {}

  if (!values.name.trim()) {
    errors.name = 'Nome completo é obrigatório.'
  }

  const cpfDigits = values.cpf.replace(/\D/g, '')
  if (!cpfDigits || cpfDigits.length !== 11) {
    errors.cpf = 'Informe um CPF válido (11 dígitos).'
  }

  const phoneDigits = values.phone.replace(/\D/g, '')
  if (!phoneDigits || phoneDigits.length < 10) {
    errors.phone = 'Informe um telefone válido.'
  }

  if (!values.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.email = 'Informe um e-mail válido.'
  }

  return errors
}

// ── Sub-components ────────────────────────────────────────────────────────────

function Divider() {
  return <hr className="border-t border-neutral-divisor w-full" />
}

interface SummaryRowProps { label: string; value: string }
function SummaryRow({ label, value }: SummaryRowProps) {
  return (
    <div className="flex items-center justify-between font-inter text-body-md text-neutral-text">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

interface SectionHeaderProps { title: string; action?: string; onAction?: () => void }
function SectionHeader({ title, action, onAction }: SectionHeaderProps) {
  return (
    <div className="flex items-center justify-between">
      <h3 className="font-exo font-bold text-heading-sm text-neutral-text">{title}</h3>
      {action && (
        <button
          type="button"
          onClick={onAction}
          className="flex items-center gap-xs font-inter text-body-md text-neutral-text hover:text-primary transition-colors cursor-pointer"
        >
          <span className="material-icons text-[18px]">edit</span>
          {action}
        </button>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function ReservationPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { state: locationState } = useLocation()
  const reservation = locationState as ReservationState | null

  const [values, setValues] = useState<FormValues>({ name: '', cpf: '', phone: '', email: '' })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const vehicleId        = reservation?.vehicleId       ?? id ?? ''
  const vehicleTitle     = reservation?.vehicleTitle    ?? 'Veículo'
  const vehicleSubtitle  = reservation?.vehicleSubtitle ?? ''
  const vehicleGroup     = reservation?.vehicleGroup    ?? ''
  const pricePerDay      = reservation?.pricePerDay     ?? 0
  const days             = reservation?.days            ?? 1
  const pickupDate       = reservation?.pickupDate      ?? ''
  const pickupTime       = reservation?.pickupTime      ?? '—'
  const pickupLocation   = reservation?.pickupLocation  ?? '—'
  const returnDate       = reservation?.returnDate      ?? ''
  const returnTime       = reservation?.returnTime      ?? '—'
  const returnLocation   = reservation?.returnLocation  ?? '—'
  const protectionId     = reservation?.protectionId    ?? null
  const protectionTitle  = reservation?.protectionTitle ?? null
  const protectionPrice  = reservation?.protectionPricePerDay ?? 0
  const grandTotal       = reservation?.grandTotal      ?? pricePerDay * days

  const vehicleTotal    = pricePerDay * days
  const protectionTotal = protectionPrice * days

  function handleChange(field: keyof FormValues) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((prev) => ({ ...prev, [field]: e.target.value }))
      if (submitted) setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    setSubmitError(null)

    const validationErrors = validateForm(values)
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }
    setErrors({})
    setSubmitting(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      let clienteId: string | null = null

      if (user) {
        await supabase.from('clientes').upsert({
          id: user.id,
          nome: values.name,
          cpf: values.cpf.replace(/\D/g, ''),
          telefone: values.phone,
        })
        clienteId = user.id
      }

      await criarLocacao({
        veiculoId:      vehicleId,
        dataRetirada:   pickupDate,
        horaRetirada:   pickupTime !== '—' ? `${pickupTime}:00` : '00:00:00',
        dataDevolucao:  returnDate,
        horaDevolucao:  returnTime !== '—' ? `${returnTime}:00` : '00:00:00',
        precoTotal:     grandTotal,
        planoProtecaoId: protectionId,
        clienteId,
      })

      setSuccess(true)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao confirmar reserva.')
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="min-h-screen flex flex-col bg-neutral-background">
        <Header isLoggedIn />
        <main className="flex-1 flex items-center justify-center px-md py-xl">
          <div className="bg-white rounded-xs shadow-elevation-2 p-xl flex flex-col items-center gap-lg text-center max-w-[480px]">
            <span className="material-icons text-[72px] text-feedback-positive">check_circle</span>
            <h2 className="font-exo font-bold text-heading-md text-secondary">
              Reserva confirmada!
            </h2>
            <p className="font-inter text-body-md text-neutral-text">
              Sua reserva do <strong>{vehicleTitle}</strong> foi registrada com sucesso.
              Em breve você receberá mais informações.
            </p>
            <Button variant="primary" className="w-full" onClick={() => navigate('/')}>
              Voltar para o início
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-neutral-background">
      <Header isLoggedIn />

      <main className="flex-1 w-full max-w-[1480px] mx-auto px-md md:px-lg py-xl">
        <Breadcrumbs
          items={[
            { label: 'Início', href: '/' },
            { label: 'Carros', href: '/carros' },
            { label: vehicleTitle, href: `/carros/${vehicleId}` },
            { label: 'Reserva' },
          ]}
          className="mb-lg"
        />

        <div className="flex flex-col lg:flex-row gap-lg items-start">

          {/* ── Left column: Customer form ─────────────────────────────── */}
          <section className="flex-1 min-w-0 bg-white rounded-xs shadow-elevation-2 p-lg flex flex-col gap-lg">
            <h2 className="font-exo font-bold text-heading-md text-neutral-text">Dados do locatário</h2>

            <Divider />

            <form id="reservation-form" onSubmit={handleSubmit} noValidate className="flex flex-col gap-md">
              <TextField
                label="Nome completo"
                placeholder="Insira seu nome completo"
                value={values.name}
                onChange={handleChange('name')}
                error={errors.name}
                autoComplete="name"
              />
              <TextField
                label="CPF"
                placeholder="000.000.000-00"
                value={values.cpf}
                onChange={handleChange('cpf')}
                error={errors.cpf}
                inputMode="numeric"
                maxLength={14}
                autoComplete="off"
              />
              <TextField
                label="Telefone / WhatsApp"
                placeholder="(11) 90000-0000"
                value={values.phone}
                onChange={handleChange('phone')}
                error={errors.phone}
                inputMode="tel"
                autoComplete="tel"
              />
              <TextField
                label="E-mail"
                placeholder="seuemail@exemplo.com"
                type="email"
                value={values.email}
                onChange={handleChange('email')}
                error={errors.email}
                autoComplete="email"
              />
            </form>

            <Divider />

            <p className="font-inter text-body-sm text-neutral-text">
              Ao confirmar a reserva, você concorda com os nossos{' '}
              <a href="#" className="text-primary underline underline-offset-2 hover:text-primary-dark">
                Termos de uso
              </a>{' '}
              e{' '}
              <a href="#" className="text-primary underline underline-offset-2 hover:text-primary-dark">
                Política de privacidade
              </a>
              .
            </p>

            {submitError && (
              <p className="font-inter text-body-sm text-feedback-negative">{submitError}</p>
            )}

            <div className="flex flex-col gap-xs">
              <Button
                variant="primary"
                className="w-full"
                type="submit"
                form="reservation-form"
                disabled={submitting}
              >
                {submitting ? 'Confirmando...' : 'Confirmar reserva'}
              </Button>

              <Button
                variant="ghost"
                className="w-full"
                type="button"
                onClick={() => navigate(-1 as never)}
                icon="arrow_back"
              >
                Voltar
              </Button>
            </div>
          </section>

          {/* ── Right column: Reservation summary ─────────────────────── */}
          <aside className="w-full lg:w-[420px] shrink-0 bg-white rounded-xs shadow-elevation-2 flex flex-col gap-lg p-lg">
            <h2 className="font-exo font-bold text-heading-sm text-neutral-text">Resumo da reserva</h2>

            <Divider />

            <div className="flex flex-col gap-xs">
              <SectionHeader title="Veículo" action="Editar" onAction={() => navigate(`/carros/${vehicleId}`)} />
              <p className="font-exo font-bold text-heading-xs text-neutral-text">{vehicleTitle}</p>
              <p className="font-inter text-body-md text-neutral-text">
                {vehicleSubtitle}.<br />{vehicleGroup}
              </p>
            </div>

            <Divider />

            <div className="flex flex-col gap-xs">
              <SectionHeader title="Retirada" />
              <div className="flex flex-col gap-xxs">
                <div className="flex items-center gap-xs font-inter text-body-md text-neutral-text">
                  <span className="font-exo font-bold text-heading-xs">Data:</span>
                  <span>{formatDate(pickupDate)}</span>
                </div>
                <div className="flex items-center gap-xs font-inter text-body-md text-neutral-text">
                  <span className="font-exo font-bold text-heading-xs">Horário:</span>
                  <span>{pickupTime}</span>
                </div>
                <div className="flex items-center gap-xs font-inter text-body-md text-neutral-text">
                  <span className="font-exo font-bold text-heading-xs">Local:</span>
                  <span>{pickupLocation}</span>
                </div>
              </div>
            </div>

            <Divider />

            <div className="flex flex-col gap-xs">
              <SectionHeader title="Devolução" />
              <div className="flex flex-col gap-xxs">
                <div className="flex items-center gap-xs font-inter text-body-md text-neutral-text">
                  <span className="font-exo font-bold text-heading-xs">Data:</span>
                  <span>{formatDate(returnDate)}</span>
                </div>
                <div className="flex items-center gap-xs font-inter text-body-md text-neutral-text">
                  <span className="font-exo font-bold text-heading-xs">Horário:</span>
                  <span>{returnTime}</span>
                </div>
                <div className="flex items-center gap-xs font-inter text-body-md text-neutral-text">
                  <span className="font-exo font-bold text-heading-xs">Local:</span>
                  <span>{returnLocation}</span>
                </div>
              </div>
            </div>

            <Divider />

            <div className="flex flex-col gap-xs">
              <h3 className="font-exo font-bold text-heading-sm text-neutral-text">Diárias</h3>
              <SummaryRow
                label={`${days}x ${formatCurrency(pricePerDay)}`}
                value={formatCurrency(vehicleTotal)}
              />
            </div>

            {protectionTitle && (
              <>
                <Divider />
                <div className="flex flex-col gap-xs">
                  <SectionHeader title="Proteção" />
                  <p className="font-exo font-bold text-heading-xs text-neutral-text">
                    {protectionTitle}
                  </p>
                  <SummaryRow
                    label={`${days}x ${formatCurrency(protectionPrice)}`}
                    value={formatCurrency(protectionTotal)}
                  />
                </div>
              </>
            )}

            <Divider />

            <div className="flex items-center justify-between">
              <span className="font-exo font-bold text-heading-sm text-neutral-text">
                Valor total previsto
              </span>
              <span className="font-exo font-bold text-heading-sm text-neutral-text">
                {formatCurrency(grandTotal)}
              </span>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  )
}
