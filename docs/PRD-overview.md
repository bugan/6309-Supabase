# Hermex — Product Requirements Document (PRD)

**Version:** 1.0  
**Date:** 2026-06-08  
**Status:** Released (Aula 4)

---

## 1. Visão Geral do Produto

Hermex é uma plataforma de aluguel de veículos online. O produto permite que usuários pesquisem veículos disponíveis, façam reservas com datas e horários específicos, escolham planos de proteção e acompanhem o status das reservas em tempo real.

O sistema é construído com React + TypeScript no frontend e Supabase (Postgres, Edge Functions, Auth, Storage) no backend.

---

## 2. Objetivos de Negócio

- Oferecer uma experiência de reserva de veículos fluida e confiável.
- Evitar dupla-reserva (double-booking) por meio de controle de disponibilidade atômico.
- Garantir idempotência: recarregamentos de página ou retentativas não geram cobranças duplicadas.
- Permitir que administradores cadastrem veículos com imagens.
- Dar ao cliente visibilidade em tempo real sobre o status das suas reservas.

---

## 3. Personas

| Persona | Descrição |
|---|---|
| **Locatário** | Usuário final que pesquisa, reserva e gerencia suas reservas de veículos |
| **Administrador** | Responsável por cadastrar veículos e gerenciar o catálogo |

---

## 4. Fluxos Principais

### 4.1 Pesquisa e Visualização de Veículos
1. Usuário acessa a página inicial (`/`).
2. Digita localidade e datas no `CarSearchBar`.
3. A listagem é filtrada via RPC `veiculos_disponiveis`.
4. Usuário filtra por características (AC, Trava, Elétrico, etc.) ou categoria.
5. Clica em "Ver detalhes" → navega para `/carros/:id`.

### 4.2 Reserva de Veículo (Fluxo Assíncrono)
1. Na página de detalhes, usuário preenche o formulário de reserva (datas/horários).
2. Seleciona um plano de proteção opcional.
3. Clica em "Reservar" → POST para Edge Function `reserve-car` com `Idempotency-Key`.
4. Backend enfileira o job no pgmq e retorna `202 Accepted` com `job_id`.
5. Usuário é redirecionado para `/perfil/reservas?pending=<job_id>`.
6. Frontend faz polling a cada 3s em `reserve-status` até status `success` ou `error`.
7. Worker `process-reserve-queue` (disparado pelo pg_cron) processa o job atomicamente.
8. Resultado é exibido ao usuário (confirmação ou mensagem de erro).

### 4.3 Cadastro de Veículo (Administrador)
1. Administrador acessa `/cadastro`.
2. Preenche dados do veículo (modelo, marca, ano, cor, categoria, preço, etc.).
3. Faz upload de até 6 imagens.
4. Submete para Edge Function `cadastrar-veiculo`.
5. Backend cria marca (se nova), insere veículo, sobe imagens para Storage.
6. Tela de sucesso com link para visualizar o veículo cadastrado.

### 4.4 Autenticação
1. Usuário acessa `/auth`.
2. Pode fazer login com e-mail/senha ou Google OAuth.
3. Pode criar conta com confirmação de senha.
4. Após login, dados de perfil são carregados de `clientes`.

### 4.5 Gerenciamento de Perfil
1. Usuário autenticado acessa `/perfil`.
2. Edita nome, CPF, telefone, número e validade da CNH.
3. Salva via `upsertCliente()` na tabela `clientes`.
4. A partir do perfil, acessa `/perfil/reservas` para ver histórico.

---

## 5. Restrições Técnicas

- Duração mínima de uma reserva: **1 hora**.
- Duração máxima de uma reserva: **30 dias**.
- Tolerância de clock skew (data de início no passado): **5 minutos**.
- Máximo de imagens por veículo: **6**.
- Veículos por página na listagem: **8 (com "Load More")**.
- Polling de status de reserva: a cada **3 segundos**, timeout em **2 minutos**.

---

## 6. Documentos Relacionados

| Documento | Arquivo |
|---|---|
| Arquitetura Técnica | [01-technical-architecture.md](./01-technical-architecture.md) |
| Páginas e Telas | [02-pages-spec.md](./02-pages-spec.md) |
| Biblioteca de Componentes | [03-component-library.md](./03-component-library.md) |
| Serviços e API | [04-services-api.md](./04-services-api.md) |
| Modelos de Dados | [05-data-models.md](./05-data-models.md) |
| Design System | [06-design-system.md](./06-design-system.md) |
| Edge Functions | [07-edge-functions.md](./07-edge-functions.md) |
| Setup e Deploy | [08-setup-deploy.md](./08-setup-deploy.md) |
