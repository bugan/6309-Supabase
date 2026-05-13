import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { Footer } from '../components/Footer'
import { CarSearchBar } from '../components/CarSearchBar'
import { VehicleCard } from '../components/VehicleCard'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { CategoryIcon, CATEGORY_ICONS } from '../components/CategoryIcon'
import { Filter } from '../components/ui/Filter'
import { Button } from '../components/ui/Button'
import { useVeiculos } from '../hooks/useVeiculos'
import type { Veiculo } from '../types/veiculo'

// ── Helpers ───────────────────────────────────────────────────────────────────

function vehicleTitle(v: Veiculo) {
  const marca = v.marcas.nome
  return v.ano ? `${marca} ${v.modelo} ${v.ano}` : `${marca} ${v.modelo}`
}

function vehicleSubtitle(v: Veiculo) {
  const cat = v.categoria.charAt(0).toUpperCase() + v.categoria.slice(1)
  const trans =
    v.transmissao === 'manual' ? 'Manual' :
    v.transmissao === 'cvt'    ? 'CVT'    :
                                 'Automático'
  return `${cat} — ${trans}`
}

// ── Constants ─────────────────────────────────────────────────────────────────

const SORT_OPTIONS = [
  { label: 'Menor preço',    value: 'price-asc'  },
  { label: 'Maior preço',    value: 'price-desc' },
  { label: 'Mais recentes',  value: 'newest'     },
  { label: 'Mais populares', value: 'popular'    },
]

const CATEGORY_OPTIONS = [
  { label: 'Todos',   value: ''       },
  { label: 'Hatch',   value: 'hatch'  },
  { label: 'SUV',     value: 'suv'    },
  { label: 'Sedan',   value: 'sedan'  },
  { label: 'Minivan', value: 'minivan'},
]

const CARS_PER_PAGE = 8

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SearchParams {
  location?: string
  pickupDate?: string
  pickupTime?: string
  returnDate?: string
  returnTime?: string
}

// ── Component ─────────────────────────────────────────────────────────────────

export function CarListingPage() {
  const navigate = useNavigate()
  const [sortBy, setSortBy]               = useState('price-asc')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [activeFeature, setActiveFeature] = useState('')
  const [visibleCount, setVisibleCount]   = useState(CARS_PER_PAGE)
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

  // Filter by category
  const filteredByCategory = categoryFilter
    ? veiculos.filter((v) => v.categoria === categoryFilter)
    : veiculos

  // Sort
  const sorted = [...filteredByCategory].sort((a, b) => {
    if (sortBy === 'price-asc')  return a.preco_por_dia - b.preco_por_dia
    if (sortBy === 'price-desc') return b.preco_por_dia - a.preco_por_dia
    return 0
  })

  const visible = sorted.slice(0, visibleCount)
  const hasMore = visibleCount < sorted.length

  function toggleFeature(value: string) {
    setActiveFeature((prev) => (prev === value ? '' : value))
  }

  function handleLoadMore() {
    setVisibleCount((c) => c + CARS_PER_PAGE)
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
    setVisibleCount(CARS_PER_PAGE)
  }

  return (
    <div className="min-h-screen flex flex-col bg-neutral-background">
      {/* Header */}
      <Header />

      {/* Search bar */}
      <CarSearchBar onSearch={handleSearch} />

      {/* Main content */}
      <main className="flex-1 max-w-[1480px] mx-auto w-full px-md md:px-lg py-xl flex flex-col gap-lg">

        {/* Breadcrumbs */}
        <Breadcrumbs
          items={[
            { label: 'Início', href: '/' },
            { label: 'Carros' },
          ]}
        />

        {/* Page title + result count */}
        <div className="flex flex-col gap-xs">
          <h1 className="font-exo font-bold text-heading-sm text-neutral-black">
            Veículos disponíveis
          </h1>
          {!loading && (
            <p className="font-inter text-body-md text-neutral-text">
              {sorted.length} {sorted.length === 1 ? 'veículo encontrado' : 'veículos encontrados'}
            </p>
          )}
        </div>

        {/* Feature category icons filter row */}
        <div className="flex flex-wrap gap-xs">
          {CATEGORY_ICONS.map((cat) => (
            <CategoryIcon
              key={cat.value}
              label={cat.label}
              icon={cat.icon}
              active={activeFeature === cat.value}
              onClick={() => toggleFeature(cat.value)}
            />
          ))}
        </div>

        {/* Filters bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-md border-b border-neutral-divisor pb-md">
          <p className="font-inter text-body-md text-neutral-text">
            Mostrando <span className="font-bold text-neutral-black">{visible.length}</span>{' '}
            de <span className="font-bold text-neutral-black">{sorted.length}</span> veículos
          </p>

          <div className="flex items-center gap-md flex-wrap">
            <Filter
              label="Categoria"
              options={CATEGORY_OPTIONS}
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(val)
                setVisibleCount(CARS_PER_PAGE)
              }}
              className="w-[180px]"
            />
            <Filter
              label="Ordenar por"
              options={SORT_OPTIONS}
              value={sortBy}
              onChange={setSortBy}
              className="w-[200px]"
            />
          </div>
        </div>

        {/* Vehicle grid */}
        {loading ? (
          <div className="flex justify-center items-center py-xl">
            <span className="material-icons text-[48px] text-neutral-details animate-spin">sync</span>
          </div>
        ) : error ? (
          <p className="font-inter text-body-md text-red-500 text-center py-xl">{error}</p>
        ) : visible.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-lg justify-items-center">
            {visible.map((vehicle) => (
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
          <div className="flex flex-col items-center justify-center py-[80px] gap-md">
            <span className="material-icons text-[64px] text-neutral-details">
              directions_car
            </span>
            <p className="font-inter text-body-lg text-neutral-text text-center">
              Nenhum veículo encontrado para os filtros selecionados.
            </p>
            <Button
              variant="ghost"
              onClick={() => {
                setCategoryFilter('')
                setActiveFeature('')
                setVisibleCount(CARS_PER_PAGE)
                setFiltros({})
              }}
            >
              Limpar filtros
            </Button>
          </div>
        )}

        {/* Load more */}
        {hasMore && !loading && (
          <div className="flex justify-center pt-md">
            <Button variant="secondary" onClick={handleLoadMore}>
              Ver mais veículos
            </Button>
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}
