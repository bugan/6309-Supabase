# Setup e Deploy — Hermex

## 1. Pré-requisitos

- Node.js 18+
- npm 9+
- Conta no [Supabase](https://supabase.com)
- Supabase CLI (para deploy de Edge Functions e migrations)

```bash
npm install -g supabase
```

---

## 2. Instalação Local

```bash
# Clonar o repositório
git clone <repo-url>
cd Hermex

# Instalar dependências
npm install

# Criar arquivo de variáveis de ambiente
cp .env.local.example .env.local
```

Editar `.env.local`:
```env
VITE_SUPABASE_URL=https://<seu-projeto>.supabase.co
VITE_SUPABASE_ANON_KEY=<sua-anon-key>
```

---

## 3. Rodando em Desenvolvimento

```bash
npm run dev
```

O servidor sobe em `http://localhost:5173`.

---

## 4. Build de Produção

```bash
npm run build
```

Gera a pasta `dist/` com os assets compilados.

Para pré-visualizar o build:
```bash
npm run preview
```

---

## 5. Supabase — Configuração do Projeto

### 5.1 Aplicar Migrations

```bash
# Login na CLI
supabase login

# Linkar com o projeto remoto
supabase link --project-ref <seu-project-ref>

# Aplicar todas as migrations pendentes
supabase db push
```

Migrations disponíveis:
1. `20260529180000_create_bloqueios_idempotencia.sql` — tabelas de bloqueio e idempotência
2. `20260529180001_create_rpc_reservar_veiculo_atomico.sql` — RPC de reserva atômica
3. `20260531000000_pgmq_reservas.sql` — fila pgmq + tabela reservas_status + RPCs de fila

### 5.2 Extensões Necessárias
Ativar no painel Supabase → Database → Extensions:
- `pgmq` — fila de mensagens
- `pg_cron` — agendamento de jobs
- `pgcrypto` — geração de UUIDs (geralmente já ativo)

### 5.3 Storage Bucket
Criar bucket `veiculos` no painel Supabase → Storage:
- Tipo: **Public** (para URLs públicas de imagens)
- Políticas RLS: permitir INSERT para usuários autenticados e SELECT para todos

### 5.4 Deploy das Edge Functions

```bash
# Deploy de todas as functions
supabase functions deploy reserve-car
supabase functions deploy reserve-status
supabase functions deploy process-reserve-queue
supabase functions deploy cadastrar-veiculo
```

### 5.5 Configurar pg_cron para o Worker

No painel Supabase → SQL Editor, executar:
```sql
SELECT cron.schedule(
  'process-reserve-queue',
  '* * * * *',
  $$
    SELECT net.http_post(
      url := current_setting('app.supabase_url') || '/functions/v1/process-reserve-queue',
      headers := json_build_object(
        'Authorization', 'Bearer ' || current_setting('app.service_role_key')
      )::jsonb
    );
  $$
);
```

> **Nota:** substitua `current_setting(...)` pelas variáveis reais do seu projeto se a configuração das settings não estiver feita.

---

## 6. Autenticação — Configuração Supabase

No painel Supabase → Authentication → Providers:
- **Email:** ativar, habilitar "Confirm email" se desejado
- **Google OAuth:** ativar, inserir Client ID e Client Secret do Google Cloud Console

URL de redirect autorizada no Google Console:
```
https://<seu-projeto>.supabase.co/auth/v1/callback
```

---

## 7. RLS (Row Level Security)

As seguintes políticas devem estar ativas (criadas pelas migrations):

| Tabela | Política | Descrição |
|---|---|---|
| `bloqueios_veiculo` | SELECT | Usuários autenticados podem ler |
| `bloqueios_veiculo` | ALL | service_role tem acesso total |
| `requisicoes_idempotencia` | SELECT/INSERT | Usuário vê/cria apenas os seus |
| `reservas_status` | SELECT | Usuário vê apenas os seus jobs |
| `reservas_status` | UPDATE | service_role atualiza (worker) |
| `clientes` | SELECT/UPDATE | Usuário gerencia apenas o seu perfil |
| `locacoes` | SELECT | Usuário vê apenas as suas locações |

---

## 8. Scripts NPM

| Script | Comando | Descrição |
|---|---|---|
| `dev` | `vite` | Servidor de desenvolvimento |
| `build` | `tsc -b && vite build` | Build de produção |
| `lint` | `eslint .` | Verificação de lint |
| `preview` | `vite preview` | Preview do build |

---

## 9. Deploy do Frontend

O projeto é uma SPA (Single Page Application). Pode ser hospedado em:
- **Vercel:** conecte o repositório, defina as variáveis de ambiente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
- **Netlify:** igual ao Vercel
- **Supabase Hosting:** não disponível nativamente — usar um CDN externo
- **GitHub Pages:** requer configuração de `base` no `vite.config.ts`

> Para qualquer host, certifique-se de configurar redirects para que todas as rotas apontem para `index.html` (necessário para o React Router funcionar em refresh direto).

Exemplo para Vercel (`vercel.json`):
```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

Exemplo para Netlify (`_redirects` em `public/`):
```
/*  /index.html  200
```
