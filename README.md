# Plano de Estudos BCB + BNB 2027 — versão online

Aplicação baseada no dashboard HTML original, preparada para hospedagem na Vercel e persistência na nuvem com Supabase (PostgreSQL + Auth).

## O que foi adicionado

- Login e criação de conta por e-mail e senha.
- Sincronização automática dos dados com Supabase após alterações.
- Dados isolados por usuário com Row Level Security (RLS).
- Cache local por conta para recuperação e uso temporário sem conexão.
- Sincronização automática quando a conexão volta.
- Importação e exportação do backup JSON já existente.
- Mantidas as funcionalidades do painel: semanas/dias, grade de segunda a sexta, conteúdo programático, dúvidas, desempenho, cronograma e backup.

## 1. Criar o projeto Supabase

1. Acesse https://supabase.com/ e crie uma conta/projeto.
2. No projeto, abra **SQL Editor**.
3. Copie e execute todo o conteúdo do arquivo `supabase/migrations/001_create_study_progress.sql`.
4. Em **Project Settings → API** (ou no painel **Connect**), copie:
   - Project URL;
   - Publishable key (ou a antiga `anon` key).
5. Não use a chave `service_role` no navegador, no GitHub ou na Vercel. A aplicação só precisa da chave pública/publishable, protegida pelas políticas RLS do SQL.

### Configurar autenticação e URL

No Supabase, abra **Authentication → URL Configuration**:

- Site URL: informe a URL de produção que a Vercel fornecerá, por exemplo `https://seu-projeto.vercel.app`.
- Redirect URLs: adicione a URL de produção e, para desenvolvimento, `http://localhost:5173/**`.

A autenticação usa e-mail e senha. Se a confirmação de e-mail estiver habilitada, o usuário deverá clicar no link recebido antes de entrar.

## 2. Configurar localmente

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

```bash
npm install
cp .env.example .env.local
```

Abra `.env.local` e preencha:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_SUA_CHAVE_PUBLICA
```

No Windows PowerShell, em vez de `cp`, use:

```powershell
Copy-Item .env.example .env.local
```

Inicie o painel:

```bash
npm run dev
```

Abra o endereço local exibido pelo Vite, normalmente `http://localhost:5173`.

Para validar a versão de produção:

```bash
npm run build
npm run preview
```

## 3. Publicar na Vercel

### Método recomendado: GitHub + Vercel

1. Crie um repositório no GitHub.
2. Envie todos os arquivos desta pasta para o repositório, exceto `.env.local` (não faça commit de credenciais).
3. Acesse https://vercel.com/ e escolha **Add New → Project**.
4. Importe o repositório GitHub.
5. A Vercel deve detectar Vite. Confira:
   - Build Command: `npm run build`
   - Output Directory: `dist`
6. Antes de concluir o deploy, abra **Environment Variables** e adicione:
   - `VITE_SUPABASE_URL` = Project URL do Supabase;
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = Publishable key (ou `anon` key).
7. Marque Production, Preview e Development conforme necessário e faça o deploy.
8. Depois de publicado, copie a URL `https://...vercel.app` e adicione-a em **Supabase → Authentication → URL Configuration → Site URL e Redirect URLs**.
9. Se alterar variáveis de ambiente, faça um novo deploy para que elas sejam incorporadas à compilação Vite.

### Alternativa: Vercel CLI

Na pasta do projeto:

```bash
npm install
npm run build
npx vercel login
npx vercel
```

Siga as perguntas da CLI para vincular/criar o projeto. Depois configure as duas variáveis de ambiente no painel Vercel e publique:

```bash
npx vercel --prod
```

## 4. Migrar seu progresso do HTML antigo

O navegador separa o armazenamento de um arquivo aberto como `file://` do armazenamento do site `https://...vercel.app`. Por isso, o conteúdo que está no HTML antigo não aparece automaticamente no novo domínio.

Faça a migração uma vez:

1. Abra o HTML antigo no mesmo navegador em que seus dados estão salvos.
2. Vá em **Backup e configurações → Baixar backup JSON**.
3. Abra o novo site publicado e crie sua conta.
4. Entre em **Backup e configurações → Restaurar backup** e selecione o JSON exportado.
5. O painel salvará os dados importados no cache local e sincronizará com a sua conta no Supabase.

O app também tenta migrar automaticamente o `localStorage` antigo se ele estiver na mesma origem. A exportação/importação JSON é o caminho confiável para migrar dados de `file://` para o domínio Vercel.

## 5. Como os dados são protegidos

- A tabela `public.study_progress` armazena um documento JSON por conta.
- `user_id` é chave primária e referência a `auth.users`.
- RLS é habilitado na tabela.
- Políticas permitem SELECT/INSERT/UPDATE/DELETE somente quando `auth.uid() = user_id`.
- A chave publishable/anon pode aparecer no frontend; ela não é um segredo. A proteção dos dados vem do Auth e das políticas RLS.
- Nunca adicione `service_role` ao frontend ou a uma variável `VITE_`.

## 6. Comportamento do salvamento

- As alterações são guardadas primeiro em cache local e enviadas ao Supabase após uma pequena pausa para agrupar mudanças.
- O status no topo informa quando está salvando, sincronizado ou aguardando conexão.
- Se a internet cair, o navegador mantém o estado no cache local e tenta sincronizar quando a conexão voltar.
- Faça também backups JSON periódicos. Nenhum serviço de nuvem substitui uma cópia de segurança independente.

## Estrutura

```text
bcb-bnb-vercel/
├── index.html
├── src/
│   └── cloud.js
├── supabase/
│   └── migrations/
│       └── 001_create_study_progress.sql
├── .env.example
├── .gitignore
├── package.json
├── vercel.json
├── vite.config.js
└── README.md
```
