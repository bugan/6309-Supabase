# Documentação Hermex — Índice

Esta pasta contém a documentação completa do produto e sistema Hermex,
estruturada como um PRD (Product Requirements Document) para permitir
que outra equipe ou sistema reconstrua o código a partir do zero.

## Documentos

| # | Arquivo | Conteúdo |
|---|---|---|
| 00 | [PRD — Visão Geral](./00-PRD-overview.md) | Objetivos, personas, fluxos principais, restrições técnicas |
| 01 | [Arquitetura Técnica](./01-technical-architecture.md) | Stack, estrutura de pastas, diagrama de fluxo assíncrono, banco de dados |
| 02 | [Páginas e Telas](./02-pages-spec.md) | Especificação de cada rota: layout, estado, interações, validações |
| 03 | [Biblioteca de Componentes](./03-component-library.md) | Props, variantes e comportamento de cada componente |
| 04 | [Serviços e API](./04-services-api.md) | Hooks de dados, funções de serviço, tabela de erros |
| 05 | [Modelos de Dados](./05-data-models.md) | TypeScript types e schema do banco de dados |
| 06 | [Design System](./06-design-system.md) | Cores, tipografia, espaçamento, ícones, padrões de layout |
| 07 | [Edge Functions](./07-edge-functions.md) | Contratos de API de cada função Supabase |
| 08 | [Setup e Deploy](./08-setup-deploy.md) | Instalação, migrations, pg_cron, RLS, deploy frontend |
| 09 | [Boas Práticas de Frontend](./09-frontend-best-practices.md) | Regras e padrões para React, Vite, Tailwind e TypeScript |

## Referência Rápida

- **Plataforma:** Aluguel de veículos online
- **Stack:** React 18 + TypeScript + Vite + Tailwind CSS + Supabase
- **Padrão de Reserva:** Assíncrono via pgmq + pg_cron (202 Accepted + polling)
- **Idempotência:** Idempotency-Key no header + cache em `requisicoes_idempotencia`
- **Autenticação:** Supabase Auth (JWT) com e-mail/senha e Google OAuth
