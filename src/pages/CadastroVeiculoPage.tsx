import { useState, useEffect, useRef, FormEvent, ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { TextField } from '../components/ui/TextField'
import { Button } from '../components/ui/Button'
import { supabase } from '../lib/supabase'
import logoSrc from '../assets/logo.svg'

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface MarcaOption {
  id: string
  nome: string
}

// ─── Constantes ───────────────────────────────────────────────────────────────

const CATEGORIAS = ['Econômico', 'Executivo', 'SUV', 'Pickup', 'Van', 'Esportivo', 'Elétrico']
const TRANSMISSOES = ['Manual', 'Automático', 'CVT']
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string
const EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/cadastrar-veiculo`
const MAX_IMAGES = 6

// ─── Componente auxiliar: Select ──────────────────────────────────────────────

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = 'Selecione…',
  error,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  placeholder?: string
  error?: string
}) {
  return (
    <div className="flex flex-col gap-xxs">
      <label className="font-inter text-body-md text-neutral-text">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full border rounded-xs px-md py-sm font-inter text-body-md text-neutral-text outline-none transition-all duration-150 bg-white
          ${error ? 'border-feedback-negative' : 'border-neutral-text hover:border-primary focus:border-primary'}`}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <span className="font-inter text-body-sm text-feedback-negative">{error}</span>}
    </div>
  )
}

// ─── Componente auxiliar: Checkbox ────────────────────────────────────────────

function CheckboxField({
  label,
  checked,
  onChange,
  icon,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  icon: string
}) {
  return (
    <label className="flex items-center gap-sm cursor-pointer select-none group">
      <span
        className={`w-5 h-5 flex items-center justify-center rounded border-2 transition-colors
          ${checked ? 'bg-primary border-primary' : 'border-neutral-text group-hover:border-primary'}`}
      >
        {checked && <span className="material-icons text-white text-[14px]">check</span>}
      </span>
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="material-icons text-[20px] text-neutral-text">{icon}</span>
      <span className="font-inter text-body-md text-neutral-text">{label}</span>
    </label>
  )
}

// ─── Componente auxiliar: Seção ───────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-md">
      <h2 className="font-exo font-bold text-heading-xs text-secondary border-b border-neutral-divisor pb-xs">
        {title}
      </h2>
      {children}
    </section>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────

export function CadastroVeiculoPage() {
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Estado: marcas disponíveis
  const [marcas, setMarcas] = useState<MarcaOption[]>([])
  const [marcasLoading, setMarcasLoading] = useState(true)

  // Estado: campos do formulário
  const [modelo, setModelo] = useState('')
  const [marcaId, setMarcaId] = useState('')
  const [novaMarca, setNovaMarca] = useState('')
  const [usarNovaMarca, setUsarNovaMarca] = useState(false)
  const [ano, setAno] = useState('')
  const [categoria, setCategoria] = useState('')
  const [transmissao, setTransmissao] = useState('')
  const [precoPorDia, setPrecoPorDia] = useState('')
  const [placa, setPlaca] = useState('')
  const [cor, setCor] = useState('')
  const [capacidadePassageiros, setCapacidadePassageiros] = useState('')
  const [capacidadeMalas, setCapacidadeMalas] = useState('')
  const [arCondicionado, setArCondicionado] = useState(false)
  const [travaEletrica, setTravaEletrica] = useState(false)
  const [freioAbs, setFreioAbs] = useState(false)
  const [direcaoHidraulica, setDirecaoHidraulica] = useState(false)
  const [eletrico, setEletrico] = useState(false)
  const [imagens, setImagens] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])

  // Estado: envio
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [successId, setSuccessId] = useState<string | null>(null)

  // ── Buscar marcas ────────────────────────────────────────────────────────
  useEffect(() => {
    async function fetchMarcas() {
      const { data } = await supabase.from('marcas').select('id, nome').order('nome')
      setMarcas(data ?? [])
      setMarcasLoading(false)
    }
    fetchMarcas()
  }, [])

  // ── Limpeza dos object URLs de preview ──────────────────────────────────
  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [previews])

  // ── Seleção de imagens ───────────────────────────────────────────────────
  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    const remaining = MAX_IMAGES - imagens.length
    const toAdd = files.slice(0, remaining)

    const newPreviews = toAdd.map((f) => URL.createObjectURL(f))
    setImagens((prev) => [...prev, ...toAdd])
    setPreviews((prev) => [...prev, ...newPreviews])

    // Limpa o input para permitir re-seleção do mesmo arquivo
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function removeImagem(index: number) {
    URL.revokeObjectURL(previews[index])
    setImagens((prev) => prev.filter((_, i) => i !== index))
    setPreviews((prev) => prev.filter((_, i) => i !== index))
  }

  // ── Envio do formulário ──────────────────────────────────────────────────
  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')

    if (!modelo.trim()) return setError('O modelo do veículo é obrigatório.')
    if (!usarNovaMarca && !marcaId) return setError('Selecione ou informe a marca.')
    if (usarNovaMarca && !novaMarca.trim()) return setError('Informe o nome da nova marca.')
    if (!precoPorDia || Number(precoPorDia) <= 0)
      return setError('Informe um preço por dia válido.')

    setLoading(true)

    const fd = new FormData()
    fd.append('modelo', modelo.trim())
    fd.append(usarNovaMarca ? 'nova_marca' : 'marca_id', usarNovaMarca ? novaMarca.trim() : marcaId)
    if (ano) fd.append('ano', ano)
    if (categoria) fd.append('categoria', categoria)
    if (transmissao) fd.append('transmissao', transmissao)
    fd.append('preco_por_dia', precoPorDia)
    if (placa) fd.append('placa', placa.trim())
    if (cor) fd.append('cor', cor.trim())
    if (capacidadePassageiros) fd.append('capacidade_passageiros', capacidadePassageiros)
    if (capacidadeMalas) fd.append('capacidade_malas', capacidadeMalas)
    fd.append('ar_condicionado', String(arCondicionado))
    fd.append('trava_eletrica', String(travaEletrica))
    fd.append('freio_abs', String(freioAbs))
    fd.append('direcao_hidraulica', String(direcaoHidraulica))
    fd.append('eletrico', String(eletrico))
    imagens.forEach((img) => fd.append('imagens', img))

    try {
      const res = await fetch(EDGE_FUNCTION_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
        body: fd,
      })

      const json = await res.json()

      if (!res.ok) {
        throw new Error(json.error ?? 'Erro ao cadastrar veículo.')
      }

      setSuccessId(json.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  // ── Tela de sucesso ──────────────────────────────────────────────────────
  if (successId) {
    return (
      <div className="min-h-screen bg-neutral-background flex flex-col">
        <PageHeader onBack={() => navigate('/')} />
        <main className="flex-1 flex items-center justify-center px-md py-xl">
          <div className="bg-white rounded-modal shadow-elevation-2 w-full max-w-[480px] p-xl flex flex-col items-center gap-lg text-center">
            <span className="material-icons text-[72px] text-feedback-positive">check_circle</span>
            <h2 className="font-exo font-bold text-heading-xs text-secondary">
              Veículo cadastrado com sucesso!
            </h2>
            <p className="font-inter text-body-md text-neutral-text">
              O veículo foi salvo no sistema e suas imagens foram enviadas para o armazenamento.
            </p>
            <div className="flex flex-col gap-sm w-full">
              <Button
                variant="primary"
                className="w-full"
                onClick={() => navigate(`/carros/${successId}`)}
              >
                Ver veículo
              </Button>
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setSuccessId(null)
                  setModelo('')
                  setMarcaId('')
                  setNovaMarca('')
                  setUsarNovaMarca(false)
                  setAno('')
                  setCategoria('')
                  setTransmissao('')
                  setPrecoPorDia('')
                  setPlaca('')
                  setCor('')
                  setCapacidadePassageiros('')
                  setCapacidadeMalas('')
                  setArCondicionado(false)
                  setTravaEletrica(false)
                  setFreioAbs(false)
                  setDirecaoHidraulica(false)
                  setEletrico(false)
                  setImagens([])
                  setPreviews([])
                  setError('')
                }}
              >
                Cadastrar outro veículo
              </Button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // ── Formulário ───────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-neutral-background flex flex-col">
      <PageHeader onBack={() => navigate(-1 as never)} />

      <main className="flex-1 flex justify-center px-md py-xl">
        <div className="bg-white rounded-modal shadow-elevation-2 w-full max-w-[720px] p-xl flex flex-col gap-xl">
          {/* Título */}
          <div>
            <h1 className="font-exo font-bold text-heading-sm text-secondary">
              Cadastrar Veículo
            </h1>
            <p className="font-inter text-body-md text-neutral-text mt-xxs">
              Preencha os dados do veículo. Apenas Modelo, Marca e Preço são obrigatórios.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-xl" noValidate>
            {/* ── Dados principais ── */}
            <Section title="Dados do Veículo">
              <TextField
                label="Modelo *"
                type="text"
                placeholder="Ex: Onix 1.0 Turbo"
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
              />

              {/* Marca */}
              <div className="flex flex-col gap-xs">
                {!usarNovaMarca ? (
                  <SelectField
                    label="Marca *"
                    value={marcaId}
                    onChange={setMarcaId}
                    options={
                      marcasLoading
                        ? [{ value: '', label: 'Carregando marcas…' }]
                        : marcas.map((m) => ({ value: m.id, label: m.nome }))
                    }
                    placeholder="Selecione a marca"
                  />
                ) : (
                  <TextField
                    label="Nova marca *"
                    type="text"
                    placeholder="Ex: Chevrolet"
                    value={novaMarca}
                    onChange={(e) => setNovaMarca(e.target.value)}
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setUsarNovaMarca((v) => !v)
                    setMarcaId('')
                    setNovaMarca('')
                  }}
                  className="font-inter text-body-sm text-primary hover:underline text-left"
                >
                  {usarNovaMarca ? '← Selecionar marca existente' : '+ Adicionar nova marca'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-md">
                <TextField
                  label="Ano"
                  type="number"
                  placeholder="Ex: 2024"
                  value={ano}
                  onChange={(e) => setAno(e.target.value)}
                  min={1900}
                  max={new Date().getFullYear() + 1}
                />
                <TextField
                  label="Cor"
                  type="text"
                  placeholder="Ex: Branco"
                  value={cor}
                  onChange={(e) => setCor(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-md">
                <SelectField
                  label="Categoria"
                  value={categoria}
                  onChange={setCategoria}
                  options={CATEGORIAS.map((c) => ({ value: c, label: c }))}
                  placeholder="Selecione a categoria"
                />
                <SelectField
                  label="Transmissão"
                  value={transmissao}
                  onChange={setTransmissao}
                  options={TRANSMISSOES.map((t) => ({ value: t, label: t }))}
                  placeholder="Selecione a transmissão"
                />
              </div>

              <div className="grid grid-cols-2 gap-md">
                <TextField
                  label="Placa"
                  type="text"
                  placeholder="Ex: ABC-1D23"
                  value={placa}
                  onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                  maxLength={8}
                />
                <TextField
                  label="Preço por dia (R$) *"
                  type="number"
                  placeholder="Ex: 150.00"
                  value={precoPorDia}
                  onChange={(e) => setPrecoPorDia(e.target.value)}
                  min={0}
                  step={0.01}
                />
              </div>
            </Section>

            {/* ── Capacidade ── */}
            <Section title="Capacidade">
              <div className="grid grid-cols-2 gap-md">
                <TextField
                  label="Passageiros"
                  type="number"
                  placeholder="Ex: 5"
                  value={capacidadePassageiros}
                  onChange={(e) => setCapacidadePassageiros(e.target.value)}
                  min={1}
                  max={99}
                />
                <TextField
                  label="Malas"
                  type="number"
                  placeholder="Ex: 2"
                  value={capacidadeMalas}
                  onChange={(e) => setCapacidadeMalas(e.target.value)}
                  min={0}
                  max={99}
                />
              </div>
            </Section>

            {/* ── Recursos ── */}
            <Section title="Recursos">
              <div className="grid grid-cols-2 gap-md">
                <CheckboxField
                  label="Ar-condicionado"
                  checked={arCondicionado}
                  onChange={setArCondicionado}
                  icon="ac_unit"
                />
                <CheckboxField
                  label="Trava elétrica"
                  checked={travaEletrica}
                  onChange={setTravaEletrica}
                  icon="lock"
                />
                <CheckboxField
                  label="Freio ABS"
                  checked={freioAbs}
                  onChange={setFreioAbs}
                  icon="speed"
                />
                <CheckboxField
                  label="Direção hidráulica"
                  checked={direcaoHidraulica}
                  onChange={setDirecaoHidraulica}
                  icon="settings"
                />
                <CheckboxField
                  label="Elétrico"
                  checked={eletrico}
                  onChange={setEletrico}
                  icon="electric_bolt"
                />
              </div>
            </Section>

            {/* ── Imagens ── */}
            <Section title={`Imagens (máx. ${MAX_IMAGES})`}>
              {/* Grade de previews */}
              {previews.length > 0 && (
                <div className="grid grid-cols-3 gap-sm">
                  {previews.map((src, i) => (
                    <div key={i} className="relative aspect-[4/3] rounded-xs overflow-hidden group">
                      <img
                        src={src}
                        alt={`Imagem ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeImagem(i)}
                        className="absolute top-xs right-xs bg-feedback-negative text-white rounded-full w-6 h-6 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <span className="material-icons text-[14px]">close</span>
                      </button>
                      {i === 0 && (
                        <span className="absolute bottom-xs left-xs bg-primary text-white font-inter text-body-sm px-xs py-xxs rounded-xxs">
                          Principal
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Botão de adicionar */}
              {imagens.length < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-xs border-2 border-dashed border-neutral-text/40 rounded-xs py-lg hover:border-primary hover:bg-primary/5 transition-colors text-neutral-text hover:text-primary"
                >
                  <span className="material-icons text-[40px]">add_photo_alternate</span>
                  <span className="font-inter text-body-md">
                    {previews.length === 0
                      ? 'Clique para adicionar imagens'
                      : `Adicionar mais (${imagens.length}/${MAX_IMAGES})`}
                  </span>
                  <span className="font-inter text-body-sm text-neutral-text/60">
                    JPG, PNG ou WebP — máx. 10 MB cada
                  </span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={handleImageChange}
              />
            </Section>

            {/* ── Erro global e botão ── */}
            {error && (
              <div className="flex items-start gap-sm p-md bg-feedback-negative/10 rounded-xs border border-feedback-negative/30">
                <span className="material-icons text-feedback-negative text-[20px] mt-px">
                  error_outline
                </span>
                <p className="font-inter text-body-md text-feedback-negative">{error}</p>
              </div>
            )}

            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <span className="material-icons animate-spin text-[20px]">refresh</span>
                  Cadastrando…
                </>
              ) : (
                'Cadastrar Veículo'
              )}
            </Button>
          </form>
        </div>
      </main>
    </div>
  )
}

// ─── Header reutilizável ──────────────────────────────────────────────────────

function PageHeader({ onBack }: { onBack: () => void }) {
  return (
    <header className="bg-white shadow-elevation-1 px-md py-md flex items-center justify-between">
      <a href="/">
        <img src={logoSrc} alt="Hermex Locadora" className="h-[52px] w-auto" />
      </a>
      <button
        onClick={onBack}
        className="flex items-center gap-xs font-inter text-body-md text-neutral-text hover:text-primary transition-colors cursor-pointer"
      >
        <span className="material-icons text-[20px]">arrow_back</span>
        Voltar ao site
      </button>
    </header>
  )
}
