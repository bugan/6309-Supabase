import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { CarSearchBar } from '../components/CarSearchBar'
import { VehicleCard } from '../components/VehicleCard'
import { CategoryIcon, CATEGORY_ICONS } from '../components/CategoryIcon'
import { Filter } from '../components/ui/Filter'
import { useVeiculos } from '../hooks/useVeiculos'
import type { Veiculo } from '../types/veiculo'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function vehicleTitle(v: Veiculo) {
  const marca = v.marcas.nome
  return v.ano ? `${marca} ${v.modelo} ${v.ano}` : `${marca} ${v.modelo}`
}

function vehicleSubtitle(v: Veiculo) {
  const cat = v.categoria
    ? v.categoria.charAt(0).toUpperCase() + v.categoria.slice(1)
    : 'Sem categoria'
  const trans =
    v.transmissao === 'manual' ? 'Manual' :
    v.transmissao === 'cvt'    ? 'CVT'    :
    v.transmissao              ? 'Automático'
                               : 'Sem transmissão'
  return `${cat} — ${trans}`
}

// ─── Constants ────────────────────────────────────────────────────────────────

const FEATURE_FILTERS: Record<string, (v: Veiculo) => boolean> = {
  'ac':        (v) => v.ar_condicionado,
  'lock':      (v) => v.trava_eletrica,
  'electric':  (v) => v.eletrico,
  'abs':       (v) => v.freio_abs,
  'luggage-3': (v) => (v.capacidade_malas ?? 0) >= 3,
  'luggage-2': (v) => (v.capacidade_malas ?? 0) >= 2,
  'manual':    (v) => v.transmissao === 'manual',
  'steering':  (v) => v.direcao_hidraulica,
  'people-4':  (v) => (v.capacidade_passageiros ?? 0) >= 4,
  'people-5':  (v) => (v.capacidade_passageiros ?? 0) >= 5,
}

const CATEGORY_FILTER_OPTIONS = [
  { label: 'Todas as categorias', value: '' },
  { label: 'Hatch',   value: 'hatch'   },
  { label: 'SUV',     value: 'suv'     },
  { label: 'Sedan',   value: 'sedan'   },
  { label: 'Minivan', value: 'minivan' },
]

const SORT_OPTIONS = [
  { label: 'Menor preço', value: 'price-asc'  },
  { label: 'Maior preço', value: 'price-desc' },
]

// ─── Component ───────────────────────────────────────────────────────────────

export function HomePage() {
  const navigate = useNavigate()
  const [activeCategory, setActiveCategory]                 = useState('')
  const [selectedFilterCategory, setSelectedFilterCategory] = useState('')
  const [sortOrder, setSortOrder]                           = useState('')
  const [filtros, setFiltros] = useState<{
    dataRetirada?: string
    dataDevolucao?: string
    localidade?: string
  }>({})
  const [searchContext, setSearchContext] = useState<{
    location: string
    pickupDate: string
    pickupTime: string
    returnDate: string
    returnTime: string
  }>({ location: '', pickupDate: '', pickupTime: '', returnDate: '', returnTime: '' })

  const { veiculos, loading, error } = useVeiculos(filtros)

  function handleCategoryIconClick(value: string) {
    setActiveCategory((prev) => (prev === value ? '' : value))
  }

  function handleSearch(params: {
    location: string
    pickupDate: string
    pickupTime: string
    returnDate: string
    returnTime: string
  }) {
    setSearchContext(params)
    setFiltros({
      dataRetirada:  params.pickupDate || undefined,
      dataDevolucao: params.returnDate || undefined,
      localidade:    params.location   || undefined,
    })
  }

  const filteredVehicles = veiculos
    .filter((v) => selectedFilterCategory ? v.categoria === selectedFilterCategory : true)
    .filter((v) => activeCategory ? (FEATURE_FILTERS[activeCategory]?.(v) ?? true) : true)
    .sort((a, b) => {
      if (sortOrder === 'price-asc')  return a.preco_por_dia - b.preco_por_dia
      if (sortOrder === 'price-desc') return b.preco_por_dia - a.preco_por_dia
      return 0
    })

  return (
    <div className="min-h-screen flex flex-col bg-neutral-background">
      {/* ── Header ── */}
      <Header />

      {/* ── Search bar ── */}
      <CarSearchBar onSearch={handleSearch} />

      {/* ── Hero banner ── */}
      <section className="relative bg-secondary-dark overflow-hidden min-h-[380px] md:min-h-[460px] flex items-center">
        <div className="relative max-w-[1480px] mx-auto w-full px-md md:px-lg py-xl">
          <h1 className="font-exo font-bold text-heading-md md:text-[56px] lg:text-[76px] leading-[1.25] max-w-[600px]">
            <span className="text-primary">Encontre o carro ideal</span>
            <span className="text-white"> para todas as ocasiões</span>
          </h1>
        </div>
      </section>

      {/* ── Main content ── */}
      <main className="flex-1 max-w-[1480px] mx-auto w-full px-md md:px-lg py-xl flex flex-col gap-xl">

        {/* ── Category icons filter ── */}
        <section className="flex flex-col gap-md">
          <h2 className="font-exo font-bold text-heading-xs text-secondary">
            Filtrar por características
          </h2>
          <div className="flex flex-wrap gap-xs">
            {CATEGORY_ICONS.map((cat) => (
              <CategoryIcon
                key={cat.value}
                label={cat.label}
                icon={cat.icon}
                active={activeCategory === cat.value}
                onClick={() => handleCategoryIconClick(cat.value)}
              />
            ))}
          </div>
        </section>

        {/* ── Vehicles section ── */}
        <section className="flex flex-col gap-lg">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-md">
            <h2 className="font-exo font-bold text-heading-xs text-secondary">
              Veículos disponíveis
            </h2>
            <div className="flex gap-md flex-wrap">
              <Filter
                label="Selecione a categoria"
                options={CATEGORY_FILTER_OPTIONS}
                value={selectedFilterCategory}
                onChange={(val) => {
                  setSelectedFilterCategory(val)
                  setActiveCategory(val)
                }}
                className="w-[220px]"
              />
              <Filter
                label="Ordenar por"
                options={SORT_OPTIONS}
                value={sortOrder}
                onChange={setSortOrder}
                className="w-[180px]"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center items-center py-xl">
              <span className="material-icons text-[48px] text-neutral-details animate-spin">sync</span>
            </div>
          ) : error ? (
            <p className="font-inter text-body-md text-red-500 text-center py-xl">{error}</p>
          ) : filteredVehicles.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-lg">
              {filteredVehicles.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  size="lg"
                  title={vehicleTitle(vehicle)}
                  subtitle={vehicleSubtitle(vehicle)}
                  pricePerDay={vehicle.preco_por_dia}
                  imageUrl={vehicle.imagens_veiculo[0]?.url}
                  onDetailsClick={() => navigate(`/carros/${vehicle.id}`, { state: searchContext })}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-xl gap-md text-neutral-text">
              <span className="material-icons text-[64px] text-neutral-details">
                directions_car
              </span>
              <p className="font-inter text-body-lg">
                Nenhum veículo encontrado para essa categoria.
              </p>
            </div>
          )}
        </section>
      </main>

      {/* ── Footer ── */}
      <Footer />
    </div>
  )
}
