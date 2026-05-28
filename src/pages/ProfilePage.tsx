import { useState, useEffect, FormEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { TextField } from '../components/ui/TextField'
import { Button } from '../components/ui/Button'
import { useAuth } from '../contexts/AuthContext'
import { fetchCliente, upsertCliente } from '../services/clientes'
import type { Cliente } from '../services/clientes'

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatCpf(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function formatPhone(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 10) {
    return digits.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').trim()
  }
  return digits.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3').trim()
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ProfilePage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [nome, setNome]               = useState('')
  const [cpf, setCpf]                 = useState('')
  const [telefone, setTelefone]       = useState('')
  const [cnhNumero, setCnhNumero]     = useState('')
  const [cnhValidade, setCnhValidade] = useState('')

  const [loading, setLoading]   = useState(true)
  const [saving, setSaving]     = useState(false)
  const [saved, setSaved]       = useState(false)
  const [error, setError]       = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    fetchCliente(user.id)
      .then((cliente: Cliente | null) => {
        if (cliente) {
          setNome(cliente.nome ?? '')
          setCpf(formatCpf(cliente.cpf ?? ''))
          setTelefone(formatPhone(cliente.telefone ?? ''))
          setCnhNumero(cliente.cnh_numero ?? '')
          setCnhValidade(cliente.cnh_validade ?? '')
        }
      })
      .catch(() => setError('Não foi possível carregar os dados do perfil.'))
      .finally(() => setLoading(false))
  }, [user])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      await upsertCliente({
        id: user.id,
        nome: nome.trim() || null,
        cpf: cpf.replace(/\D/g, '') || null,
        telefone: telefone.replace(/\D/g, '') || null,
        cnh_numero: cnhNumero.trim() || null,
        cnh_validade: cnhValidade || null,
      })
      setSaved(true)
    } catch {
      setError('Erro ao salvar as informações. Tente novamente.')
    } finally {
      setSaving(false)
    }
  }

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

  return (
    <div className="min-h-screen flex flex-col bg-neutral-background">
      <Header />

      <div className="max-w-[1480px] mx-auto w-full px-md md:px-lg pt-md">
        <Breadcrumbs
          items={[
            { label: 'Início', href: '/' },
            { label: 'Meu perfil' },
          ]}
        />
      </div>

      <main className="flex-1 max-w-[800px] mx-auto w-full px-md md:px-lg py-lg flex flex-col gap-lg">

        <h1 className="font-exo font-bold text-heading-md text-neutral-text">Meu perfil</h1>

        {/* Quick access card */}
        <Link
          to="/perfil/reservas"
          className="bg-white rounded-xs shadow-elevation-2 p-lg flex items-center justify-between hover:shadow-elevation-3 transition-shadow"
        >
          <div className="flex items-center gap-md">
            <span className="material-icons text-[32px] text-primary">receipt_long</span>
            <div>
              <p className="font-exo font-bold text-heading-xs text-neutral-text">Minhas reservas</p>
              <p className="font-inter text-body-sm text-neutral-details">Veja o histórico de todas as suas locações</p>
            </div>
          </div>
          <span className="material-icons text-neutral-details">chevron_right</span>
        </Link>

        {/* Profile form */}
        <section className="bg-white rounded-xs shadow-elevation-2 p-lg flex flex-col gap-lg">
          <h2 className="font-exo font-bold text-heading-sm text-neutral-text">Informações pessoais</h2>

          {/* Read-only email */}
          <div className="flex flex-col gap-xxs">
            <label className="font-exo font-bold text-heading-xs text-neutral-text">E-mail</label>
            <p className="font-inter text-body-md text-neutral-details bg-neutral-background px-md py-sm rounded-xs border border-neutral-divisor">
              {user?.email}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-md">
            <TextField
              label="Nome completo"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Seu nome completo"
            />

            <div className="flex flex-col md:flex-row gap-md">
              <TextField
                label="CPF"
                value={cpf}
                onChange={(e) => setCpf(formatCpf(e.target.value))}
                placeholder="000.000.000-00"
                className="flex-1"
              />
              <TextField
                label="Telefone"
                value={telefone}
                onChange={(e) => setTelefone(formatPhone(e.target.value))}
                placeholder="(00) 00000-0000"
                className="flex-1"
              />
            </div>

            <div className="flex flex-col gap-xs">
              <p className="font-exo font-bold text-heading-xs text-neutral-text">CNH</p>
              <div className="flex flex-col md:flex-row gap-md">
                <TextField
                  label="Número"
                  value={cnhNumero}
                  onChange={(e) => setCnhNumero(e.target.value)}
                  placeholder="Número da CNH"
                  className="flex-1"
                />
                <div className="flex flex-col gap-xxs flex-1">
                  <label className="font-exo font-bold text-heading-xs text-neutral-text">Validade</label>
                  <input
                    type="date"
                    value={cnhValidade}
                    onChange={(e) => setCnhValidade(e.target.value)}
                    className="font-inter text-body-md text-neutral-text bg-white border border-neutral-divisor rounded-xs px-md py-sm focus:outline-none focus:border-primary transition-colors"
                  />
                </div>
              </div>
            </div>

            {error && (
              <p className="font-inter text-body-sm text-feedback-error">{error}</p>
            )}
            {saved && (
              <p className="font-inter text-body-sm text-feedback-success flex items-center gap-xs">
                <span className="material-icons text-[16px]">check_circle</span>
                Perfil salvo com sucesso!
              </p>
            )}

            <div className="flex justify-end gap-md">
              <Button variant="ghost" type="button" onClick={() => navigate(-1 as never)}>
                Cancelar
              </Button>
              <Button variant="primary" type="submit" disabled={saving}>
                {saving ? 'Salvando…' : 'Salvar alterações'}
              </Button>
            </div>
          </form>
        </section>

      </main>

      <Footer />
    </div>
  )
}
