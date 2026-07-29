# Especificação de Páginas — Hermex

## Mapa de Rotas

| Rota | Componente | Acesso |
|---|---|---|
| `/` | HomePage | Público |
| `/carros` | CarListingPage | Público |
| `/carros/:id` | CarDetailPage | Público |
| `/reserva/:id` | ReservationPage | Público (legacy) |
| `/auth` | AuthPage | Público |
| `/cadastro` | CadastroVeiculoPage | Público (somente admin na prática) |
| `/perfil` | ProfilePage | Autenticado |
| `/perfil/reservas` | MyReservationsPage | Autenticado |

---

## 1. HomePage (`/`)

**Propósito:** Página inicial com catálogo de veículos e barra de pesquisa.

**Layout:**
- Header fixo com logo e navegação
- Hero banner com CarSearchBar
- Filtros de categoria por ícones (CategoryIcon) — toggleable
- Dropdown de sort (menor preço, maior preço)
- Dropdown de categoria
- Grid responsivo de VehicleCards:  
  `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`
- Footer

**Estado:**
- `veiculos[]` — lista carregada pelo hook `useVeiculos`
- `filtros` — localidade, dataRetirada, dataDevolucao, categoria, ordem
- `activeCategories` — array de features ativas (client-side filter)
- `loading`, `error`

**Interações:**
- `CarSearchBar.onSearch(params)` → atualiza filtros → re-fetch
- Clicar em CategoryIcon → toggle em `activeCategories` → filtra localmente
- Clicar em "Ver detalhes" → `navigate('/carros/:id')`

---

## 2. CarListingPage (`/carros`)

**Propósito:** Listagem avançada com paginação e filtros.

**Layout:**
- Header
- CarSearchBar
- Breadcrumbs: `Início > Catálogo`
- Barra de filtros: CategoryIcon (toggle), dropdown de categoria, dropdown de ordenação
- Contador de resultados ("X veículos encontrados")
- Grid de VehicleCards
- Botão "Carregar mais" (paginação offset-based, 8 por página)
- Estado vazio com botão "Limpar filtros"
- Footer

**Estado:**
- `page` — número da página atual
- `hasMore` — controla visibilidade do "Carregar mais"
- Mesmos filtros da HomePage

**Paginação:**
- `ITEMS_PER_PAGE = 8`
- "Load More" concatena resultados (não substitui)

---

## 3. CarDetailPage (`/carros/:id`)

**Propósito:** Detalhes do veículo + formulário de reserva inline.

**Layout (2 colunas no desktop):**

**Coluna esquerda:**
- Breadcrumbs: `Início > Catálogo > [Veículo]`
- Galeria de imagens com navegação (←/→) e indicadores de ponto
- Nome e subtítulo (marca + modelo + ano)
- Categoria, transmissão, grupo
- Preço por dia em destaque
- Grid de features (ícones + labels): AC, trava elétrica, freio ABS, transmissão, passageiros, malas
- Seção "Planos de Proteção" com ProtectionCards selecionáveis

**Coluna direita (sticky sidebar):**
- Card de "Resumo da Reserva"
- ReservationForm (datas e horários de retirada/devolução)
- Calculadora de preço ao vivo:
  - Diárias × preço/dia
  - Proteção selecionada
  - Total geral
- Botão de submit (aciona `useReserveCar.reserve()`)
- ReservationFeedback (mensagens de erro inline)

**Validações do formulário (ReservationForm):**
- Data de retirada: mínimo hoje (tolerância 5 min)
- Duração: mínimo 1h, máximo 30 dias
- Todos os campos obrigatórios

**Estados de UI:**
- Loading (skeleton ou spinner)
- Erro ao carregar veículo
- `status === 'submitting'` → botão disabled + loading indicator
- `status === 'error'` → exibe ReservationFeedback com mensagem e botão de retry (se retriable)
- `status === 'success'` → navega para `/perfil/reservas` com `state.pendingJobId`

---

## 4. AuthPage (`/auth`)

**Propósito:** Login e cadastro de usuários.

**Layout:**
- Container centralizado com logo
- Tabs: "Entrar" / "Criar conta"
- **Tab Entrar:**
  - Campo e-mail
  - Campo senha (PasswordField com toggle de visibilidade)
  - Botão "Entrar"
  - Botão "Entrar com Google" (OAuth)
  - Link para criar conta
- **Tab Criar conta:**
  - Campo e-mail
  - Campo senha
  - Campo confirmar senha (valida igualdade)
  - Botão "Criar conta"
  - Link para entrar
- Tela de sucesso pós-cadastro (com ícone de check)
- Mensagens de erro inline

---

## 5. CadastroVeiculoPage (`/cadastro`)

**Propósito:** Formulário de cadastro de veículos para administradores.

**Layout (seções verticais):**
1. **Dados do Veículo**
   - Modelo (text), Marca (select + opção "Nova marca"), Ano (number), Cor (text)
   - Categoria (select), Transmissão (select: manual/automático)
   - Placa (text), Preço/dia (number)
2. **Capacidade**
   - Passageiros (number), Malas (number)
3. **Características**
   - Checkboxes: AC, Trava Elétrica, Freio ABS, Direção Hidráulica, Elétrico
4. **Imagens**
   - Upload múltiplo (até 6 arquivos)
   - Preview em grid com botão de remover individual
5. Botão "Cadastrar"
6. Tela de sucesso com links

**Submissão:**
- `multipart/form-data` → Edge Function `cadastrar-veiculo`
- Retorna `{ id }` do veículo criado

---

## 6. ProfilePage (`/perfil`)

**Propósito:** Gerenciamento de perfil do usuário autenticado.

**Layout:**
- Breadcrumbs: `Início > Meu perfil`
- Formulário de dados pessoais:
  - Nome completo, CPF (auto-formatado), Telefone (auto-formatado), E-mail (read-only)
- Formulário CNH:
  - Número da CNH, Validade da CNH (date picker)
- Botão "Salvar"
- Card de acesso rápido: "Minhas Reservas" → `/perfil/reservas`

**Formatação automática:**
- CPF: `000.000.000-00`
- Telefone: `(00) 00000-0000`

---

## 7. MyReservationsPage (`/perfil/reservas`)

**Propósito:** Histórico de reservas e acompanhamento de reservas pendentes.

**Layout:**
- Breadcrumbs: `Início > Meu perfil > Minhas reservas`
- Se há `pendingJobId` (via `location.state`): exibe PendingJobCard no topo
- Lista de reservas confirmadas:
  - Imagem do veículo
  - Nome do veículo, categoria
  - Datas e horários de retirada/devolução
  - Badge de status colorido
  - Plano de proteção selecionado
  - Valor total
- Estado vazio: "Você ainda não tem reservas" + link para catálogo

**Status Badges:**
| Status DB | Label Exibido | Cor |
|---|---|---|
| `pendente` | Aguardando confirmação | Amarelo |
| `confirmada` | Confirmada | Verde |
| `em_andamento` | Em andamento | Azul |
| `concluida` | Concluída | Cinza |
| `cancelada` | Cancelada | Vermelho |

**Polling de Status Pendente:**
- Inicia polling se há `pendingJobId` no estado de navegação
- GET `/functions/v1/reserve-status?job_id=<uuid>` a cada 3 segundos
- Para quando status !== 'pending'
- Timeout em 2 minutos (120 verificações)
- Exibe erro genérico após timeout
