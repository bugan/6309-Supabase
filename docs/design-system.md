# Design System — Hermex

## Framework
Tailwind CSS 3 com tema customizado em `tailwind.config.ts`.

---

## Paleta de Cores

| Token | Valor | Uso |
|---|---|---|
| `primary.DEFAULT` | `#F29849` | CTAs principais, destaques, ícones ativos |
| `primary.dark` | `#E28634` | Hover de botões primários |
| `primary.light` | `#FFDAB8` | Backgrounds de destaque suave |
| `secondary.DEFAULT` | `#1D2F40` | Header, Footer, botões secundários |
| `secondary.dark` | `#23384D` | Hover de elementos secondary |
| `secondary.light` | `#2E4B66` | Bordas, variantes secundárias |
| `neutral.background` | `#FBFBFB` | Background geral das páginas |
| `neutral.text` | `#444444` | Texto de corpo |
| `neutral.divisor` | `#F2F2F2` | Linhas divisórias |
| `neutral.details` | `#E7E7E7` | Bordas, detalhes sutis |
| `neutral.white` | `#FFFFFF` | Fundo de cards |
| `neutral.black` | `#000000` | Textos de alto contraste |
| `feedback.positive` | `#6EDC3B` | Status "Confirmada", sucesso |
| `feedback.negative` | `#FF3F48` | Erros, status "Cancelada" |
| `feedback.attention` | `#FFD400` | Status "Aguardando", atenção |

---

## Tipografia

| Token Tailwind | Tamanho | Line Height | Weight | Uso |
|---|---|---|---|---|
| `text-body-sm` | 13px | 1.2 | regular | Labels, legendas |
| `text-body-md` | 16px | 1.2 | regular | Corpo de texto |
| `text-body-lg` | 20px | 1.2 | regular | Texto de destaque |
| `text-heading-xs` | 25px | 1.25 | 700 | Títulos de cards |
| `text-heading-sm` | 31px | 1.25 | 700 | Títulos de seção |
| `text-heading-md` | 39px | 1.25 | 700 | Títulos principais |

**Famílias:**
- `font-exo` ("Exo 2") — headings, títulos, CTAs
- `font-inter` ("Inter") — corpo de texto, labels
- `font-icons` ("Material Icons") — ícones ligature

---

## Espaçamento

| Token | Valor | Uso típico |
|---|---|---|
| `xxs` | 4px | Gaps mínimos |
| `xs` | 8px | Padding interno de elementos pequenos |
| `sm` | 12px | Gaps entre elementos próximos |
| `md` | 16px | Padding de seções, gap padrão |
| `lg` | 32px | Espaço entre seções |
| `xl` | 40px | Padding de páginas, separações maiores |

---

## Sombras

| Token | Valor | Uso |
|---|---|---|
| `shadow-elevation-1` | `0 0 10px rgba(132,132,132,0.10)` | Cards e elementos levemente elevados |
| `shadow-elevation-2` | `0 0 20px rgba(132,132,132,0.20)` | Dropdowns, overlays |
| `shadow-elevation-3` | `0 0 30px rgba(132,132,132,0.25)` | Modais, elementos de maior destaque |

---

## Border Radius

| Token | Valor | Uso |
|---|---|---|
| `rounded-xs` | 4px | Inputs, badges |
| `rounded-modal` | 16px | Modais, cards grandes |

---

## Breakpoints Responsivos (Tailwind padrão)

| Prefixo | Min-width | Descrição |
|---|---|---|
| *(none)* | 0px | Mobile |
| `sm:` | 640px | Tablets pequenos |
| `md:` | 768px | Tablets |
| `lg:` | 1024px | Desktop |
| `xl:` | 1280px | Desktop largo |

---

## Layout Container

```html
<div class="max-w-[1480px] mx-auto px-md md:px-lg">
  <!-- conteúdo -->
</div>
```

---

## Grid de Veículos

```html
<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-md">
```

---

## Padrões de Componentes

### Card Padrão
```html
<div class="bg-neutral-white rounded-modal shadow-elevation-1 p-md">
```

### Input Padrão
```html
<input class="w-full border border-neutral-details rounded-xs px-sm py-xs
              focus:outline-none focus:ring-2 focus:ring-primary
              aria-invalid:border-feedback-negative">
```

### Botão Primário
```html
<button class="bg-primary hover:bg-primary-dark text-white
               font-exo font-bold px-lg py-xs rounded-xs
               focus:outline-none focus:ring-2 focus:ring-primary-dark
               disabled:opacity-50 disabled:cursor-not-allowed">
```

---

## Ícones
Utiliza **Material Icons** via CDN (font-based).  
Uso: `<span class="material-icons">nome_do_icone</span>`

Ícones principais do sistema:
- `ac_unit` — Ar-condicionado
- `lock` — Trava elétrica
- `bolt` — Elétrico
- `do_not_disturb` — Freio ABS
- `luggage` — Malas
- `settings` — Transmissão manual
- `group` / `groups` — Passageiros
- `chevron_right` — Separador de breadcrumb
- `visibility` / `visibility_off` — Toggle de senha
- `check_circle` — Sucesso
- `error` — Erro
- `menu` / `close` — Menu mobile
