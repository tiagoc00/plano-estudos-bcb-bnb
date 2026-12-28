# Plano de Estudos BCB + BNB 2027 — versão online

Aplicação baseada no dashboard HTML original, preparada para hospedagem na Vercel e persistência na nuvem com Supabase (PostgreSQL + Auth).

## O que foi adicionado

- Módulo de simulados: cadastro por BCB, BNB ou ambos, seleção de disciplinas, total/acertos, tempo, banca/origem, observações, comparação e histórico.
- Módulo de flashcards: criação/edição/exclusão, sessão de revisão, filtros e histórico por cartão. O agendamento utiliza FSRS-7 via `ts-fsrs`, com retenção desejada de 90% e avaliações Errei/Difícil/Bom/Fácil.

- Dashboard aberto: é possível visualizar e estudar sem criar conta.
- Modo visitante com salvamento local no navegador.
- Login e criação de conta opcionais por e-mail e senha para sincronizar na nuvem.
- Sincronização automática dos dados com Supabase após alterações quando conectado.
- Dados isolados por usuário com Row Level Security (RLS).
- Armazenamento local separado para visitante e para cada conta, evitando misturar dados ao sair.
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

A autenticação é opcional para navegar no dashboard. Para sincronizar na nuvem, use e-mail e senha. Se a confirmação de e-mail estiver habilitada, o usuário deverá clicar no link recebido antes de entrar. O botão **Entrar / Sincronizar** fica no topo do dashboard.

## 2. Configurar localmente

Requisitos: Node.js 24.x e npm (necessário para `ts-fsrs` v6 / FSRS-7).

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
3. Abra o novo site publicado. Você pode restaurar o backup sem conta para continuar no modo local ou clicar em **Entrar / Sincronizar** para entrar/criar uma conta.
4. Entre em **Backup e configurações → Restaurar backup** e selecione o JSON exportado.
5. No modo visitante, os dados ficam neste navegador. Com uma conta conectada, o painel sincroniza os dados importados com o Supabase.

Para trazer dados de outra instalação, use a exportação/importação JSON. O armazenamento antigo e o novo domínio não são compartilhados automaticamente pelo navegador.

## 5. Como os dados são protegidos

- A tabela `public.study_progress` armazena um documento JSON por conta.
- `user_id` é chave primária e referência a `auth.users`.
- RLS é habilitado na tabela.
- Políticas permitem SELECT/INSERT/UPDATE/DELETE somente quando `auth.uid() = user_id`.
- A chave publishable/anon pode aparecer no frontend; ela não é um segredo. A proteção dos dados vem do Auth e das políticas RLS.
- Nunca adicione `service_role` ao frontend ou a uma variável `VITE_`.

## 6. Comportamento do salvamento

- Sem login, as alterações são salvas no armazenamento local deste navegador. Elas não são enviadas ao Supabase nem ficam disponíveis em outros dispositivos.
- Com login, as alterações são guardadas primeiro no cache local da conta e enviadas ao Supabase após uma pequena pausa para agrupar mudanças.
- O botão **Entrar / Sincronizar** abre a autenticação; **Sair** retorna ao modo visitante.
- O espaço local do visitante é separado do espaço local de cada conta. Ao sair, o painel volta a mostrar apenas os dados do visitante.
- Para uma conta nova sem dados na nuvem, o conteúdo significativo já existente no modo visitante é importado automaticamente para a conta. Se a conta já tiver dados na nuvem, esses dados remotos são carregados e o conteúdo visitante continua preservado no navegador.
- O status no topo informa quando está salvando, sincronizado ou aguardando conexão.
- Se a internet cair durante uma sessão autenticada, o navegador mantém o estado no cache local da conta e tenta sincronizar quando a conexão voltar.
- Faça também backups JSON periódicos. Nenhum serviço de nuvem substitui uma cópia de segurança independente.

## Estrutura

```text
bcb-bnb-vercel/
├── index.html
├── src/
│   ├── cloud.js
│   └── study-tools.js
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


## Simulados e flashcards

Os simulados são guardados dentro do mesmo documento JSON por usuário na tabela `study_progress`; não exigem nova tabela ou migração SQL. O painel calcula percentual de acertos, totais, tempo e comparações por concurso. A nota oficial ponderada não é inferida, pois pode depender dos pesos definidos no edital.

Os flashcards também ficam no documento de progresso. O agendamento usa o pacote `ts-fsrs` v6 com FSRS-7, retenção desejada de 90%, passos iniciais curtos e quatro avaliações (Again/Hard/Good/Easy, exibidas como Errei/Difícil/Bom/Fácil). As revisões e o estado do agendador são persistidos em cada cartão. Isso implementa agendamento FSRS no dashboard, mas não sincroniza automaticamente com o aplicativo Anki.

Após atualizar o repositório, confira em Vercel → Settings → Build and Deployment → Node.js Version se está selecionado Node.js 24.x. O campo `engines.node` do `package.json` também declara `24.x`.
