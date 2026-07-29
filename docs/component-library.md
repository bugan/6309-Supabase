# Biblioteca de Componentes — Hermex

## Estrutura

```
src/components/
├── ui/                     # Primitivos reutilizáveis
│   ├── Button/Button.tsx
│   ├── TextField/TextField.tsx
│   ├── PasswordField/PasswordField.tsx
│   ├── SearchField/SearchField.tsx
│   ├── DateField/DateField.tsx
│   ├── TimeDropdown/TimeDropdown.tsx
│   ├── LocationField/LocationField.tsx
│   ├── Filter/Filter.tsx
│   └── Modal/Modal.tsx
├── Header/Header.tsx
├── Footer/Footer.tsx
├── CarSearchBar/CarSearchBar.tsx
├── VehicleCard/VehicleCard.tsx
├── ProtectionCard/ProtectionCard.tsx
├── ReservationForm.tsx
├── ProtectedRoute.tsx
├── Breadcrumbs/Breadcrumbs.tsx
└── CategoryIcon/CategoryIcon.tsx
```

---

## Componentes UI Primitivos

### Button

```tsx
interface ButtonProps {
  variant: 'primary' | 'secondary' | 'ghost' | 'ghost-google'
  size?: 'md' | 'sm'
  icon?: string          // Material Icons ligature
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  onClick?: () => void
  children: React.ReactNode
}
```

| Variant | Aparência |
|---|---|
| `primary` | Fundo laranja (`bg-primary`), texto branco |
| `secondary` | Fundo azul escuro (`bg-secondary`), texto branco |
| `ghost` | Fundo transparente, borda, texto secondary |
| `ghost-google` | Igual ghost com ícone do Google |

---

### TextField

```tsx
interface TextFieldProps {
  label: string
  placeholder?: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  error?: string
  type?: string
  required?: boolean
  readOnly?: boolean
  id?: string
}
```

Exibe label acima, input, e mensagem de erro abaixo (em vermelho).  
Aplica `aria-invalid="true"` quando há erro.

---

### PasswordField

Estende `TextField` com botão de toggle de visibilidade (Material Icon `visibility` / `visibility_off`).

---

### DateField

```tsx
interface DateFieldProps {
  label: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  min?: string       // formato YYYY-MM-DD
  error?: string
  id?: string
}
```

---

### TimeDropdown

```tsx
interface TimeDropdownProps {
  label: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void
  error?: string
  id?: string
}
```

Exibe horas em formato `HH:00` de `00:00` a `23:00`.

---

### Filter

```tsx
interface FilterProps {
  label: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void
  options: { value: string; label: string }[]
}
```

---

## Componentes de Domínio

### VehicleCard

```tsx
interface VehicleCardProps {
  veiculo: Veiculo
  size?: 'lg' | 'sm'
  onViewDetails: (id: string) => void
}
```

Exibe imagem principal, título, subtítulo, preço/dia e botão "Ver detalhes".  
Tamanho `lg` → altura de imagem 160px. Tamanho `sm` → 140px.

---

### ProtectionCard

```tsx
interface ProtectionCardProps {
  tier: 'basic' | 'standard' | 'advanced'
  title: string
  pricePerDay: number
  features: string[]
  isSelected: boolean
  onSelect: () => void
}
```

Estados visuais:
- **Selecionado:** borda com `ring-2 ring-primary`, botão "Selecionado"
- **Não selecionado:** borda padrão, botão "Adicionar"

Tier determina cor do header do card:
- `basic` → cinza
- `standard` → laranja claro
- `advanced` → laranja escuro

---

### ReservationForm

```tsx
interface ReservationFormProps {
  formId: string
  onSubmit: (values: ReservationFormValues) => void
  onValuesChange?: (values: Partial<ReservationFormValues>) => void
  initialValues?: Partial<ReservationFormValues>
}
```

Campos internos: `pickupDate`, `pickupTime`, `returnDate`, `returnTime`.

O componente usa o atributo `id={formId}` no `<form>`, permitindo que o botão de submit esteja **fora** do componente (via `form={formId}`).

**Validações:**
- Todos os campos são obrigatórios
- `pickupDate` >= hoje (tolerância de 5 minutos)
- `returnDate`/`returnTime` > `pickupDate`/`pickupTime` em pelo menos 1 hora
- Duração máxima: 30 dias
- `aria-invalid` aplicado por campo com erro

---

### CategoryIcon

```tsx
interface CategoryIconProps {
  icon: string           // Material Icons ligature
  label: string
  isActive: boolean
  onClick: () => void
}
```

Dimensões fixas: 88×88px. Ativo: fundo `bg-primary`, texto branco. Inativo: fundo branco, borda.

**Ícones disponíveis no sistema:**
| Feature | Icon | Label |
|---|---|---|
| ar_condicionado | `ac_unit` | AC |
| trava_eletrica | `lock` | Trava |
| eletrico | `bolt` | Elétrico |
| freio_abs | `do_not_disturb` | Freio ABS |
| 2 malas | `luggage` | 2 malas |
| 3 malas | `luggage` | 3 malas |
| manual | `settings` | Manual |
| direcao_hidraulica | `sports_motorsports` | Direção |
| 4 pessoas | `group` | 4 pessoas |
| 5 pessoas | `groups` | 5 pessoas |

---

### CarSearchBar

```tsx
interface CarSearchBarProps {
  onSearch: (params: {
    localidade?: string
    dataRetirada?: string
    dataDevolucao?: string
    horarioRetirada?: string
    horarioDevolucao?: string
  }) => void
  initialValues?: Partial<SearchParams>
}
```

Layout desktop: campos inline em linha única.  
Layout mobile: collapsível, expandido por botão.

Sub-componentes internos: `LocationField`, `DateField`, `TimeDropdown`.

---

### Breadcrumbs

```tsx
interface BreadcrumbItem {
  label: string
  href?: string   // undefined = item atual (não é link)
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[]
}
```

Renderiza `<nav aria-label="Breadcrumb">` com separador `chevron_right` do Material Icons.

---

### ProtectedRoute

```tsx
interface ProtectedRouteProps {
  children: React.ReactNode
}
```

Verifica `useAuth().user`. Se null e `!loading`, redireciona para `/auth`. Durante loading, exibe spinner.

---

### Header

Estado condicional baseado em `useAuth().user`:
- **Autenticado:** exibe nome do usuário e botão "Sair"
- **Não autenticado:** exibe links "Cadastrar" e "Entrar"

Desktop: SearchField inline + links de navegação.  
Mobile: hamburger menu com seções expansíveis.

---

### Footer

- Logo + tagline
- Links de redes sociais: WhatsApp, Instagram, TikTok
- "Desenvolvido pela Alura"
- Fundo `bg-secondary` (azul escuro)
