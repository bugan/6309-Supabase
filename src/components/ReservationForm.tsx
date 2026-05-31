import { useState } from 'react'
import { DateField } from './ui/DateField'
import { TimeDropdown } from './ui/TimeDropdown'
import type { ReservationFormValues, ReservationFormErrors } from '../types/reservas'

// ── Constants ─────────────────────────────────────────────────────────────────

const TOLERANCE_MS    = 5  * 60 * 1000          // 5 min — clock skew tolerado
const MIN_DURATION_MS = 1  * 60 * 60 * 1000     // 1 hora mínima
const MAX_DURATION_MS = 30 * 24 * 60 * 60 * 1000 // 30 dias máximos

// ── Helpers ───────────────────────────────────────────────────────────────────

function toTimestamp(date: string, time: string): number {
  if (!date || !time) return NaN
  return new Date(`${date}T${time}:00`).getTime()
}

function todayString(): string {
  return new Date().toISOString().slice(0, 10)
}

// ── Validation ────────────────────────────────────────────────────────────────

function validate(v: ReservationFormValues): ReservationFormErrors {
  const errors: ReservationFormErrors = {}

  if (!v.pickupDate) errors.pickupDate = 'Selecione a data de retirada.'
  if (!v.pickupTime) errors.pickupTime = 'Selecione o horário de retirada.'
  if (!v.returnDate) errors.returnDate = 'Selecione a data de devolução.'
  if (!v.returnTime) errors.returnTime = 'Selecione o horário de devolução.'

  if (Object.keys(errors).length > 0) return errors

  const now      = Date.now()
  const startTs  = toTimestamp(v.pickupDate, v.pickupTime)
  const endTs    = toTimestamp(v.returnDate,  v.returnTime)
  const duration = endTs - startTs

  if (isNaN(startTs) || startTs < now - TOLERANCE_MS) {
    errors.pickupDate = 'A retirada não pode estar no passado.'
  } else if (isNaN(endTs) || endTs <= startTs) {
    errors.returnDate = 'A devolução deve ser posterior à retirada.'
  } else if (duration < MIN_DURATION_MS) {
    errors.period = 'A duração mínima é 1 hora.'
  } else if (duration > MAX_DURATION_MS) {
    errors.period = 'A duração máxima é 30 dias.'
  }

  return errors
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface ReservationFormProps {
  /**
   * ID do elemento <form>. Use com `<button type="submit" form={formId}>`
   * para acionar o submit de fora do componente.
   */
  formId: string
  /** Valores iniciais (ex.: vindos do estado de navegação da busca) */
  initialValues?: Partial<ReservationFormValues>
  /**
   * Chamado com os valores validados quando o formulário é submetido com sucesso.
   * O componente pai é responsável pela chamada à API.
   */
  onSubmit: (values: ReservationFormValues) => void
  /**
   * Notifica o pai a cada mudança de data/hora para que o resumo de preço
   * seja atualizado em tempo real, sem esperar o submit.
   */
  onValuesChange?: (values: ReservationFormValues) => void
  /** Desabilita todos os campos e previne submit durante uma requisição em voo */
  isSubmitting?: boolean
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * ReservationForm
 *
 * Formulário isolado de data/hora para a reserva de um veículo.
 * Renderiza as seções "Retirada" e "Devolução" com validação inline.
 * O botão de submit deve estar fora do componente e usar o atributo
 * `form={formId}` para acionar o submit.
 *
 * Exemplo de uso:
 * ```tsx
 * <ReservationForm
 *   formId="res-form"
 *   initialValues={{ pickupDate: '2026-06-10', pickupTime: '09:00' }}
 *   onSubmit={handleReserve}
 *   onValuesChange={setFormDates}
 *   isSubmitting={status === 'submitting'}
 * />
 * <Button type="submit" form="res-form" disabled={status === 'submitting'}>
 *   Reservar agora
 * </Button>
 * ```
 */
export function ReservationForm({
  formId,
  initialValues,
  onSubmit,
  onValuesChange,
  isSubmitting = false,
}: ReservationFormProps) {
  const [values, setValues] = useState<ReservationFormValues>({
    pickupDate: initialValues?.pickupDate ?? '',
    pickupTime: initialValues?.pickupTime ?? '',
    returnDate: initialValues?.returnDate ?? '',
    returnTime: initialValues?.returnTime ?? '',
  })
  const [errors,  setErrors]  = useState<ReservationFormErrors>({})
  const [touched, setTouched] = useState(false)

  // Atualiza um campo e re-valida se o form já foi submetido ao menos uma vez
  function update(field: keyof ReservationFormValues, value: string) {
    const next = { ...values, [field]: value }
    setValues(next)
    onValuesChange?.(next)
    if (touched) setErrors(validate(next))
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setTouched(true)

    const errs = validate(values)
    setErrors(errs)

    if (Object.keys(errs).length > 0) {
      // Foca o primeiro campo inválido para acessibilidade
      const firstKey = Object.keys(errs)[0] as keyof ReservationFormErrors
      if (firstKey !== 'period') {
        document.getElementById(`${formId}-${firstKey}`)?.focus()
      }
      return
    }

    onSubmit(values)
  }

  const today = todayString()

  return (
    <form id={formId} onSubmit={handleSubmit} noValidate>
      <div className="flex flex-col gap-lg">

        {/* ── Seção: Retirada ─────────────────────────────────────────────── */}
        <div className="flex flex-col gap-xs">
          <h3 className="font-exo font-bold text-heading-xs text-neutral-text">
            Retirada
          </h3>

          {/* Data de retirada */}
          <div className="flex flex-col gap-xxs">
            <label
              htmlFor={`${formId}-pickupDate`}
              className="font-inter text-body-sm text-neutral-text"
            >
              Data
            </label>
            <DateField
              id={`${formId}-pickupDate`}
              onWhite
              value={values.pickupDate}
              min={today}
              onChange={(e) => update('pickupDate', e.target.value)}
              disabled={isSubmitting}
              aria-invalid={!!errors.pickupDate}
              aria-describedby={errors.pickupDate ? `${formId}-pickupDate-err` : undefined}
            />
            {errors.pickupDate && (
              <span
                id={`${formId}-pickupDate-err`}
                role="alert"
                className="font-inter text-body-sm text-feedback-negative"
              >
                {errors.pickupDate}
              </span>
            )}
          </div>

          {/* Horário de retirada */}
          <div className="flex flex-col gap-xxs">
            <label
              htmlFor={`${formId}-pickupTime`}
              className="font-inter text-body-sm text-neutral-text"
            >
              Horário
            </label>
            <TimeDropdown
              value={values.pickupTime}
              onChange={(v) => update('pickupTime', v)}
              onWhite
            />
            {errors.pickupTime && (
              <span
                id={`${formId}-pickupTime-err`}
                role="alert"
                className="font-inter text-body-sm text-feedback-negative"
              >
                {errors.pickupTime}
              </span>
            )}
          </div>
        </div>

        {/* ── Divisor ─────────────────────────────────────────────────────── */}
        <hr className="border-t border-neutral-details w-full" />

        {/* ── Seção: Devolução ────────────────────────────────────────────── */}
        <div className="flex flex-col gap-xs">
          <h3 className="font-exo font-bold text-heading-xs text-neutral-text">
            Devolução
          </h3>

          {/* Data de devolução */}
          <div className="flex flex-col gap-xxs">
            <label
              htmlFor={`${formId}-returnDate`}
              className="font-inter text-body-sm text-neutral-text"
            >
              Data
            </label>
            <DateField
              id={`${formId}-returnDate`}
              onWhite
              value={values.returnDate}
              min={values.pickupDate || today}
              onChange={(e) => update('returnDate', e.target.value)}
              disabled={isSubmitting}
              aria-invalid={!!errors.returnDate}
              aria-describedby={errors.returnDate ? `${formId}-returnDate-err` : undefined}
            />
            {errors.returnDate && (
              <span
                id={`${formId}-returnDate-err`}
                role="alert"
                className="font-inter text-body-sm text-feedback-negative"
              >
                {errors.returnDate}
              </span>
            )}
          </div>

          {/* Horário de devolução */}
          <div className="flex flex-col gap-xxs">
            <label
              htmlFor={`${formId}-returnTime`}
              className="font-inter text-body-sm text-neutral-text"
            >
              Horário
            </label>
            <TimeDropdown
              value={values.returnTime}
              onChange={(v) => update('returnTime', v)}
              onWhite
            />
            {errors.returnTime && (
              <span
                id={`${formId}-returnTime-err`}
                role="alert"
                className="font-inter text-body-sm text-feedback-negative"
              >
                {errors.returnTime}
              </span>
            )}
          </div>
        </div>

        {/* ── Erro de período (cross-field) ────────────────────────────────── */}
        {errors.period && (
          <p
            aria-live="polite"
            className="font-inter text-body-sm text-feedback-negative -mt-xs"
          >
            {errors.period}
          </p>
        )}
      </div>
    </form>
  )
}
