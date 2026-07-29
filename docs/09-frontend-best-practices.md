# Boas Práticas de Frontend — React + Vite + Tailwind CSS

**Versão:** 1.0  
**Data:** 2026-06-08  
**Aplicável a:** Hermex e projetos com stack React 18 + TypeScript + Vite + Tailwind CSS 3

---

## Índice

1. [Estrutura de Projeto](#1-estrutura-de-projeto)
2. [React — Componentes](#2-react--componentes)
3. [React — Estado e Efeitos](#3-react--estado-e-efeitos)
4. [React — Hooks Customizados](#4-react--hooks-customizados)
5. [TypeScript](#5-typescript)
6. [Tailwind CSS](#6-tailwind-css)
7. [Vite](#7-vite)
8. [Formulários e Validação](#8-formulários-e-validação)
9. [Comunicação com API](#9-comunicação-com-api)
10. [Acessibilidade (a11y)](#10-acessibilidade-a11y)
11. [Performance](#11-performance)
12. [Segurança](#12-segurança)
13. [Convenções de Nomenclatura](#13-convenções-de-nomenclatura)

---

## 1. Estrutura de Projeto

### ✅ Organizar por responsabilidade, não por tipo de arquivo

```
src/
├── components/        # Componentes reutilizáveis
│   └── ui/            # Primitivos de design system (Button, Input, etc.)
├── contexts/          # React Context (estado global leve)
├── hooks/             # Hooks customizados de lógica de negócio
├── lib/               # Clientes externos (supabase, axios, etc.)
├── pages/             # Componentes de rota (um arquivo por rota)
├── services/          # Funções de acesso a dados (sem estado React)
└── types/             # TypeScript interfaces e types por domínio
```

**Regra:** se um componente tem mais de ~150 linhas ou sub-componentes próprios, crie uma subpasta com o mesmo nome.

```
components/
└── CarSearchBar/
    ├── CarSearchBar.tsx    # Componente principal
    ├── LocationField.tsx   # Sub-componente exclusivo
    └── index.ts            # Re-exporta CarSearchBar (barrel)
```

### ✅ Usar barrel exports (`index.ts`) para componentes com subpasta

```ts
// components/CarSearchBar/index.ts
export { CarSearchBar } from './CarSearchBar'
```

Importação limpa nos consumidores:
```ts
import { CarSearchBar } from '@/components/CarSearchBar'
```

### ✅ Configurar path aliases no Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
})
```

```json
// tsconfig.app.json
{
  "compilerOptions": {
    "paths": { "@/*": ["./src/*"] }
  }
}
```

Evita importações relativas frágeis como `../../../components/Button`.

---

## 2. React — Componentes

### ✅ Preferir funções nomeadas a arrow functions para componentes

```tsx
// ✅ Correto — aparece com nome no DevTools e stack traces
export function VehicleCard({ veiculo, onViewDetails }: VehicleCardProps) {
  return <div>...</div>
}

// ❌ Evitar
export const VehicleCard = ({ veiculo }: VehicleCardProps) => <div>...</div>
```

### ✅ Definir props com interface nomeada, acima do componente

```tsx
interface VehicleCardProps {
  veiculo: Veiculo
  size?: 'lg' | 'sm'
  onViewDetails: (id: string) => void
}

export function VehicleCard({ veiculo, size = 'lg', onViewDetails }: VehicleCardProps) {
  // ...
}
```

### ✅ Componente = uma responsabilidade

Um componente não deve buscar dados, formatar, renderizar E gerenciar estado complexo ao mesmo tempo. Separe:

```
CarDetailPage         → orquestra estado, faz fetch, passa props
  └── ReservationForm → gerencia apenas o formulário
  └── ProtectionCard  → apenas renderiza um plano
  └── PriceCalculator → apenas calcula e exibe totais
```

### ✅ Evitar prop drilling além de 2 níveis

Se precisar passar dados por mais de 2 camadas, use Context ou eleve o estado.

```tsx
// ❌ Prop drilling excessivo
<Page user={user}>
  <Section user={user}>
    <Card user={user}>
      <Avatar name={user.name} />
    </Card>
  </Section>
</Page>

// ✅ Contexto para dados globais
const { user } = useAuth()
```

### ✅ Chaves (`key`) sempre estáveis e únicas em listas

```tsx
// ✅ ID do banco — estável
{veiculos.map((v) => <VehicleCard key={v.id} veiculo={v} />)}

// ❌ Index — instável se a lista muda de ordem ou tamanho
{veiculos.map((v, i) => <VehicleCard key={i} veiculo={v} />)}
```

### ✅ Extrair JSX condicional complexo para variáveis ou sub-componentes

```tsx
// ✅ Legível
function ReservationStatus({ status }: { status: string }) {
  if (status === 'pending') return <PendingBadge />
  if (status === 'success') return <SuccessBadge />
  return <ErrorBadge />
}

// ❌ Ternários aninhados no JSX
{status === 'pending' ? <PendingBadge /> : status === 'success' ? <SuccessBadge /> : <ErrorBadge />}
```

---

## 3. React — Estado e Efeitos

### ✅ Manter estado no nível mais baixo possível

Só eleve o estado quando dois componentes irmãos realmente precisam compartilhá-lo.

### ✅ Derivar valores em vez de sincronizar estado

```tsx
// ❌ Estado derivado desnecessário
const [totalDays, setTotalDays] = useState(0)
useEffect(() => {
  setTotalDays(calcDays(start, end))
}, [start, end])

// ✅ Variável derivada diretamente no render
const totalDays = calcDays(start, end)
```

### ✅ Nunca colocar objetos ou arrays literais em dependências de useEffect sem memoizar

```tsx
// ❌ Re-executa em todo render porque {} !== {}
useEffect(() => { fetch(filtros) }, [{ data: '2026-07-01' }])

// ✅ Dependências primitivas ou memoizadas
const filtrosKey = JSON.stringify(filtros)
useEffect(() => { fetch(filtros) }, [filtrosKey])
```

### ✅ Cancelar efeitos assíncronos ao desmontar

```ts
useEffect(() => {
  let cancelled = false

  fetchVeiculos().then((data) => {
    if (!cancelled) setVeiculos(data)
  })

  return () => { cancelled = true }
}, [filtros])
```

### ✅ Usar `useCallback` apenas para funções passadas como props a componentes memoizados

Não use `useCallback` em todo lugar — tem custo. Use apenas quando:
- A função é dependência de `useEffect`
- A função é passada para componente envolvido em `React.memo`

### ✅ Preferir `useState` com updater function para estado baseado no anterior

```tsx
// ✅ Seguro com batching e atualizações concorrentes
setCount((prev) => prev + 1)

// ❌ Pode ler valor desatualizado
setCount(count + 1)
```

---

## 4. React — Hooks Customizados

### ✅ Um hook = uma responsabilidade de negócio

```
useReserveCar   → todo o ciclo de vida de uma reserva
useVeiculos     → busca de veículos com filtros
useAuth         → estado de autenticação
```

### ✅ Retornar objetos nomeados, não tuplas

```ts
// ✅ Extensível sem quebrar código consumidor
return { veiculos, loading, error }

// ❌ Difícil de estender, precisa memorizar posição
return [veiculos, loading, error]
```

### ✅ Prefixar sempre com `use`

Garante que o ESLint e React identifiquem corretamente como hook e apliquem as regras de hooks.

### ✅ Hooks de serviço não devem renderizar nada

Hooks retornam estado e funções — nunca JSX.

---

## 5. TypeScript

### ✅ Sem `any` — use `unknown` quando o tipo é realmente desconhecido

```ts
// ❌
function parseResponse(data: any) { ... }

// ✅ Força narrowing antes de usar
function parseResponse(data: unknown) {
  if (typeof data === 'object' && data !== null && 'id' in data) { ... }
}
```

### ✅ Preferir `interface` para shapes de objetos, `type` para unions e aliases

```ts
// Shapes de dados → interface
interface Veiculo { id: string; modelo: string }

// Unions e aliases → type
type ReserveCarStatus = 'idle' | 'submitting' | 'success' | 'error'
type VeiculoId = string
```

### ✅ Nunca suprimir erros com `as` sem motivo justificado

```ts
// ❌ Bypassa o sistema de tipos
const veiculo = data as Veiculo

// ✅ Valide antes ou use type guard
function isVeiculo(data: unknown): data is Veiculo {
  return typeof data === 'object' && data !== null && 'id' in data
}
```

### ✅ Tipar as props de eventos do React explicitamente

```tsx
// ✅
function handleChange(e: React.ChangeEvent<HTMLInputElement>) { ... }
function handleSubmit(e: React.FormEvent<HTMLFormElement>) { ... }
function handleClick(e: React.MouseEvent<HTMLButtonElement>) { ... }
```

### ✅ Usar `satisfies` para validar objetos literais sem perder o tipo inferido

```ts
const TIER_BY_NAME = {
  'Básica': 'basic',
  'Padrão': 'standard',
  'Avançada': 'advanced',
} satisfies Record<string, ProtectionTier>
```

---

## 6. Tailwind CSS

### ✅ Não usar classes inline além do limite de legibilidade

Se uma tag acumular mais de ~6–8 classes utilitárias de layout/estado, extraia para um componente ou use `cn()`.

```tsx
// ❌ Difícil de ler e manter
<button className="bg-primary hover:bg-primary-dark text-white font-exo font-bold px-lg py-xs rounded-xs focus:outline-none focus:ring-2 focus:ring-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200 text-body-md">

// ✅ Extraído como componente Button com variantes
<Button variant="primary" size="md">Reservar</Button>
```

### ✅ Usar a função `cn()` (clsx + tailwind-merge) para classes condicionais

```ts
// lib/utils.ts
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

```tsx
// ✅ Limpo e sem conflitos de classes
<div className={cn(
  'rounded-xs border px-sm py-xs',
  isActive && 'bg-primary text-white',
  hasError && 'border-feedback-negative',
)}>
```

### ✅ Nunca concatenar strings de classe dinamicamente

```tsx
// ❌ Tailwind não consegue detectar essas classes — serão purgadas no build
const color = 'primary'
<div className={`bg-${color}`}>   // bg-primary será removido do CSS!

// ✅ Usar objetos completos
const classMap = { primary: 'bg-primary', secondary: 'bg-secondary' }
<div className={classMap[color]}>
```

### ✅ Definir tokens de design no `tailwind.config.ts`, nunca hardcodar valores

```ts
// ✅ No config
colors: { primary: { DEFAULT: '#F29849' } }

// ✅ No componente
<div className="bg-primary">

// ❌ Valor hardcodado — foge do design system
<div style={{ backgroundColor: '#F29849' }}>
```

### ✅ Usar `@apply` com moderação e apenas em arquivos CSS globais

`@apply` é útil para componentes HTML nativos que não passam por React (ex: `prose`, estilos globais de `body`). Dentro de componentes React, prefira o `cn()`.

### ✅ Manter a ordem das classes consistente

Ordem sugerida: posicionamento → display/flex → tamanho → espaçamento → cor → tipografia → borda → sombra → estado/interatividade.

```tsx
<div className="absolute flex flex-col w-full max-w-sm p-md bg-white text-neutral-text rounded-modal shadow-elevation-1 hover:shadow-elevation-2 transition-shadow">
```

---

## 7. Vite

### ✅ Usar variáveis de ambiente apenas com prefixo `VITE_`

```env
# .env.local
VITE_SUPABASE_URL=https://...
VITE_SUPABASE_ANON_KEY=abc123

# Nunca expor no cliente:
SUPABASE_SERVICE_ROLE_KEY=secret   # sem VITE_ → não vai para o bundle
```

Acesso no código:
```ts
const url = import.meta.env.VITE_SUPABASE_URL
```

### ✅ Nunca commitar `.env.local` — commitar apenas `.env.example`

```bash
# .gitignore
.env.local
.env.*.local
```

```env
# .env.example (comitado no repo)
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

### ✅ Usar lazy loading para rotas grandes

```tsx
// App.tsx
import { lazy, Suspense } from 'react'

const CarDetailPage = lazy(() => import('@/pages/CarDetailPage'))
const MyReservationsPage = lazy(() => import('@/pages/MyReservationsPage'))

// No router:
<Suspense fallback={<PageSkeleton />}>
  <Routes>
    <Route path="/carros/:id" element={<CarDetailPage />} />
  </Routes>
</Suspense>
```

Reduz o bundle inicial carregando páginas apenas quando necessário.

### ✅ Verificar o bundle com `rollup-plugin-visualizer`

```ts
// vite.config.ts
import { visualizer } from 'rollup-plugin-visualizer'

export default defineConfig({
  plugins: [react(), visualizer({ open: true })],
})
```

Roda `npm run build` e abre uma visualização do tamanho de cada módulo.

---

## 8. Formulários e Validação

### ✅ Validar no cliente E no servidor

Validação cliente = UX rápida. Validação servidor = segurança. Nunca apenas uma das duas.

### ✅ Mostrar erros no campo, não só em alertas globais

```tsx
<TextField
  label="CPF"
  value={cpf}
  onChange={handleCpfChange}
  error={errors.cpf}       // Exibe mensagem abaixo do campo
  aria-invalid={!!errors.cpf}
/>
```

### ✅ Usar `aria-invalid` e `aria-describedby` para acessibilidade

```tsx
<input
  aria-invalid={!!error}
  aria-describedby={error ? `${id}-error` : undefined}
/>
{error && <span id={`${id}-error`} role="alert">{error}</span>}
```

### ✅ Desabilitar o botão de submit durante o envio

```tsx
<Button
  type="submit"
  disabled={status === 'submitting'}
>
  {status === 'submitting' ? 'Aguarde...' : 'Reservar'}
</Button>
```

### ✅ Implementar idempotência em ações críticas

Para ações como reservas e pagamentos: gere um `Idempotency-Key` único antes do submit e persista-o em `sessionStorage`. Reutilize-o em retentativas para evitar duplicação.

---

## 9. Comunicação com API

### ✅ Centralizar chamadas de API em `services/`

Componentes e hooks não chamam `fetch` ou `supabase` diretamente — delegam para funções de serviço.

```ts
// ✅ Hook usa serviço
function useVeiculos(filtros) {
  useEffect(() => {
    fetchVeiculos(filtros).then(setVeiculos)  // serviço
  }, [...])
}

// ❌ Lógica de fetch direto no componente
useEffect(() => {
  supabase.from('veiculos').select('*').then(...)
}, [])
```

### ✅ Tipagem forte das respostas de API

```ts
const { data, error } = await supabase
  .from('veiculos')
  .select('*')
  .returns<Veiculo[]>()
```

### ✅ Tratar todos os estados: loading, error, empty, data

```tsx
if (loading) return <Spinner />
if (error) return <ErrorMessage message={error} />
if (veiculos.length === 0) return <EmptyState />
return <VehicleGrid veiculos={veiculos} />
```

### ✅ Não expor detalhes de erro técnico ao usuário

```ts
// ❌ "duplicate key value violates unique constraint \"locacoes_pkey\""
// ✅ "Não foi possível criar a reserva. Tente novamente."

const USER_MESSAGES: Record<ReserveCarErrorCode, string> = {
  CAR_UNAVAILABLE: 'Este veículo não está disponível para o período selecionado.',
  UNAUTHORIZED: 'Sua sessão expirou. Faça login novamente.',
  SERVER_ERROR: 'Ocorreu um erro inesperado. Tente novamente em instantes.',
  // ...
}
```

---

## 10. Acessibilidade (a11y)

### ✅ Todo elemento interativo deve ser focável via teclado

Botões: `<button>`. Links de navegação: `<a href>`. Nunca `<div onClick>`.

### ✅ Imagens precisam de `alt` descritivo

```tsx
// ✅ Imagem informativa
<img src={imagem.url} alt={`${veiculo.modelo} ${veiculo.ano}`} />

// ✅ Imagem decorativa
<img src={divider.svg} alt="" role="presentation" />
```

### ✅ Usar elementos semânticos HTML5

```html
<header>, <nav>, <main>, <section>, <article>, <footer>
```

Em vez de `<div>` para tudo.

### ✅ Cores não devem ser o único indicador de estado

```tsx
// ❌ Apenas cor indica erro
<input className="border-red-500" />

// ✅ Ícone + texto + cor
<input className="border-feedback-negative" aria-invalid="true" />
<span className="text-feedback-negative flex items-center gap-xs">
  <span className="material-icons text-body-sm">error</span>
  CPF inválido
</span>
```

### ✅ Breadcrumbs e modais precisam de atributos ARIA

```tsx
// Breadcrumb
<nav aria-label="Navegação estrutural">

// Modal
<div role="dialog" aria-modal="true" aria-labelledby="modal-title">
```

---

## 11. Performance

### ✅ Memoizar apenas quando há problema real de performance

`React.memo`, `useMemo` e `useCallback` têm custo. Use o React DevTools Profiler para identificar re-renders desnecessários antes de otimizar.

### ✅ Imagens sempre com dimensões e lazy loading

```tsx
<img
  src={imagem.url}
  alt={veiculo.modelo}
  width={320}
  height={160}
  loading="lazy"
  decoding="async"
/>
```

### ✅ Evitar cálculos pesados no render — usar `useMemo`

```tsx
// ✅ Recalcula apenas quando start/end mudam
const totalPrice = useMemo(
  () => calcTotalPrice(start, end, pricePerDay),
  [start, end, pricePerDay]
)
```

### ✅ Listas grandes: considerar virtualização

Para listas com 100+ itens, usar `@tanstack/react-virtual` ou `react-window` para renderizar apenas os itens visíveis.

### ✅ Prefetch de dados em hover para rotas frequentes

```tsx
<Link
  to={`/carros/${id}`}
  onMouseEnter={() => prefetchVeiculo(id)}   // carrega antes do clique
>
  Ver detalhes
</Link>
```

---

## 12. Segurança

### ✅ Nunca construir HTML com interpolação de strings (XSS)

```tsx
// ❌ Vulnerável a XSS
<div dangerouslySetInnerHTML={{ __html: userInput }} />

// ✅ React escapa automaticamente quando você passa strings como children
<div>{userInput}</div>
```

### ✅ Nunca armazenar tokens de autenticação em `localStorage`

`localStorage` é acessível por qualquer script na página. Use cookies HttpOnly (gerenciado pelo Supabase Auth) ou `sessionStorage` para dados temporários de sessão.

### ✅ Validar no servidor tudo que vem do cliente

Formulários do frontend podem ser contornados. A Edge Function e o banco de dados devem ser as fontes de verdade para validação.

### ✅ Não logar dados sensíveis no console em produção

```ts
// Usar variável de ambiente para controlar logs
if (import.meta.env.DEV) {
  console.log('Debug:', payload)
}
```

### ✅ Content Security Policy (CSP)

Configurar headers CSP no servidor de hospedagem para limitar origens de scripts, estilos e imagens.

---

## 13. Convenções de Nomenclatura

| Tipo | Convenção | Exemplo |
|---|---|---|
| Componentes React | PascalCase | `VehicleCard`, `ReservationForm` |
| Arquivos de componente | PascalCase.tsx | `VehicleCard.tsx` |
| Hooks customizados | camelCase com prefixo `use` | `useReserveCar.ts` |
| Funções de serviço | camelCase | `fetchVeiculos`, `upsertCliente` |
| Tipos e interfaces | PascalCase | `Veiculo`, `ReserveCarRequest` |
| Variáveis e funções | camelCase | `totalDays`, `handleSubmit` |
| Constantes | SCREAMING_SNAKE_CASE | `ITEMS_PER_PAGE`, `MAX_IMAGES` |
| CSS classes (Tailwind) | kebab-case (padrão Tailwind) | `bg-primary`, `text-body-md` |
| Variáveis de ambiente | SCREAMING_SNAKE_CASE com prefixo | `VITE_SUPABASE_URL` |
| Pastas | kebab-case | `car-search-bar/` ou PascalCase para componentes |

### Prefixos de handlers de evento

```ts
handle + Substantivo + Verbo (opcional)
  handleSubmit
  handleFormSubmit
  handleFilterChange
  handleCardClick
```

### Prefixos booleanos

```ts
is + Adjetivo   →  isLoading, isSelected, isVisible
has + Substantivo →  hasError, hasMore
can + Verbo     →  canRetry, canSubmit
```

---

## Resumo — Regras Inegociáveis

| # | Regra |
|---|---|
| 1 | **TypeScript estrito** — sem `any`, sem `as` injustificado |
| 2 | **Um componente, uma responsabilidade** |
| 3 | **Nunca concatenar classes Tailwind dinamicamente** (`bg-${color}`) |
| 4 | **Variáveis sensíveis nunca com prefixo `VITE_`** |
| 5 | **Chamadas de API apenas em `services/`** — nunca diretamente em componentes |
| 6 | **Tratar loading, error, empty e data** em todo fetch |
| 7 | **Idempotência obrigatória** para ações destrutivas ou financeiras |
| 8 | **Cancelar efeitos assíncronos** no cleanup do `useEffect` |
| 9 | **Elementos interativos nativos** (`<button>`, `<a>`) — nunca `<div onClick>` |
| 10 | **Chaves estáveis** em listas — nunca usar index como `key` |
