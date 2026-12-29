import { DefaultScheduler, Rating, State } from 'ts-fsrs';

const app = window.studyApp;
if (!app) throw new Error('O painel principal não foi inicializado antes de study-tools.js.');

const scheduler = await DefaultScheduler({
  version: 'FSRS-7',
  desiredRetention: 0.9,
  enableShortTerm: true,
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  enableFuzz: true,
  maximumInterval: 36500
});

let activeSimulationFilter = 'all';
let activeFlashcardId = null;
let answerRevealed = false;
let flashStudyFilter = { exam: 'all', subject: '' };

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateKey = (date = new Date()) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const localDate = (value) => value ? new Date(`${value}T12:00:00`) : new Date();
const fmtDate = (value) => value ? new Date(value).toLocaleDateString('pt-BR') : '—';
const fmtMinutes = (minutes) => {
  const n = Math.max(0, Number(minutes) || 0);
  return n >= 60 ? `${Math.floor(n/60)}h${n%60 ? ` ${n%60}min` : ''}` : `${n} min`;
};
const stateData = () => {
  const data = app.getState();
  if (!Array.isArray(data.simulations)) data.simulations = [];
  if (!Array.isArray(data.flashcards)) data.flashcards = [];
  return data;
};
const persist = () => {
  app.save();
  renderAll();
};
const randomId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;

// ---------------------------- DECK INICIAL (217 cartões — cobre todos os 203 tópicos do conteúdo programático) ----------------------------
// Deck inicial gratuito, criado 29/12/2026. Semear só uma vez: nunca apaga nem
// duplica os cartões do usuário. IDs estáveis ('starter-...') permitem restaurar
// só os cartões que faltam, sem recriar os que já existem.
const STARTER_FLASHCARDS = [
  // SFN — 10 (BNB)
  { id: 'starter-sfn-01', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, CMN', front: 'Qual é o papel do Conselho Monetário Nacional (CMN) no SFN?', back: 'Órgão máximo do SFN. Formula a política da moeda e do crédito e fixa as diretrizes da política monetária, cambial e creditícia.' },
  { id: 'starter-sfn-02', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, BCB', front: 'Quais são as funções do Banco Central do Brasil (BCB)?', back: 'Executor da política monetária: emite moeda, é banqueiro do governo e dos bancos, controla a liquidez, regula e fiscaliza as instituições financeiras e administra as reservas internacionais.' },
  { id: 'starter-sfn-03', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, CVM', front: 'O que fiscaliza a Comissão de Valores Mobiliários (CVM)?', back: 'O mercado de valores mobiliários: ações, debêntures, fundos de investimento e as companhias abertas. Não fiscaliza bancos comerciais.' },
  { id: 'starter-sfn-04', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, Copom', front: 'O que o Copom define e com que frequência se reúne?', back: 'Define a meta da taxa Selic. Reúne-se a cada 45 dias (8 vezes por ano).' },
  { id: 'starter-sfn-05', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, moeda', front: 'Quais são as três funções clássicas da moeda?', back: 'Meio de troca, unidade de conta (medida de valor) e reserva de valor.' },
  { id: 'starter-sfn-06', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, SPB, PIX', front: 'O que é o PIX e quem o criou?', back: 'Arranjo de pagamentos instantâneos criado pelo BCB. Funciona 24h por dia, 7 dias por semana, com liquidação em segundos, usando chave PIX, QR Code ou dados da conta.' },
  { id: 'starter-sfn-07', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, Open Finance', front: 'O que é o Open Finance (Open Banking)?', back: 'Compartilhamento de dados e serviços financeiros entre instituições, sempre com consentimento do cliente, para oferecer produtos mais adequados e baratos.' },
  { id: 'starter-sfn-08', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, subsistemas', front: 'Como se dividem os dois subsistemas do SFN?', back: 'Normativo (CMN, BCB, CVM, Susep, Previc — normatizam e fiscalizam) e de intermediação (bancos, financeiras, corretoras, cooperativas — captam e emprestam recursos).' },
  { id: 'starter-sfn-09', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, fintechs', front: 'O que são fintechs e em que se diferenciam dos bancos tradicionais?', back: 'Empresas de tecnologia que prestam serviços financeiros com processos digitais, custo menor e sem a estrutura de agência dos bancos tradicionais. Ex.: contas de pagamento, crédito e investimentos 100% digitais.' },
  { id: 'starter-sfn-10', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, shadow banking', front: 'O que é shadow banking?', back: 'Intermediação financeira feita fora do sistema bancário regulado (ex.: fundos e veículos que concedem crédito sem serem bancos), com menos supervisão e mais risco sistêmico.' },
  // Produtos bancários — 10 (BNB)
  { id: 'starter-prod-01', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, CDB', front: 'O que é o CDB e quem pode emiti-lo?', back: 'Certificado de Depósito Bancário: título de renda fixa emitido por bancos para captar recursos. Pode ser prefixado, pós-fixado (ex.: % do CDI) ou híbrido. Tem cobertura do FGC até o limite vigente.' },
  { id: 'starter-prod-02', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, RDB', front: 'Qual é a diferença entre CDB e RDB?', back: 'CDB é negociável (pode ser transferido/endossado) e RDB não é negociável: só pode ser resgatado no vencimento, pelo próprio titular.' },
  { id: 'starter-prod-03', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, poupança', front: 'Como é a remuneração da caderneta de poupança?', back: 'TR + 0,5% ao mês quando a Selic está acima de 8,5% ao ano; TR + 70% da Selic ao mês quando a Selic está em até 8,5% ao ano. Isenta de IR para pessoa física.' },
  { id: 'starter-prod-04', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, fundos', front: 'O que é um fundo de investimento?', back: 'Condomínio de recursos de vários investidores, gerido por um administrador/gestor. Cada investidor tem cotas; o rendimento varia com os ativos da carteira, descontadas taxa de administração e, conforme o fundo, taxa de performance.' },
  { id: 'starter-prod-05', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, PGBL, VGBL', front: 'Qual é a diferença entre PGBL e VGBL?', back: 'PGBL: contribuições dedutíveis do IR até 12% da renda tributável, mas o IR incide sobre o valor total no resgate. VGBL: sem dedução, e o IR incide só sobre os rendimentos.' },
  { id: 'starter-prod-06', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, conta corrente', front: 'Qual é a diferença entre conta corrente e conta de pagamento?', back: 'Conta corrente é mantida por instituição financeira e permite cheque e crédito; conta de pagamento é mantida por instituição de pagamento, serve para receber, pagar e transferir, mas não oferece cheque nem crédito.' },
  { id: 'starter-prod-07', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, cartão', front: 'Qual é a diferença entre cartão de crédito e cartão de débito?', back: 'Débito: o valor sai na hora da conta do cliente. Crédito: o banco antecipa o pagamento ao lojista e o cliente paga depois, na fatura, podendo parcelar — com juros altos se pagar só o mínimo (crédito rotativo).' },
  { id: 'starter-prod-08', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, seguro', front: 'O que é o prêmio e a indenização em um seguro?', back: 'Prêmio é o valor pago pelo segurado à seguradora. Indenização é o valor pago pela seguradora quando ocorre o sinistro coberto pela apólice.' },
  { id: 'starter-prod-09', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, capitalização', front: 'O que é um título de capitalização?', back: 'Produto em que o cliente paga parcelas e, ao final do prazo, resgata parte do valor com correção; o restante financia os sorteios. Não é investimento: o rendimento costuma ser baixo.' },
  { id: 'starter-prod-10', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos, FGC', front: 'O que o Fundo Garantidor de Créditos (FGC) cobre?', back: 'Depósitos e investimentos como CDB, RDB, LCI, LCA e poupança, até R$ 250 mil por CPF/CNPJ por instituição, com teto global de R$ 1 milhão por pessoa a cada 4 anos.' },
  // Pronaf / FNE / crédito — 10 (BNB)
  { id: 'starter-cred-01', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, Pronaf', front: 'O que é o Pronaf?', back: 'Programa Nacional de Fortalecimento da Agricultura Familiar: linha de crédito rural com juros subsidiados para agricultores familiares, para custeio, investimento e comercialização da produção.' },
  { id: 'starter-cred-02', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, FNE', front: 'O que é o FNE e quem o opera?', back: 'Fundo Constitucional de Financiamento do Nordeste: recursos destinados ao desenvolvimento da região Nordeste (e norte de MG e ES), operados principalmente pelo BNB, com juros menores que os de mercado.' },
  { id: 'starter-cred-03', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, crédito rural', front: 'Quais são as três finalidades do crédito rural?', back: 'Custeio (despesas do ciclo produtivo), investimento (bens duráveis, como máquinas e benfeitorias) e comercialização (estocagem e venda da produção).' },
  { id: 'starter-cred-04', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, FAT, BNDES', front: 'O que é o FAT e qual é a sua relação com o BNDES?', back: 'Fundo de Amparo ao Trabalhador: financia o seguro-desemprego e o abono salarial; parte dos recursos é repassada ao BNDES, que os usa para financiar investimentos e desenvolvimento.' },
  { id: 'starter-cred-05', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, Finame', front: 'Para que serve o Finame?', back: 'Linha do BNDES para financiar a aquisição de máquinas, equipamentos e bens de capital de fabricação nacional, para empresas de todos os portes.' },
  { id: 'starter-cred-06', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, garantias', front: 'Quais são as garantias pessoais e as garantias reais mais cobradas?', back: 'Pessoais: aval e fiança (um terceiro garante com seu patrimônio). Reais: hipoteca (imóvel), penhor (bem móvel) e alienação fiduciária (o bem fica em nome do credor até a quitação).' },
  { id: 'starter-cred-07', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, alienação fiduciária', front: 'O que é alienação fiduciária em garantia?', back: 'O devedor transfere a propriedade do bem ao credor como garantia, mantendo a posse. Ao quitar a dívida, a propriedade volta a ele; em caso de inadimplência, o credor pode retomar o bem.' },
  { id: 'starter-cred-08', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, desconto', front: 'O que é desconto de títulos / desconto de recebíveis?', back: 'O banco antecipa ao cliente o valor de títulos a receber (duplicatas, cheques, notas promissórias), descontando juros e tarifas, e cobra o valor integral do devedor no vencimento.' },
  { id: 'starter-cred-09', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, CDC, capital de giro', front: 'Qual é a diferença entre CDC e capital de giro?', back: 'CDC (Crédito Direto ao Consumidor) financia a compra de bens e serviços por pessoas físicas, com o bem como garantia. Capital de giro financia as despesas operacionais de curto prazo da empresa (estoque, salários, fornecedores).' },
  { id: 'starter-cred-10', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito, microcrédito', front: 'O que é microcrédito e para quem ele é destinado?', back: 'Crédito de pequeno valor, com pouca burocracia, destinado a microempreendedores e pessoas de baixa renda, para financiar atividades produtivas — muito usado por MEIs e trabalhadores informais.' },
  // Juros / SAC / Price — 10 (Compartilhado)
  { id: 'starter-mat-01', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, juros simples', front: 'Quais são as fórmulas de juros simples e do montante?', back: 'Juros: J = C · i · t. Montante: M = C · (1 + i · t), com C = capital, i = taxa por período e t = tempo, na mesma unidade da taxa.' },
  { id: 'starter-mat-02', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, juros compostos', front: 'Qual é a fórmula do montante em juros compostos?', back: 'M = C · (1 + i)^t. Os juros de cada período passam a render juros nos períodos seguintes — é o efeito “juros sobre juros”.' },
  { id: 'starter-mat-03', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, taxa nominal, taxa efetiva', front: 'Qual é a diferença entre taxa nominal e taxa efetiva?', back: 'Nominal é a taxa declarada no contrato, sem considerar a capitalização. Efetiva é a taxa que realmente incide no período, após considerar a frequência de capitalização.' },
  { id: 'starter-mat-04', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, SAC', front: 'Como funciona o Sistema de Amortização Constante (SAC)?', back: 'A amortização é a mesma em todas as parcelas. Os juros caem com o saldo devedor, então a prestação é decrescente e a primeira é a maior.' },
  { id: 'starter-mat-05', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, Price', front: 'Como funciona a Tabela Price?', back: 'A prestação é constante do início ao fim. No começo, quase tudo é juro e a amortização é pequena; com o tempo, a amortização cresce e os juros caem.' },
  { id: 'starter-mat-06', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, SAC, Price', front: 'SAC ou Price: qual paga menos juros no total?', back: 'Em geral o SAC, porque o saldo devedor cai mais rápido no início. A Price tem prestações iguais, mais confortáveis no começo, mas custa mais juros no total.' },
  { id: 'starter-mat-07', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, SAM', front: 'O que é o Sistema de Amortização Misto (SAM)?', back: 'A prestação de cada período é a média aritmética entre a prestação do SAC e a da Price para aquele período. Fica entre os dois sistemas.' },
  { id: 'starter-mat-08', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, desconto', front: 'Qual é a fórmula do desconto comercial simples?', back: 'Desconto: D = N · i · t. Valor atual: A = N · (1 − i · t), com N = valor nominal, i = taxa de desconto e t = tempo até o vencimento.' },
  { id: 'starter-mat-09', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, VPL', front: 'O que é o Valor Presente Líquido (VPL) e quando um projeto é viável?', back: 'VPL é a soma dos fluxos de caixa futuros trazidos a valor presente, menos o investimento inicial. VPL > 0: projeto viável. VPL < 0: projeto inviável.' },
  { id: 'starter-mat-10', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, TIR', front: 'O que é a Taxa Interna de Retorno (TIR)?', back: 'É a taxa de desconto que torna o VPL igual a zero. Um projeto é viável quando a TIR é maior que a taxa mínima de atratividade (custo de oportunidade).' },
  // Lei 8.112 — 10 (BCB)
  { id: 'starter-lei-01', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, provimento', front: 'Quais são as formas de provimento de cargo público (Lei 8.112/1990)?', back: 'Nomeação, promoção, readaptação, reversão, aproveitamento, reintegração e recondução.' },
  { id: 'starter-lei-02', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, vacância', front: 'Quais são as formas de vacância de cargo público (Lei 8.112/1990)?', back: 'Exoneração, demissão, promoção, readaptação, aposentadoria, posse em outro cargo inacumulável e falecimento.' },
  { id: 'starter-lei-03', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, estágio probatório', front: 'Quanto tempo dura o estágio probatório e o que ele avalia?', back: '3 anos de efetivo exercício. Avaliam-se assiduidade, disciplina, capacidade de iniciativa, produtividade e responsabilidade.' },
  { id: 'starter-lei-04', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, estabilidade', front: 'Quando o servidor adquire estabilidade e como pode perdê-la?', back: 'Após 3 anos de efetivo exercício, aprovado no estágio probatório. Só perde o cargo por sentença judicial transitada em julgado, processo administrativo disciplinar ou avaliação periódica de desempenho.' },
  { id: 'starter-lei-05', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, vencimento, remuneração', front: 'Qual é a diferença entre vencimento e remuneração (Lei 8.112/1990)?', back: 'Vencimento é a retribuição pecuniária pelo exercício do cargo, sem acréscimos. Remuneração é o vencimento somado às vantagens pecuniárias permanentes.' },
  { id: 'starter-lei-06', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, reintegração, recondução', front: 'Qual é a diferença entre reintegração e recondução?', back: 'Reintegração: retorno do servidor demitido ilegalmente, com ressarcimento. Recondução: retorno do servidor estável ao cargo anterior, quando é inabilitado no estágio probatório de outro cargo ou o ocupante anterior é reintegrado.' },
  { id: 'starter-lei-07', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, deveres', front: 'Cite três deveres do servidor público (Lei 8.112/1990).', back: 'Exercer com zelo e dedicação as atribuições do cargo; ser leal às instituições; observar as normas legais e regulamentares; cumprir as ordens superiores, salvo quando manifestamente ilegais.' },
  { id: 'starter-lei-08', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, proibições', front: 'Cite três proibições ao servidor público (Lei 8.112/1990).', back: 'Ausentar-se do serviço sem autorização; retirar documento ou objeto da repartição sem autorização; receber propina, comissão ou vantagem indevida; exercer atividade incompatível com o cargo.' },
  { id: 'starter-lei-09', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, penalidades', front: 'Quais são as penalidades disciplinares da Lei 8.112/1990?', back: 'Advertência, suspensão (até 90 dias), demissão, cassação de aposentadoria ou disponibilidade e destituição de cargo em comissão.' },
  { id: 'starter-lei-10', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Lei 8.112, demissão', front: 'Em quais casos a Lei 8.112/1990 prevê demissão?', back: 'Crime contra a administração pública, abandono de cargo, inassiduidade habitual, improbidade administrativa, incontinência pública e conduta escandalosa, insubordinação grave, ofensa física a servidor ou particular, entre outros.' },
  // Língua Portuguesa — 12
{ id: 'starter-port-01', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, interpretação', front: 'Qual é a diferença entre compreensão e interpretação de um texto?', back: 'Compreensão é captar o sentido literal e explícito do texto, o que está escrito. Interpretação é inferir sentidos implícitos, intenções do autor e efeitos de sentido a partir de pistas do texto e do contexto.' },
{ id: 'starter-port-02', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, gêneros textuais', front: 'Como diferenciar tipologia textual de gênero textual?', back: 'Tipologia é a forma de organização do texto, como narração, descrição, dissertação, exposição e injunção. Gênero textual é a forma concreta e socialmente reconhecida, como notícia, carta, edital, crônica ou artigo de opinião.' },
{ id: 'starter-port-03', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, coesão', front: 'O que são coesão e coerência e como a referenciação contribui para elas?', back: 'Coesão é a ligação formal entre as partes do texto, feita por conectivos, pronomes e repetições. Coerência é a unidade lógica e semântica do sentido. A referenciação retoma ou antecipa elementos, como pronomes e expressões nominais, mantendo o texto articulado.' },
{ id: 'starter-port-04', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, classes de palavras', front: 'Qual é o papel das classes de palavras e como se empregam os verbos em um texto?', back: 'As classes de palavras organizam as funções gramaticais: substantivo nomeia, adjetivo caracteriza, verbo expressa ação ou estado, advérbio modifica, entre outras. O verbo deve concordar com o sujeito e ser empregado no tempo e modo adequados ao sentido pretendido.' },
{ id: 'starter-port-05', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, sintaxe', front: 'Como distinguir coordenação de subordinação na sintaxe?', back: 'Coordenação liga orações independentes, com conectivos como e, mas e ou. Subordinação liga uma oração dependente a outra, com valor de substantivo, adjetivo ou advérbio, introduzida por conjunção subordinativa ou pronome relativo.' },
{ id: 'starter-port-06', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, pontuação', front: 'Qual é a função da pontuação em um texto?', back: 'A pontuação marca pausas, organiza as ideias e evita ambiguidades, indicando limites entre orações e períodos. A vírgula separa termos e orações, o ponto final encerra o período, e os dois-pontos introduzem explicação, citação ou enumeração.' },
{ id: 'starter-port-07', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, concordância', front: 'Qual é a regra geral da concordância verbal e nominal?', back: 'Na concordância verbal, o verbo concorda em número e pessoa com o sujeito. Na concordância nominal, adjetivos, artigos e pronomes concordam em gênero e número com o substantivo a que se referem.' },
{ id: 'starter-port-08', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, regência', front: 'O que é regência verbal e nominal?', back: 'Regência é a relação de dependência entre um termo regente e um termo regido, marcada ou não por preposição. A regência verbal diz respeito ao verbo e seus complementos, e a regência nominal diz respeito a nomes, como substantivos e adjetivos, e seus complementos.' },
{ id: 'starter-port-09', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, crase', front: 'Quando ocorre a crase?', back: 'A crase é a fusão da preposição a com o artigo definido feminino a, marcada pelo acento grave, como em ir à escola. Ela só ocorre antes de palavra feminina que admite artigo, e não ocorre antes de verbo, de pronome pessoal ou de palavra masculina.' },
{ id: 'starter-port-10', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, pronomes', front: 'O que é colocação pronominal e quais são suas posições?', back: 'Colocação pronominal é a posição do pronome oblíquo átono em relação ao verbo. As posições são próclise, antes do verbo, ênclise, depois do verbo, e mesóclise, no meio do verbo, usada em futuro do presente e futuro do pretérito.' },
{ id: 'starter-port-11', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, ortografia', front: 'O que abrangem ortografia e semântica?', back: 'Ortografia é o conjunto de regras da escrita correta das palavras, incluindo acentuação e uso de letras. Semântica estuda o sentido das palavras, como sinonímia, antonímia, polissemia, homonímia e paronímia.' },
{ id: 'starter-port-12', exam: 'Compartilhado', subject: 'Língua Portuguesa', tags: 'deck inicial, português, reescrita', front: 'O que é reescrita de frases com equivalência de sentido?', back: 'É reformular uma frase mantendo o mesmo sentido, com troca de estruturas, vocabulário ou ordem dos termos. A reescrita exige preservar a ideia original, a correção gramatical e a pontuação adequada.' },
  // Matemática e Raciocínio Lógico (extra) — 14
{ id: 'starter-mat-11', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, operações', front: 'Como se resolvem operações com frações e números decimais?', back: 'Em frações, soma e subtração exigem denominadores iguais, e multiplicação multiplica numeradores e denominadores. Na divisão de frações, multiplica-se a primeira pelo inverso da segunda. Com decimais, alinham-se as vírgulas na soma e na subtração, e contam-se as casas decimais na multiplicação.' },
{ id: 'starter-mat-12', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, razão e proporção', front: 'O que são razão e proporção?', back: 'Razão é a comparação entre dois números por meio da divisão, como a razão entre 6 e 3, que é 2. Proporção é a igualdade entre duas razões, como 6 dividido por 3 igual a 4 dividido por 2. Em uma proporção, o produto dos meios é igual ao produto dos extremos.' },
{ id: 'starter-mat-13', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, regra de três', front: 'Como se resolve a regra de três simples e a composta?', back: 'Na regra de três simples, montam-se duas grandezas proporcionais e resolve-se por multiplicação cruzada quando são diretamente proporcionais. Se forem inversamente proporcionais, inverte-se uma das razões antes de multiplicar. Na regra de três composta, comparam-se três ou mais grandezas com a grandeza de referência antes de montar a proporção.' },
{ id: 'starter-mat-14', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, porcentagem', front: 'Como se calcula porcentagem?', back: 'Porcentagem é uma fração de denominador 100, como 20 por cento, que é 20 dividido por 100. Para calcular x por cento de um valor, multiplica-se o valor por x e divide-se por 100. Aumentos e descontos percentuais aplicam-se sobre o valor original.' },
{ id: 'starter-mat-15', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, médias', front: 'Como se calculam a média aritmética e a média ponderada?', back: 'A média aritmética é a soma dos valores dividida pela quantidade de valores. A média ponderada é a soma dos produtos de cada valor pelo seu peso, dividida pela soma dos pesos. A média ponderada é usada quando os valores têm importâncias diferentes.' },
{ id: 'starter-mat-16', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, equações', front: 'O que são equações e funções?', back: 'Equação é uma igualdade com incógnita, como 2x mais 3 igual a 9, cuja solução é o valor que torna a igualdade verdadeira. Função é uma relação que associa cada elemento de um conjunto a um único elemento de outro, como f de x igual a 2x mais 1. Na função do primeiro grau, o gráfico é uma reta, e na do segundo grau, uma parábola.' },
{ id: 'starter-mat-17', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, lógica proposicional', front: 'O que são proposições, conectivos e tabelas-verdade?', back: 'Proposição é uma frase declarativa que pode ser verdadeira ou falsa. Conectivos ligam proposições, como e, ou, se então e se e somente se. A tabela-verdade lista todas as combinações de valores lógicos e o valor resultante de cada proposição composta.' },
{ id: 'starter-mat-18', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, negação', front: 'Como se negam proposições com e e ou, e o que são equivalências lógicas?', back: 'Pela lei de De Morgan, a negação de p e q é não p ou não q, e a negação de p ou q é não p e não q. A negação de se p então q é p e não q. Duas proposições são equivalentes quando têm a mesma tabela-verdade, e um argumento é válido quando a conclusão segue das premissas.' },
{ id: 'starter-mat-19', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, combinatória', front: 'Qual é a diferença entre arranjo, permutação e combinação?', back: 'Permutação é o número de ordenações de n elementos, dado por n fatorial. Arranjo conta grupos ordenados de p elementos entre n, dado por n fatorial dividido por n menos p fatorial. Combinação conta grupos não ordenados de p elementos entre n, dado por n fatorial dividido por p fatorial vezes n menos p fatorial.' },
{ id: 'starter-mat-20', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, probabilidade', front: 'Como se calcula a probabilidade de um evento?', back: 'A probabilidade é P igual a casos favoráveis dividido por casos possíveis, quando todos os resultados são igualmente prováveis. O valor varia de 0 a 1, e pode ser expresso em porcentagem. A probabilidade do evento complementar é 1 menos a probabilidade do evento.' },
{ id: 'starter-mat-21', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, sistemas lineares', front: 'O que é um sistema linear e como ele pode ser resolvido?', back: 'Sistema linear é um conjunto de equações do primeiro grau com as mesmas incógnitas. Ele pode ser resolvido por substituição, adição ou escalonamento. Um sistema pode ter uma única solução, infinitas soluções ou nenhuma solução.' },
{ id: 'starter-mat-22', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, MDC e MMC', front: 'O que são divisibilidade, MDC e MMC?', back: 'Um número é divisível por outro quando a divisão é exata, com resto zero. MDC é o maior divisor comum entre dois ou mais números. MMC é o menor múltiplo comum entre dois ou mais números, usado para somar frações com denominadores diferentes.' },
{ id: 'starter-mat-23', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, estatística', front: 'O que são média, moda e mediana na estatística descritiva?', back: 'Média é a soma dos valores dividida pela quantidade de valores. Moda é o valor que mais se repete no conjunto. Mediana é o valor central quando os dados estão ordenados, e tabelas e gráficos organizam e apresentam os dados.' },
{ id: 'starter-mat-24', exam: 'Compartilhado', subject: 'Matemática e Raciocínio Lógico', tags: 'deck inicial, matemática, equivalência de capitais', front: 'Quando dois capitais são equivalentes?', back: 'Dois capitais são equivalentes quando têm o mesmo valor em uma mesma data focal, considerada a mesma taxa de juros. Para comparar capitais em datas diferentes, é preciso trazê-los ou levá-los para a mesma data focal. A equivalência de capitais é a base para comparar propostas de pagamento e renegociar dívidas.' },
  // SFN (extra) — 8
{ id: 'starter-sfn-11', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, instituições financeiras', front: 'Qual é a diferença entre instituições financeiras públicas e privadas?', back: 'As públicas são controladas pelo Estado e atuam em políticas públicas e desenvolvimento, como os bancos públicos federais. As privadas são controladas por capital privado e atuam com fins lucrativos no mercado. Ambas são autorizadas e fiscalizadas pelo Banco Central.' },
{ id: 'starter-sfn-12', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, bancos', front: 'Qual é a diferença entre banco comercial, banco múltiplo e banco de investimento?', back: 'Banco comercial capta depósitos à vista e concede crédito de curto e médio prazo. Banco de investimento capta depósitos a prazo e financia investimentos de médio e longo prazo. Banco múltiplo reúne várias carteiras, como comercial e de investimento, numa mesma instituição.' },
{ id: 'starter-sfn-13', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, instituições de pagamento', front: 'O que são instituições de pagamento?', back: 'São instituições que prestam serviços de pagamento, como emissão de moeda eletrônica e gestão de contas de pagamento. Elas não são bancos e não podem captar depósitos à vista do público como os bancos comerciais. São autorizadas e supervisionadas pelo Banco Central.' },
{ id: 'starter-sfn-14', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, mercados', front: 'Quais são os quatro segmentos do mercado financeiro e o que cada um negocia?', back: 'O mercado monetário negocia recursos de curtíssimo prazo e liquidez. O mercado de crédito negocia empréstimos e financiamentos. O mercado de capitais negocia valores mobiliários de médio e longo prazo, como ações e debêntures. O mercado cambial negocia moedas estrangeiras.' },
{ id: 'starter-sfn-15', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, SPB', front: 'O que é o Sistema de Pagamentos Brasileiro (SPB)?', back: 'É o conjunto de regras, procedimentos e sistemas que permite a transferência de recursos e a liquidação de pagamentos no país. Ele garante que pagamentos como TED, Pix e boletos sejam liquidados com segurança. É regulado e supervisionado pelo Banco Central.' },
{ id: 'starter-sfn-16', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, correspondentes bancários', front: 'O que são correspondentes bancários e quais são os novos modelos de negócio no setor?', back: 'Correspondentes bancários são estabelecimentos contratados por bancos para prestar serviços, como recebimento de contas e abertura de contas, fora da agência. Novos modelos incluem fintechs, bancos digitais e plataformas que oferecem serviços financeiros por meios eletrônicos. Eles ampliam o acesso a serviços financeiros com menor custo operacional.' },
{ id: 'starter-sfn-17', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, blockchain', front: 'O que são blockchain e criptoativos e quais são suas aplicações no mercado financeiro?', back: 'Blockchain é um registro digital distribuído e encadeado, que torna as transações verificáveis e difíceis de alterar. Criptoativos são ativos digitais registrados em blockchain, como criptomoedas e tokens. No mercado financeiro, são usados em pagamentos, tokenização de ativos e registros de operações.' },
{ id: 'starter-sfn-18', exam: 'BNB', subject: 'Conhecimentos Bancários – SFN e mercado financeiro', tags: 'deck inicial, SFN, segurança cibernética', front: 'O que a Resolução CMN 4.893/2021 trata sobre segurança cibernética no mercado financeiro?', back: 'A Resolução CMN 4.893/2021 estabelece a política de segurança cibernética para as instituições financeiras. Ela exige medidas de prevenção, detecção e resposta a incidentes cibernéticos e a proteção de dados e sistemas. O objetivo é preservar a continuidade dos serviços e a confiança no sistema financeiro.' },
  // Produtos bancários (extra) — 4
{ id: 'starter-prod-11', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos e serviços, depósitos', front: 'Qual é a diferença entre depósito à vista e depósito a prazo?', back: 'Depósito à vista é o dinheiro em conta corrente, disponível para saque imediato e sem prazo de vencimento. Depósito a prazo é aplicado por um período determinado, como CDB e RDB, com remuneração e resgate conforme o prazo contratado. O depósito à vista movimenta a conta corrente, enquanto o a prazo é uma aplicação.' },
{ id: 'starter-prod-12', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos e serviços, cobrança', front: 'O que é a cobrança bancária e quais são as principais formas de transferência de recursos?', back: 'Cobrança bancária é o serviço em que o banco recebe valores por conta do cliente, como boletos de produtos ou serviços vendidos. As principais transferências são TED e Pix, além de transferências internas entre contas do mesmo banco. Cada meio tem regras próprias de prazo e de horário de liquidação.' },
{ id: 'starter-prod-13', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos e serviços, produtos de crédito', front: 'Quais são os principais produtos de crédito e serviços bancários oferecidos aos clientes?', back: 'Os produtos de crédito incluem empréstimos, financiamentos, cheque especial, cartão de crédito e desconto de títulos. Os serviços bancários incluem contas, transferências, pagamentos, cobrança e custódia. O banco combina produtos e serviços conforme o perfil e a necessidade do cliente.' },
{ id: 'starter-prod-14', exam: 'BNB', subject: 'Conhecimentos Bancários – produtos e serviços', tags: 'deck inicial, produtos e serviços, relacionamento', front: 'O que envolve o relacionamento com clientes e os canais de atendimento bancário?', back: 'Envolve conhecer o perfil do cliente, oferecer produtos adequados e prestar atendimento com qualidade e transparência. Os canais incluem agências, internet banking, aplicativo, caixas eletrônicos, telefone e correspondentes bancários. Um bom relacionamento aumenta a satisfação e a fidelização do cliente.' },
  // Crédito (extra) — 7
{ id: 'starter-cred-11', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito e financiamento, crédito', front: 'O que é crédito e quais são suas principais modalidades?', back: 'Crédito é a cessão temporária de recursos, com a promessa de devolução acrescida de juros. Suas modalidades incluem empréstimos, financiamentos, descontos, cheque especial, cartão de crédito e crédito rural. Cada modalidade tem prazo, garantia e finalidade próprios.' },
{ id: 'starter-cred-12', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito e financiamento, análise cadastral', front: 'O que é a análise cadastral na concessão de crédito?', back: 'É a verificação dos dados do cliente, como identificação, renda, histórico de pagamentos e restrições cadastrais. Ela avalia a capacidade de pagamento e o risco de inadimplência antes da liberação do crédito. Com base nela, o banco define limite, prazo, taxa e garantias.' },
{ id: 'starter-cred-13', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito e financiamento, riscos', front: 'Quais são os riscos de crédito, de mercado, de liquidez e operacional?', back: 'Risco de crédito é a possibilidade de o devedor não pagar. Risco de mercado é a perda por variação de preços, taxas de juros ou câmbio. Risco de liquidez é a dificuldade de honrar obrigações por falta de recursos disponíveis. Risco operacional é a perda por falhas de processos, pessoas, sistemas ou eventos externos.' },
{ id: 'starter-cred-14', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito e financiamento, empréstimos', front: 'Qual é a diferença entre empréstimo, financiamento e desconto?', back: 'Empréstimo é a cessão de recursos sem destinação específica definida em contrato. Financiamento é o crédito com destinação específica, como compra de imóvel ou veículo. Desconto é a antecipação de um título a receber, com abatimento de juros e encargos pelo período antecipado.' },
{ id: 'starter-cred-15', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito e financiamento, factoring', front: 'O que é factoring?', back: 'Factoring é a operação em que uma empresa vende seus recebíveis, como duplicatas, a uma empresa de fomento mercantil. A empresa recebe o valor antecipado, com desconto, e a empresa de fomento passa a receber dos devedores. É uma forma de antecipar recebíveis e melhorar o fluxo de caixa.' },
{ id: 'starter-cred-16', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito e financiamento, garantias reais', front: 'O que são hipoteca e penhor como garantias de crédito?', back: 'Hipoteca é a garantia real sobre bem imóvel, que permanece com o devedor, mas responde pela dívida se houver inadimplência. Penhor é a garantia real sobre bem móvel, como máquinas, veículos ou mercadorias. A alienação fiduciária, já estudada, transfere a propriedade do bem ao credor até a quitação da dívida.' },
{ id: 'starter-cred-17', exam: 'BNB', subject: 'Conhecimentos Bancários – crédito e financiamento', tags: 'deck inicial, crédito e financiamento, crédito industrial', front: 'O que são crédito industrial, crédito comercial e crédito de serviços?', back: 'Crédito industrial financia a produção e o capital de giro da indústria. Crédito comercial financia a compra e venda de mercadorias no comércio. Crédito de serviços financia as atividades de empresas prestadoras de serviços. Cada um atende a necessidade de capital de giro ou investimento do setor.' },
  // BNB instituição, ética e atualidades — 10
{ id: 'starter-bnb-inst-01', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, BNB', front: 'Qual é a história, a missão e a atuação regional do BNB?', back: 'O BNB foi criado em 1952, com sede em Fortaleza, como banco de desenvolvimento do Nordeste. Sua missão é promover o desenvolvimento regional, com crédito e apoio a empresas e produtores da região. Ele atua principalmente nos estados do Nordeste.' },
{ id: 'starter-bnb-inst-02', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, Código de Conduta', front: 'O que é o Código de Conduta do BNB?', back: 'É o conjunto de normas de ética e conduta que orienta o comportamento de empregados, gestores e colaboradores do BNB. Ele estabelece valores, deveres e vedações, como agir com integridade, transparência e respeito. Seu descumprimento pode gerar medidas disciplinares.' },
{ id: 'starter-bnb-inst-03', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, responsabilidade socioambiental', front: 'O que é responsabilidade socioambiental para um banco?', back: 'É o compromisso de considerar os impactos sociais e ambientais de suas atividades e de seu crédito. O banco avalia riscos socioambientais, apoia projetos sustentáveis e promove inclusão e desenvolvimento. A responsabilidade socioambiental faz parte da gestão e da reputação da instituição.' },
{ id: 'starter-bnb-inst-04', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, PRSAC', front: 'O que é a PRSAC?', back: 'PRSAC é a Política de Responsabilidade Socioambiental e Climática, que orienta a gestão dos riscos e das oportunidades socioambientais e climáticas de uma instituição financeira. Ela define diretrizes para incorporar critérios socioambientais e climáticos nas decisões e nos negócios.' },
{ id: 'starter-bnb-inst-05', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, ESG', front: 'O que são ESG ou ASG e governança corporativa?', back: 'ESG, ou ASG em português, reúne critérios ambientais, sociais e de governança na avaliação de empresas e investimentos. Governança corporativa é o conjunto de práticas de gestão, transparência e controle que orienta a administração da empresa. Juntos, eles buscam decisões mais responsáveis e sustentáveis.' },
{ id: 'starter-bnb-inst-06', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, integridade', front: 'O que é integridade e como se previne a corrupção nas instituições?', back: 'Integridade é agir com honestidade, ética e em conformidade com leis e normas. A prevenção à corrupção inclui controles internos, canais de denúncia, treinamento e análise de parceiros. A Lei Anticorrupção 12.846/2013 responsabiliza empresas por atos de corrupção.' },
{ id: 'starter-bnb-inst-07', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, desenvolvimento regional', front: 'Como o crédito contribui para o desenvolvimento regional e a inclusão financeira?', back: 'O crédito financia empresas, produtores e empreendedores, gerando emprego e renda na região. A inclusão financeira leva serviços bancários a pessoas e negócios antes fora do sistema financeiro. Juntos, crédito e inclusão reduzem desigualdades regionais e ampliam oportunidades.' },
{ id: 'starter-bnb-inst-08', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, programas do BNB', front: 'Quais são os programas e as linhas de atuação do BNB?', back: 'O BNB atua com linhas de crédito para empresas, produtores rurais, microempreendedores e projetos de infraestrutura e inovação. Seus programas apoiam o desenvolvimento regional, o agronegócio, o comércio, a indústria e os serviços. As linhas variam conforme o público, a finalidade e o prazo do financiamento.' },
{ id: 'starter-bnb-inst-09', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, atualidades', front: 'O que são bancos digitais e como a transformação digital muda o setor bancário?', back: 'Bancos digitais oferecem serviços bancários por canais eletrônicos, sem agências físicas tradicionais. A transformação digital usa tecnologia para agilizar atendimento, pagamentos e crédito, com menor custo operacional. Ela aumenta a concorrência e amplia o acesso a serviços financeiros.' },
{ id: 'starter-bnb-inst-10', exam: 'BNB', subject: 'Conhecimentos Bancários – instituição, ética e atualidades', tags: 'deck inicial, instituição, setor público', front: 'Quais são os fundamentos das operações de crédito do setor público?', back: 'Operações de crédito do setor público são financiamentos concedidos a estados, municípios e entes públicos para investimentos e projetos. Elas seguem regras fiscais e de responsabilidade na gestão pública, com análise de capacidade de pagamento. O objetivo é financiar obras e serviços públicos sem comprometer o equilíbrio fiscal.' },
  // Direito Constitucional e Administrativo (extra) — 11
{ id: 'starter-lei-11', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, princípios fundamentais', front: 'Quais são os fundamentos da República Federativa do Brasil, conforme o art. 1º da Constituição Federal?', back: 'Os fundamentos são a soberania, a cidadania, a dignidade da pessoa humana, os valores sociais do trabalho e da livre iniciativa e o pluralismo político. O parágrafo único do art. 1º estabelece que todo o poder emana do povo, que o exerce por meio de representantes eleitos ou diretamente.' },
{ id: 'starter-lei-12', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, direitos fundamentais', front: 'O que são os direitos e garantias fundamentais na Constituição Federal?', back: 'São os direitos previstos no Título II da Constituição, que protegem a liberdade, a igualdade, a segurança e a dignidade das pessoas contra abusos do Estado e de terceiros. Eles abrangem os direitos individuais e coletivos, os direitos sociais, os direitos de nacionalidade e os direitos políticos.' },
{ id: 'starter-lei-13', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, direitos sociais', front: 'Qual é a diferença entre direitos individuais, coletivos e sociais?', back: 'Os direitos individuais protegem a liberdade e a igualdade de cada pessoa, como a vida, a liberdade de expressão e a propriedade. Os direitos coletivos protegem grupos, como o direito de reunião e de associação. Os direitos sociais garantem condições mínimas de vida digna, como educação, saúde, trabalho, moradia e previdência social.' },
{ id: 'starter-lei-14', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, organização do Estado', front: 'Como é a organização do Estado brasileiro segundo a Constituição Federal?', back: 'O Brasil é uma República Federativa formada pela união indissolúvel da União, dos Estados, do Distrito Federal e dos Municípios. Cada ente federativo possui autonomia política, administrativa e financeira, dentro dos limites estabelecidos pela Constituição.' },
{ id: 'starter-lei-15', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Poderes', front: 'Quais são os Poderes da União e qual é a relação entre eles?', back: 'Os Poderes da União são o Legislativo, o Executivo e o Judiciário. Conforme o art. 2º da Constituição, eles são independentes e harmônicos entre si, exercendo suas funções próprias e controlando-se mutuamente pelo sistema de freios e contrapesos.' },
{ id: 'starter-lei-16', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, Administração Pública', front: 'Quais são os princípios da Administração Pública previstos no art. 37 da Constituição Federal?', back: 'A Administração Pública direta e indireta deve obedecer aos princípios da legalidade, impessoalidade, moralidade, publicidade e eficiência, resumidos na sigla LIMPE. Esses princípios valem para a União, os Estados, o Distrito Federal e os Municípios.' },
{ id: 'starter-lei-17', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, princípios', front: 'Além do LIMPE, quais são outros princípios importantes da Administração Pública?', back: 'Entre os princípios implícitos estão a razoabilidade e a proporcionalidade, que exigem decisões adequadas e equilibradas, e a supremacia do interesse público sobre o interesse privado. Também se destaca a indisponibilidade do interesse público, que impede o administrador de abrir mão de interesses da coletividade.' },
{ id: 'starter-lei-18', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, atos administrativos', front: 'Quais são os requisitos e os atributos dos atos administrativos?', back: 'Os requisitos do ato administrativo são competência, finalidade, forma, motivo e objeto. Seus atributos são a presunção de legitimidade e veracidade, a imperatividade, a autoexecutoriedade e a tipicidade.' },
{ id: 'starter-lei-19', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, espécies de atos', front: 'Como se classificam os atos administrativos quanto ao grau de liberdade e quanto ao conteúdo?', back: 'Quanto ao grau de liberdade, os atos podem ser vinculados, quando a lei define todos os seus elementos, ou discricionários, quando a lei deixa margem de escolha ao administrador. Quanto ao conteúdo, as principais espécies são os atos normativos, ordinatórios, negociais, enunciativos e punitivos.' },
{ id: 'starter-lei-20', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, anulação', front: 'Qual é a diferença entre anulação, revogação e convalidação do ato administrativo?', back: 'A anulação desfaz um ato ilegal e, em regra, tem efeitos retroativos. A revogação desfaz um ato legal que se tornou inconveniente ou inoportuno, com efeitos apenas para o futuro. A convalidação sana um vício sanável de um ato, mantendo-o válido.' },
{ id: 'starter-lei-21', exam: 'BCB', subject: 'Direito Constitucional e Administrativo', tags: 'deck inicial, agentes públicos', front: 'Quem são os agentes públicos e como se classificam?', back: 'Agentes públicos são todas as pessoas que exercem função pública, ainda que temporariamente ou sem remuneração. Eles se classificam em agentes políticos, servidores públicos, militares e particulares em colaboração com o Poder Público.' },
  // Letramento em Tecnologia — 24
{ id: 'starter-tec-01', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, SGBD', front: 'O que é um SGBD?', back: 'Sistema de Gerenciamento de Banco de Dados é o software que gerencia o armazenamento, a consulta e a segurança dos dados, permitindo criar, alterar e consultar bancos por meio de linguagens como SQL.' },
{ id: 'starter-tec-02', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, tabelas', front: 'O que são tabelas, registros, campos e atributos em um banco de dados?', back: 'Uma tabela é um conjunto de registros, que são as linhas; cada registro é formado por campos, que são as colunas e representam os atributos da entidade, como nome e CPF de um cliente.' },
{ id: 'starter-tec-03', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, chaves', front: 'Qual é a diferença entre chave primária e chave estrangeira?', back: 'A chave primária identifica unicamente cada registro de uma tabela e não pode se repetir nem ser nula; a chave estrangeira é um campo que referencia a chave primária de outra tabela, criando o vínculo entre elas.' },
{ id: 'starter-tec-04', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, relacionamentos', front: 'O que são relacionamentos e cardinalidade em um banco de dados?', back: 'Relacionamento liga tabelas por meio de chaves, e a cardinalidade indica quantos registros de uma tabela se relacionam com os da outra, como 1 para 1, 1 para N ou N para N.' },
{ id: 'starter-tec-05', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, CRUD', front: 'O que são as operações CRUD?', back: 'CRUD são as quatro operações básicas sobre dados: Create, Read, Update e Delete, ou seja, criar, ler, atualizar e excluir registros, correspondendo em SQL a INSERT, SELECT, UPDATE e DELETE.' },
{ id: 'starter-tec-06', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, SQL', front: 'Para que servem os comandos SELECT, INSERT, UPDATE e DELETE em SQL?', back: 'SELECT consulta dados, INSERT insere novos registros, UPDATE altera registros existentes e DELETE remove registros; UPDATE e DELETE sem WHERE afetam toda a tabela, por isso exigem atenção.' },
{ id: 'starter-tec-07', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, SQL', front: 'Qual é a diferença entre WHERE, ORDER BY, GROUP BY e HAVING em SQL?', back: 'WHERE filtra linhas antes do agrupamento, ORDER BY ordena o resultado, GROUP BY agrupa linhas por valores iguais e HAVING filtra os grupos já formados, geralmente com funções de agregação como COUNT e SUM.' },
{ id: 'starter-tec-08', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, JOIN', front: 'O que são JOIN e subconsultas em SQL?', back: 'JOIN combina linhas de duas ou mais tabelas por uma condição, como o INNER JOIN, que retorna só os registros com correspondência nas duas tabelas; subconsulta é uma consulta dentro de outra, usada em WHERE ou FROM para filtrar ou calcular valores.' },
{ id: 'starter-tec-09', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, NoSQL', front: 'Qual é a diferença entre bancos de dados relacionais e NoSQL?', back: 'Bancos relacionais organizam dados em tabelas com esquema fixo e SQL, garantindo integridade por meio de chaves; bancos NoSQL armazenam dados em documentos, chave-valor ou grafos, com esquema flexível e alta escalabilidade para grandes volumes.' },
{ id: 'starter-tec-10', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, normalização', front: 'O que são integridade, redundância e normalização em bancos de dados?', back: 'Integridade garante dados consistentes e válidos por meio de chaves e restrições; redundância é a repetição desnecessária de dados, que a normalização reduz ao organizar as tabelas para evitar anomalias de inserção, atualização e exclusão.' },
{ id: 'starter-tec-11', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, tríade CID', front: 'O que é a tríade CID da segurança da informação?', back: 'Confidencialidade garante que só pessoas autorizadas acessem a informação, integridade garante que ela não seja alterada indevidamente e disponibilidade garante o acesso quando necessário.' },
{ id: 'starter-tec-12', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, autenticação', front: 'Qual é a diferença entre autenticação, autorização e controle de acesso?', back: 'Autenticação verifica quem é o usuário, geralmente por senha; autorização define o que ele pode fazer após ser autenticado; controle de acesso aplica essas permissões a sistemas e dados.' },
{ id: 'starter-tec-13', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, MFA', front: 'O que são autenticação multifator e biometria?', back: 'Autenticação multifator exige dois ou mais fatores de categorias diferentes, como algo que se sabe, algo que se tem e algo que se é; biometria usa características físicas, como impressão digital, como fator de autenticação.' },
{ id: 'starter-tec-14', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, malware', front: 'O que são malware, ransomware, phishing e engenharia social?', back: 'Malware é um software malicioso, como vírus e trojan; ransomware sequestra dados exigindo resgate; phishing é um golpe por mensagem falsa para roubar credenciais; engenharia social manipula pessoas para obter acesso ou informações.' },
{ id: 'starter-tec-15', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, criptografia', front: 'Para que servem antivírus, firewall e criptografia?', back: 'Antivírus detecta e remove programas maliciosos; firewall controla o tráfego de rede, bloqueando acessos não autorizados; criptografia transforma dados em formato ilegível sem a chave, protegendo o sigilo em trânsito e em repouso.' },
{ id: 'starter-tec-16', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, backup', front: 'Qual é a importância de backup, atualização e resposta a incidentes?', back: 'Backup é a cópia de segurança dos dados para recuperação após perda ou ataque; atualizações corrigem vulnerabilidades; resposta a incidentes é o processo de identificar, conter, corrigir e registrar um evento de segurança.' },
{ id: 'starter-tec-17', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, LGPD', front: 'O que estabelece a LGPD sobre a proteção de dados pessoais?', back: 'A Lei 13.709/2018 regula o tratamento de dados pessoais no Brasil e prevê direitos ao titular, bases legais para o tratamento e a ANPD como autoridade responsável pela fiscalização; dados sensíveis, como saúde e origem racial, recebem proteção reforçada.' },
{ id: 'starter-tec-18', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, IA', front: 'Qual é a diferença entre Inteligência Artificial, Machine Learning e Deep Learning?', back: 'Inteligência Artificial é o campo que busca sistemas capazes de realizar tarefas que exigiriam inteligência humana; Machine Learning é um subcampo que aprende padrões a partir de dados; Deep Learning usa redes neurais profundas, um tipo de Machine Learning.' },
{ id: 'starter-tec-19', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, aprendizado de máquina', front: 'Qual é a diferença entre aprendizado supervisionado, não supervisionado e por reforço?', back: 'No supervisionado, o modelo aprende com dados rotulados, como classificar e-mails como spam; no não supervisionado, ele encontra padrões sem rótulos, como agrupar clientes; no por reforço, ele aprende por tentativa e recompensa, como em jogos.' },
{ id: 'starter-tec-20', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, modelos', front: 'Qual é o papel das etapas de treinamento, validação e teste de um modelo de IA?', back: 'O treinamento ajusta o modelo com dados conhecidos, a validação avalia e ajusta hiperparâmetros em dados separados e o teste mede o desempenho final em dados nunca vistos, para verificar a generalização.' },
{ id: 'starter-tec-21', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, LLM', front: 'O que são IA generativa e grandes modelos de linguagem (LLMs)?', back: 'IA generativa cria novos conteúdos, como textos e imagens, a partir de padrões aprendidos; grandes modelos de linguagem, os LLMs, são modelos treinados com enormes volumes de texto para gerar e compreender linguagem natural.' },
{ id: 'starter-tec-22', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, prompts', front: 'O que é engenharia de prompts?', back: 'Engenharia de prompts é a prática de formular instruções claras e bem estruturadas para modelos de linguagem, definindo contexto, tarefa e formato esperado para melhorar a qualidade da resposta.' },
{ id: 'starter-tec-23', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, alucinações', front: 'O que são alucinações, vieses e limitações de IA?', back: 'Alucinação é quando o modelo gera informação falsa com aparência de verdade; viés é a tendência herdada de dados de treinamento desequilibrados; por isso, as respostas de IA devem ser verificadas antes do uso.' },
{ id: 'starter-tec-24', exam: 'BCB', subject: 'Letramento em Tecnologia', tags: 'deck inicial, tecnologia, ética em IA', front: 'Quais princípios regem o uso ético da Inteligência Artificial?', back: 'O uso ético de IA exige proteger dados pessoais, explicar como as decisões são tomadas, evitar discriminação e manter supervisão humana, especialmente em decisões que afetam pessoas.' },
  // Gestão Pública — 12
{ id: 'starter-gestpub-01', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, Estado', front: 'Qual é a diferença entre Estado, governo e sociedade?', back: 'O Estado é a organização política soberana formada por povo, território e governo. O governo é o conjunto de órgãos e agentes que exercem o poder estatal em um período. A sociedade é o conjunto de cidadãos e grupos que vivem sob esse Estado e participam da vida coletiva.' },
{ id: 'starter-gestpub-02', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, modelos', front: 'Quais são as características dos modelos patrimonialista, burocrático e gerencial de Administração Pública?', back: 'No patrimonialismo não há separação clara entre o patrimônio público e o privado do governante. O modelo burocrático baseia-se em regras formais, hierarquia e impessoalidade. O modelo gerencial busca eficiência, resultados e foco no cidadão, com maior flexibilidade administrativa.' },
{ id: 'starter-gestpub-03', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, estratégia', front: 'O que é administração estratégica no setor público?', back: 'É o processo de definir missão, visão, objetivos e ações de longo prazo para a organização pública. Envolve análise do ambiente interno e externo e acompanhamento dos resultados. Seu objetivo é orientar decisões e recursos para cumprir a missão institucional com eficiência.' },
{ id: 'starter-gestpub-04', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, organização administrativa', front: 'Como se compõem a administração direta e a administração indireta?', back: 'A administração direta é formada pelos órgãos dos Poderes, sem personalidade jurídica própria. A administração indireta é formada por entidades com personalidade jurídica própria: autarquias, fundações públicas, empresas públicas e sociedades de economia mista.' },
{ id: 'starter-gestpub-05', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, descentralização', front: 'O que diferencia centralização de descentralização administrativa?', back: 'Centralização é quando a execução de uma atividade fica concentrada no órgão central da administração direta. Descentralização é a transferência da execução para outra pessoa jurídica, como uma entidade da administração indireta, ou para outro ente federativo.' },
{ id: 'starter-gestpub-06', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, desconcentração', front: 'O que diferencia concentração de desconcentração administrativa?', back: 'Concentração é quando as competências ficam reunidas em um mesmo órgão ou nível hierárquico. Desconcentração é a distribuição de competências dentro da mesma pessoa jurídica, criando órgãos subordinados sem personalidade jurídica própria.' },
{ id: 'starter-gestpub-07', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, agentes públicos', front: 'Quem são os agentes públicos?', back: 'São as pessoas físicas que exercem funções públicas em nome do Estado, com ou sem vínculo permanente. Incluem servidores, empregados públicos, agentes políticos e particulares em colaboração com o poder público. Atuam sob os princípios da Administração Pública, como legalidade e impessoalidade.' },
{ id: 'starter-gestpub-08', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, atendimento ao cidadão', front: 'Quais são os princípios do bom atendimento ao cidadão no serviço público?', back: 'Atender com cortesia, clareza, agilidade e respeito, ouvindo a demanda antes de responder. Prestar informações corretas e completas e orientar sobre prazos e procedimentos. Tratar todos com impessoalidade e acessibilidade, sem discriminação.' },
{ id: 'starter-gestpub-09', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, governança', front: 'O que é governança pública?', back: 'É o conjunto de mecanismos de liderança, estratégia e controle que orientam a gestão pública. Busca avaliar, direcionar e monitorar a atuação da administração para gerar valor público. Envolve transparência, prestação de contas e participação social.' },
{ id: 'starter-gestpub-10', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, comunicação', front: 'Qual é a importância da comunicação organizacional no setor público?', back: 'A comunicação organizacional integra os servidores, alinha informações e fortalece a cultura institucional. Ela também aproxima o órgão do cidadão, com informações claras sobre serviços e direitos. Falhas de comunicação geram retrabalho, conflitos e perda de confiança.' },
{ id: 'starter-gestpub-11', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, relacionamento', front: 'O que caracteriza um bom relacionamento interpessoal no trabalho?', back: 'É marcado por respeito, empatia, escuta ativa e comunicação clara entre colegas e chefias. Envolve cooperação, confiança e capacidade de lidar com diferenças sem personalizar conflitos. Um bom relacionamento melhora o clima organizacional e a produtividade.' },
{ id: 'starter-gestpub-12', exam: 'BCB', subject: 'Gestão Pública', tags: 'deck inicial, gestão pública, conflitos', front: 'Como deve ser feita a gestão de conflitos no ambiente de trabalho?', back: 'Identificando as causas do conflito e ouvindo as partes envolvidas com imparcialidade. Buscando soluções por meio do diálogo e da negociação, com foco no interesse comum e nos objetivos da equipe. Quando necessário, cabe à chefia mediar e registrar os encaminhamentos acordados.' },
  // Gestão de Pessoas — 11
{ id: 'starter-gpess-01', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, modelos', front: 'Quais são os principais modelos de gestão de pessoas?', back: 'O modelo tradicional trata as pessoas como recursos a serem controlados por normas e rotinas. O modelo estratégico alinha a gestão de pessoas aos objetivos da organização e valoriza competências. Modelos mais atuais enfatizam desenvolvimento, engajamento e gestão por competências.' },
{ id: 'starter-gpess-02', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, recrutamento', front: 'Qual é a diferença entre recrutamento e seleção?', back: 'Recrutamento é a atração de candidatos para uma vaga, por fontes internas ou externas. Seleção é a escolha do candidato mais adequado, por meio de provas, entrevistas e outras técnicas. No setor público, o ingresso em cargo efetivo ocorre por concurso público.' },
{ id: 'starter-gpess-03', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, benefícios', front: 'O que são benefícios no contexto da gestão de pessoas?', back: 'São vantagens oferecidas além da remuneração, como auxílio-alimentação, plano de saúde e auxílio-transporte. Podem ser obrigatórios, previstos em lei ou norma, ou espontâneos, concedidos pela organização. Seu objetivo é atrair, reter e motivar pessoas.' },
{ id: 'starter-gpess-04', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, qualidade de vida', front: 'O que envolve a saúde, a segurança e a qualidade de vida no trabalho?', back: 'Envolve prevenir doenças e acidentes, com condições seguras e ergonômicas de trabalho. Inclui também ações de bem-estar físico e mental, como pausas, ginástica laboral e apoio psicossocial. Um ambiente saudável reduz afastamentos e melhora o desempenho.' },
{ id: 'starter-gpess-05', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, avaliação de desempenho', front: 'Para que serve a avaliação de desempenho?', back: 'Serve para medir o desempenho do servidor ou empregado em relação a metas e competências esperadas. Seus resultados orientam feedback, treinamento, reconhecimento e decisões de gestão. Deve ser baseada em critérios claros e conhecidos previamente.' },
{ id: 'starter-gpess-06', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, feedback', front: 'O que caracteriza um bom feedback no trabalho?', back: 'É específico, baseado em fatos e comportamentos observáveis, e não em julgamentos pessoais. Deve ser dado com regularidade, em momento adequado e com sugestões de melhoria. O bom feedback reconhece acertos e orienta o desenvolvimento.' },
{ id: 'starter-gpess-07', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, equipe', front: 'O que caracteriza o trabalho em equipe eficaz?', back: 'É marcado por objetivos comuns, papéis claros e comunicação aberta entre os membros. Envolve cooperação, confiança e responsabilidade compartilhada pelos resultados. Equipes eficazes aproveitam a diversidade de habilidades e resolvem problemas em conjunto.' },
{ id: 'starter-gpess-08', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, produtividade', front: 'O que é gestão por resultados e como ela se relaciona com a produtividade?', back: 'Gestão por resultados é a administração orientada a metas e indicadores, com foco no que é entregue. Produtividade é a relação entre os resultados obtidos e os recursos utilizados. A gestão por resultados busca aumentar a produtividade sem perder a qualidade do serviço.' },
{ id: 'starter-gpess-09', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, treinamento', front: 'Qual é a diferença entre treinamento e desenvolvimento de pessoas?', back: 'Treinamento é a aprendizagem voltada para o desempenho atual, com foco em habilidades específicas do cargo. Desenvolvimento é um processo mais amplo e de longo prazo, voltado ao crescimento profissional e à preparação para novos desafios. Ambos fazem parte da educação corporativa.' },
{ id: 'starter-gpess-10', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, educação corporativa', front: 'O que é educação corporativa?', back: 'É a estratégia de aprendizagem contínua alinhada aos objetivos da organização. Vai além de cursos pontuais e inclui trilhas de aprendizagem, mentoria e compartilhamento de conhecimento. Seu objetivo é desenvolver competências que sustentem os resultados institucionais.' },
{ id: 'starter-gpess-11', exam: 'BCB', subject: 'Gestão de Pessoas', tags: 'deck inicial, gestão de pessoas, indicadores', front: 'Para que servem os indicadores e os dados de RH?', back: 'Servem para medir e acompanhar aspectos como rotatividade, absenteísmo, tempo de preenchimento de vagas e satisfação dos servidores. Permitem decisões baseadas em evidências e o acompanhamento de metas. Devem ser coletados com regularidade e interpretados em conjunto com o contexto.' },
  // Gestão Logística e Patrimonial — 12
{ id: 'starter-log-01', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, materiais', front: 'O que é administração de materiais?', back: 'É a gestão do ciclo dos materiais na organização, do planejamento à compra, ao recebimento, à armazenagem e à distribuição. Seu objetivo é garantir o material certo, na quantidade certa e no momento certo, com o menor custo possível. Envolve também o controle de estoques e o cadastro de fornecedores.' },
{ id: 'starter-log-02', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, estoques', front: 'Qual é a função da gestão de estoques?', back: 'É manter os níveis de materiais adequados para atender à demanda sem excessos nem faltas. Envolve controlar entradas, saídas e saldos, além de definir quando e quanto comprar. Uma boa gestão evita desperdício, obsolescência e interrupção das atividades.' },
{ id: 'starter-log-03', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, demanda', front: 'O que é previsão de demanda na gestão de materiais?', back: 'É a estimativa das quantidades de materiais que serão necessárias em um período futuro. Baseia-se em dados históricos de consumo, tendências e informações sobre as atividades planejadas. Uma previsão bem feita orienta compras e evita falta ou excesso de estoque.' },
{ id: 'starter-log-04', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, estoque de segurança', front: 'O que são estoque de segurança e ponto de reposição?', back: 'Estoque de segurança é a quantidade mínima mantida para cobrir variações imprevistas na demanda ou atrasos no fornecimento. Ponto de reposição é o nível de estoque que, ao ser atingido, indica a necessidade de fazer um novo pedido. Juntos, eles evitam a falta de material.' },
{ id: 'starter-log-05', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, curva ABC', front: 'Como funciona a classificação ABC de materiais?', back: 'A classificação ABC ordena os itens do estoque pela importância, geralmente pelo valor de consumo. Os itens da classe A são poucos, mas representam a maior parte do valor e exigem controle rigoroso. Os itens das classes B e C têm menor valor e podem ter controles mais simples.' },
{ id: 'starter-log-06', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, compras públicas', front: 'Como funcionam as compras públicas e a relação com fornecedores?', back: 'Compras públicas são as aquisições de bens e serviços pela Administração, regidas pela legislação de licitações. Devem seguir os princípios da legalidade, impessoalidade, moralidade, publicidade e eficiência. A boa gestão de fornecedores envolve cadastro, avaliação de desempenho e acompanhamento do cumprimento dos contratos.' },
{ id: 'starter-log-07', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, pregão', front: 'O que é o pregão, segundo a Lei 14.133 de 2021?', back: 'O pregão é uma modalidade de licitação destinada à aquisição de bens e serviços comuns. É conduzido por um pregoeiro, com propostas e lances em sessão pública, presencial ou eletrônica. O critério de julgamento usual é o menor preço ou o maior desconto.' },
{ id: 'starter-log-08', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, armazenagem', front: 'Quais são as etapas do recebimento e da armazenagem de materiais?', back: 'O recebimento inclui a conferência da nota fiscal, da quantidade e da qualidade do material entregue. Após a aceitação, o material é registrado e armazenado em local adequado, com identificação e organização que facilitem a localização. A armazenagem deve preservar os materiais e permitir o controle das saídas.' },
{ id: 'starter-log-09', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, inventário', front: 'O que é o inventário de materiais e para que ele serve?', back: 'É a contagem física dos materiais em estoque, comparada com os registros do sistema. Serve para identificar diferenças, perdas, avarias e materiais obsoletos. Deve ser feito periodicamente e suas divergências precisam ser apuradas e corrigidas.' },
{ id: 'starter-log-10', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, patrimônio', front: 'O que é o controle patrimonial?', back: 'É o acompanhamento dos bens permanentes da organização, desde a incorporação até a baixa. Inclui o registro, a identificação por plaquetas, a localização e o responsável por cada bem. Seu objetivo é proteger o patrimônio público e garantir informações confiáveis sobre os bens.' },
{ id: 'starter-log-11', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, depreciação', front: 'O que é depreciação e qual é a sua relação com a manutenção de bens?', back: 'Depreciação é a perda de valor de um bem permanente ao longo do tempo, pelo uso, desgaste ou obsolescência. A manutenção, preventiva ou corretiva, preserva o funcionamento do bem e pode prolongar sua vida útil. Bens bem mantidos reduzem custos e evitam substituições prematuras.' },
{ id: 'starter-log-12', exam: 'BCB', subject: 'Gestão Logística e Patrimonial', tags: 'deck inicial, gestão logística e patrimonial, arquivo', front: 'O que é gestão documental e arquivística?', back: 'É a gestão dos documentos desde a produção até a destinação final, incluindo classificação, arquivamento e acesso. Segue a tabela de temporalidade, que define os prazos de guarda e a eliminação ou o recolhimento ao arquivo permanente. Seu objetivo é preservar a memória institucional e garantir o acesso à informação.' },
  // Gestão Orçamentária e Financeira — 16
{ id: 'starter-orc-01', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, orçamento público', front: 'O que é o orçamento público e quais são seus principais princípios?', back: 'É a lei que estima as receitas e fixa as despesas da Administração Pública para um exercício financeiro. Seus principais princípios são legalidade, unidade, universalidade, anualidade, exclusividade, equilíbrio e publicidade.' },
{ id: 'starter-orc-02', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, PPA', front: 'O que é o Plano Plurianual (PPA) e qual é a sua vigência?', back: 'O PPA é o instrumento de planejamento de médio prazo que estabelece diretrizes, objetivos e metas da Administração Pública para as despesas de capital e programas de duração continuada. Ele tem vigência de quatro anos, começando no segundo ano do mandato e terminando no primeiro ano do mandato seguinte.' },
{ id: 'starter-orc-03', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, LDO', front: 'Qual é a função da Lei de Diretrizes Orçamentárias (LDO)?', back: 'A LDO orienta a elaboração da Lei Orçamentária Anual, definindo as metas e prioridades da Administração Pública para o exercício seguinte. Ela também dispõe sobre alterações na legislação tributária e sobre a política de aplicação das agências financeiras oficiais de fomento.' },
{ id: 'starter-orc-04', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, LOA', front: 'O que é a Lei Orçamentária Anual (LOA)?', back: 'A LOA é a lei que estima a receita e fixa a despesa da Administração Pública para um exercício financeiro. Ela deve ser compatível com o PPA e com a LDO e compreende o orçamento fiscal, o orçamento de investimento das empresas estatais e o orçamento da seguridade social.' },
{ id: 'starter-orc-05', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, ciclo orçamentário', front: 'Quais são as fases do ciclo orçamentário?', back: 'O ciclo orçamentário compreende elaboração da proposta, discussão e aprovação pelo Poder Legislativo, execução do orçamento e controle e avaliação da execução. O controle é exercido pelo Poder Legislativo, com auxílio dos Tribunais de Contas, e pelo sistema de controle interno de cada Poder.' },
{ id: 'starter-orc-06', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, créditos adicionais', front: 'Quais são os tipos de créditos adicionais e para que serve cada um?', back: 'Os créditos suplementares reforçam dotação orçamentária já existente. Os créditos especiais destinam-se a despesas sem dotação orçamentária específica. Os créditos extraordinários destinam-se a despesas urgentes e imprevisíveis, como em caso de guerra, comoção interna ou calamidade pública.' },
{ id: 'starter-orc-07', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, despesa pública', front: 'O que é despesa pública?', back: 'Despesa pública é o dispêndio de recursos públicos realizado pela Administração Pública para custear os serviços públicos e os investimentos necessários ao atendimento das necessidades da sociedade. Ela só pode ser realizada se houver dotação orçamentária e crédito disponível.' },
{ id: 'starter-orc-08', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, empenho', front: 'O que são empenho, liquidação e pagamento da despesa pública?', back: 'O empenho é o ato que cria a obrigação de pagamento e reserva a dotação orçamentária. A liquidação verifica o direito adquirido pelo credor, com base nos documentos comprobatórios. O pagamento é a entrega do valor ao credor, após a liquidação da despesa.' },
{ id: 'starter-orc-09', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, restos a pagar', front: 'O que são restos a pagar e como se classificam?', back: 'Restos a pagar são as despesas empenhadas e não pagas até o final do exercício financeiro. Os processados já foram liquidados, enquanto os não processados ainda não passaram pela liquidação.' },
{ id: 'starter-orc-10', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, suprimento de fundos', front: 'O que é suprimento de fundos?', back: 'Suprimento de fundos é o adiantamento de valores a um servidor para realizar despesas que não podem aguardar o processo normal de execução orçamentária, como pequenas despesas de pronto pagamento. O servidor deve prestar contas dos valores utilizados no prazo estabelecido.' },
{ id: 'starter-orc-11', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, LRF', front: 'O que estabelece a Lei de Responsabilidade Fiscal (LC 101/2000)?', back: 'A Lei de Responsabilidade Fiscal estabelece normas de finanças públicas voltadas para a responsabilidade na gestão fiscal, com planejamento, controle, transparência e equilíbrio das contas públicas. Ela impõe limites para despesas, em especial com pessoal e endividamento, e exige a divulgação de relatórios de gestão fiscal.' },
{ id: 'starter-orc-12', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, Lei 14.133', front: 'Quais são as modalidades de licitação previstas na Lei 14.133/2021?', back: 'As modalidades previstas são pregão, concorrência, concurso, leilão e diálogo competitivo. A escolha da modalidade depende do objeto e das características da contratação, conforme os critérios definidos na lei.' },
{ id: 'starter-orc-13', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, planejamento', front: 'O que é o planejamento das contratações na Administração Pública?', back: 'O planejamento das contratações é a etapa que antecede a licitação, na qual o órgão identifica suas necessidades, define o objeto e estima custos e prazos. Ele se materializa no Plano de Contratações Anual, alinhado ao planejamento estratégico e às leis orçamentárias.' },
{ id: 'starter-orc-14', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, ETP', front: 'O que são o Estudo Técnico Preliminar (ETP) e o Termo de Referência (TR)?', back: 'O Estudo Técnico Preliminar é o documento que analisa a necessidade da contratação, sua viabilidade técnica e econômica e a melhor solução para atendê-la. O Termo de Referência detalha o objeto, as especificações, as quantidades, os prazos e as condições da contratação.' },
{ id: 'starter-orc-15', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, contabilidade pública', front: 'Qual é a função da contabilidade pública?', back: 'A contabilidade pública registra, controla e evidencia os atos e fatos da Administração Pública, incluindo a execução orçamentária, financeira e patrimonial. Ela fornece informações para a tomada de decisão, para o controle e para a prestação de contas à sociedade.' },
{ id: 'starter-orc-16', exam: 'BCB', subject: 'Gestão Orçamentária e Financeira', tags: 'deck inicial, controle interno', front: 'O que são controle interno, gestão de riscos e conformidade na Administração Pública?', back: 'O controle interno é o conjunto de procedimentos que verifica a legalidade, a eficiência e a eficácia dos atos administrativos. A gestão de riscos identifica e trata eventos que podem comprometer os objetivos da organização, enquanto a conformidade garante o cumprimento das normas e regulamentos aplicáveis.' },
  // Segurança Institucional — 10
{ id: 'starter-seg-01', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, risco operacional', front: 'O que é gestão de riscos operacionais?', back: 'Risco operacional é o risco de perdas por falhas em processos, pessoas, sistemas ou eventos externos; sua gestão identifica, avalia, trata e monitora esses riscos de forma contínua.' },
{ id: 'starter-seg-02', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, ativos', front: 'O que são ativos, ameaças e vulnerabilidades na gestão de riscos?', back: 'Ativo é qualquer recurso a proteger, como dados e sistemas; ameaça é um evento que pode causar dano, como um ataque; vulnerabilidade é uma fraqueza que pode ser explorada por uma ameaça.' },
{ id: 'starter-seg-03', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, probabilidade e impacto', front: 'Como probabilidade e impacto definem o nível de um risco?', back: 'Probabilidade é a chance de um risco se concretizar e impacto é a gravidade de suas consequências; a combinação dos dois define o nível de risco e a prioridade do tratamento.' },
{ id: 'starter-seg-04', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, mitigação', front: 'O que é tratamento e mitigação de riscos?', back: 'Tratamento de risco é a decisão sobre como lidar com ele: mitigar, evitar, transferir ou aceitar; mitigar significa reduzir a probabilidade ou o impacto com controles preventivos ou corretivos.' },
{ id: 'starter-seg-05', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, continuidade', front: 'O que é continuidade de negócios?', back: 'Continuidade de negócios é a capacidade de manter operações essenciais durante e após uma interrupção, apoiada em planos de continuidade, recuperação de sistemas e testes periódicos.' },
{ id: 'starter-seg-06', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, crises', front: 'O que é gestão de crises?', back: 'Gestão de crises é o conjunto de ações para responder a um evento grave e inesperado, com comunicação rápida, decisões coordenadas e foco em reduzir danos e restabelecer a normalidade.' },
{ id: 'starter-seg-07', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, fraudes', front: 'Como funciona a prevenção a fraudes em uma instituição?', back: 'A prevenção a fraudes combina controles internos, segregação de funções, monitoramento de transações e conscientização de pessoas para detectar e impedir atos fraudulentos.' },
{ id: 'starter-seg-08', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, comunicações', front: 'O que é segurança de comunicações?', back: 'Segurança de comunicações protege a troca de informações contra interceptação e alteração, usando canais seguros, criptografia e verificação da identidade das partes.' },
{ id: 'starter-seg-09', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, informações', front: 'O que envolve a proteção de informações em uma instituição?', back: 'A proteção de informações envolve classificar dados por sensibilidade, limitar o acesso a quem precisa, proteger o armazenamento e o compartilhamento e descartar informações de forma segura.' },
{ id: 'starter-seg-10', exam: 'BCB', subject: 'Segurança Institucional', tags: 'deck inicial, segurança institucional, ameaças digitais', front: 'Quais são as principais ameaças digitais e medidas preventivas?', back: 'Ameaças digitais incluem malwares, phishing e acessos não autorizados; medidas preventivas são senhas fortes, autenticação multifator, atualizações, backups e treinamento dos usuários.' },
  // Cidadania e Conduta Pública (extra) — 6
{ id: 'starter-cid-01', exam: 'BCB', subject: 'Cidadania e Conduta Pública', tags: 'deck inicial, cidadania, ética', front: 'O que é ética no serviço público?', back: 'É o conjunto de princípios e valores que orientam a conduta do servidor, como honestidade, imparcialidade, legalidade e respeito ao interesse público. A ética exige agir com probidade mesmo quando não há fiscalização direta.' },
{ id: 'starter-cid-02', exam: 'BCB', subject: 'Cidadania e Conduta Pública', tags: 'deck inicial, cidadania, moral', front: 'Qual é a diferença entre moral, valores e ética?', back: 'Moral é o conjunto de normas e costumes de uma sociedade em um tempo histórico. Valores são princípios que orientam julgamentos, como justiça e honestidade. Ética é a reflexão crítica sobre a moral, que fundamenta o que é certo e justifica as escolhas.' },
{ id: 'starter-cid-03', exam: 'BCB', subject: 'Cidadania e Conduta Pública', tags: 'deck inicial, cidadania, democracia', front: 'Qual é a relação entre ética e democracia?', back: 'A democracia depende da ética para funcionar, pois exige respeito às leis, às instituições e aos direitos dos cidadãos. A conduta ética dos agentes públicos fortalece a confiança da sociedade no Estado e a legitimidade das decisões.' },
{ id: 'starter-cid-04', exam: 'BCB', subject: 'Cidadania e Conduta Pública', tags: 'deck inicial, cidadania, Decreto 1.171', front: 'O que é o Decreto 1.171/1994?', back: 'É o Código de Ética Profissional do Servidor Público Civil do Poder Executivo Federal. Ele estabelece princípios e deveres de conduta, como probidade, decoro, zelo e respeito ao cidadão, que devem orientar o servidor no exercício da função.' },
{ id: 'starter-cid-05', exam: 'BCB', subject: 'Cidadania e Conduta Pública', tags: 'deck inicial, cidadania, responsabilidade administrativa', front: 'O que é responsabilidade administrativa do servidor público?', back: 'É a obrigação do servidor de responder por faltas cometidas no exercício da função, em processo administrativo. O servidor pode responder nas esferas administrativa, civil e penal, que são independentes entre si.' },
{ id: 'starter-cid-06', exam: 'BCB', subject: 'Cidadania e Conduta Pública', tags: 'deck inicial, cidadania, improbidade', front: 'O que caracteriza a improbidade administrativa na Lei 8.429/1992?', back: 'Improbidade administrativa é o ato ilícito praticado por agente público que viola os princípios da administração, causa prejuízo ao erário ou gera enriquecimento ilícito. A lei prevê sanções para esses atos, sem prejuízo das esferas civil e penal.' },
  // Redação — 10
{ id: 'starter-red-01', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, estrutura', front: 'Qual é a estrutura básica do texto dissertativo-argumentativo?', back: 'Introdução, que apresenta o tema e a tese; desenvolvimento, que apresenta os argumentos; e conclusão, que retoma a tese e propõe um desfecho ou solução. Cada parte tem função própria e deve se articular com as demais.' },
{ id: 'starter-red-02', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, tema', front: 'Como fazer a leitura e a delimitação do tema da redação?', back: 'Leia o enunciado com atenção, identifique o comando e os textos de apoio, e delimite o tema para um recorte preciso. Evitar generalizações e fugir do tema são erros que comprometem toda a redação.' },
{ id: 'starter-red-03', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, tese', front: 'O que é uma tese e como formulá-la?', back: 'A tese é a posição que o candidato defende sobre o tema, apresentada de forma clara já na introdução. Ela deve ser específica, coerente com os argumentos do desenvolvimento e sustentada ao longo do texto.' },
{ id: 'starter-red-04', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, argumentos', front: 'Como construir argumentos com repertório?', back: 'Argumentos são razões que sustentam a tese, organizados um por parágrafo no desenvolvimento. O repertório, como dados, exemplos, fatos históricos e referências culturais, dá credibilidade e concretude ao argumento.' },
{ id: 'starter-red-05', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, coesão', front: 'Como garantir a coesão entre os parágrafos?', back: 'Use conectivos e expressões de transição que indiquem a relação entre as ideias, como adição, contraste, causa e conclusão. Cada parágrafo deve retomar ou avançar o raciocínio do anterior, sem saltos bruscos.' },
{ id: 'starter-red-06', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, introdução', front: 'Qual é a função de cada parte: introdução, desenvolvimento e conclusão?', back: 'A introdução contextualiza o tema e apresenta a tese. O desenvolvimento defende a tese com argumentos e repertório. A conclusão retoma a tese, sintetiza os argumentos e apresenta um fechamento ou proposta de intervenção.' },
{ id: 'starter-red-07', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, norma-padrão', front: 'O que significam clareza, precisão e norma-padrão na redação?', back: 'Clareza é escrever de forma direta e compreensível, sem ambiguidades. Precisão é escolher as palavras exatas para a ideia. Norma-padrão é seguir a gramática formal, a ortografia e a pontuação corretas.' },
{ id: 'starter-red-08', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, planejamento', front: 'Como planejar a redação em tempo limitado?', back: 'Reserve os primeiros minutos para ler o tema, definir a tese e esboçar os argumentos antes de escrever. Um rascunho com a estrutura pronta evita desvios, repetições e falta de tempo para a conclusão.' },
{ id: 'starter-red-09', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, 20 a 30 linhas', front: 'Quantas linhas deve ter a redação do BCB e como isso afeta a pontuação?', back: 'A redação do BCB deve ter entre 20 e 30 linhas e vale até 60 pontos. Escrever fora desse limite ou fugir do tema prejudica a nota, por isso o planejamento do tamanho do texto é parte da prova.' },
{ id: 'starter-red-10', exam: 'BCB', subject: 'Redação', tags: 'deck inicial, redação, revisão', front: 'Por que revisar e reescrever a redação antes de entregar?', back: 'A revisão corrige erros de gramática, ortografia, pontuação e concordância, e verifica se a tese e os argumentos estão coerentes. Reescrever trechos confusos melhora a clareza e evita perda de pontos por descuido.' },
];

function seedStarterDeck(force = false) {
  const data = stateData();
  if (!Array.isArray(data.flashcards)) data.flashcards = [];
  if (!force && data.settings?.starterDeckSeeded) return 0;
  if (!force && data.flashcards.length > 0) {
    // Usuário já criou cartões: não misturar o deck inicial com a coleção dele
    // sem ele pedir. O deck continua disponível no botão "Deck inicial (217)".
    data.settings = { ...(data.settings || {}), starterDeckSeeded: true };
    return 0;
  }
  const existingIds = new Set(data.flashcards.map(c => c.id));
  const now = new Date();
  let added = 0;
  for (const item of STARTER_FLASHCARDS) {
    if (existingIds.has(item.id)) continue;
    data.flashcards.push({
      id: item.id,
      front: item.front,
      back: item.back,
      exam: item.exam,
      subject: item.subject,
      tags: item.tags,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      fsrs: serializeCard(scheduler.newCard({ cardId: item.id, now })),
      reviewLog: [],
      suspended: false
    });
    existingIds.add(item.id);
    added++;
  }
  data.settings = { ...(data.settings || {}), starterDeckSeeded: true };
  return added;
}
function restoreStarterDeck() {
  const added = seedStarterDeck(true);
  if (added > 0) {
    app.save();
    renderAll();
    alert(`${added} cartão(ões) do deck inicial adicionado(s). Bons estudos!`);
  } else {
    alert('O deck inicial já está completo na sua coleção.');
  }
}

function examLabel(exam) {
  return exam === 'BCB' ? 'Banco Central' : exam === 'BNB' ? 'BNB' : exam === 'BOTH' ? 'Ambos' : exam || 'Compartilhado';
}
function subjectCatalog(exam) {
  const catalog = app.getSubjectCatalog();
  return catalog.filter((s) => {
    if (exam === 'BCB') return s.exam === 'BCB' || s.exam === 'Compartilhado';
    if (exam === 'BNB') return s.exam === 'BNB' || s.exam === 'Compartilhado';
    return true;
  });
}

// ---------------------------- SIMULADOS ----------------------------
function renderSubjectChoices(selected = []) {
  const exam = $('simExam')?.value || 'BCB';
  const container = $('simSubjectChoices');
  if (!container) return;
  const catalog = subjectCatalog(exam);
  container.innerHTML = catalog.map((s, i) => {
    const id = `sim_subject_${i}`;
    const checked = selected.includes(s.name);
    const tag = s.exam === 'Compartilhado' ? 'Compartilhada' : s.exam;
    return `<label class="choice-item" for="${id}"><input id="${id}" type="checkbox" value="${esc(s.name)}" ${checked?'checked':''}><span><strong>${esc(s.name)}</strong><small style="display:block;color:#80909d">${esc(tag)}</small></span></label>`;
  }).join('');
}
function resetSimulationForm() {
  $('simForm').reset();
  $('simId').value = '';
  $('simDate').value = dateKey();
  $('simTitle').value = '';
  $('simExam').value = 'BCB';
  $('simTotal').value = 80;
  $('simCorrect').value = 0;
  $('simMinutes').value = 180;
  $('simSource').value = 'FGV';
  $('simNotes').value = '';
  $('simFormTitle').textContent = 'Registrar novo simulado';
  $('simSaveBtn').textContent = 'Salvar simulado';
  renderSubjectChoices();
}
function collectSimulationSubjects() {
  return [...$('simSubjectChoices').querySelectorAll('input[type="checkbox"]:checked')].map((el) => el.value);
}
function renderSimulations() {
  const data = stateData();
  const sims = [...data.simulations].sort((a,b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
  const totalQ = sims.reduce((sum,s) => sum + (Number(s.totalQuestions)||0), 0);
  const totalC = sims.reduce((sum,s) => sum + (Number(s.correctAnswers)||0), 0);
  const mins = sims.reduce((sum,s) => sum + (Number(s.minutes)||0), 0);
  $('simCount').textContent = sims.length;
  $('simQuestions').textContent = totalQ;
  $('simAccuracy').textContent = totalQ ? `${Math.round(totalC/totalQ*100)}%` : '—';
  $('simTime').textContent = `${(mins/60).toFixed(1).replace('.',',')}h`;

  const examStats = ['BCB','BNB','BOTH'].map((exam) => {
    const list = sims.filter(s => s.exam === exam);
    const q = list.reduce((a,s)=>a+(Number(s.totalQuestions)||0),0);
    const c = list.reduce((a,s)=>a+(Number(s.correctAnswers)||0),0);
    return { exam, count:list.length, pct:q?Math.round(c/q*100):0, q };
  });
  $('simExamComparison').innerHTML = examStats.some(x=>x.count) ? examStats.map(x => `
    <div class="sim-bar-row"><span>${esc(examLabel(x.exam))} <small style="color:#8795a3">(${x.count})</small></span><div class="sim-bar-track"><span style="width:${x.pct}%"></span></div><strong>${x.q?x.pct+'%':'—'}</strong></div>`).join('') : '<div class="empty">Registre seu primeiro simulado para iniciar a comparação.</div>';

  const chronological = [...sims].sort((a,b)=>(a.date||'').localeCompare(b.date||'')).slice(-8);
  $('simTimeline').innerHTML = chronological.length ? chronological.map(s => {
    const pct = s.totalQuestions ? Math.round(s.correctAnswers/s.totalQuestions*100) : 0;
    return `<div class="sim-bar-row"><span title="${esc(s.title)}">${esc(s.title.length>22?s.title.slice(0,20)+'…':s.title)}</span><div class="sim-bar-track"><span style="width:${pct}%"></span></div><strong>${pct}%</strong></div>`;
  }).join('') : '<div class="empty">Seu histórico aparecerá aqui.</div>';

  const filter = $('simFilter')?.value || activeSimulationFilter;
  activeSimulationFilter = filter;
  const filtered = sims.filter(s => filter === 'all' || s.exam === filter);
  $('simHistory').innerHTML = filtered.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Simulado</th><th>Concurso</th><th>Questões</th><th>Acertos</th><th>Aproveitamento</th><th>Tempo</th><th></th></tr></thead><tbody>${filtered.map(s => {
    const pct = s.totalQuestions ? Math.round(s.correctAnswers/s.totalQuestions*100) : 0;
    const subjects = (s.subjects||[]).map(x=>`<span class="sim-pill">${esc(x)}</span>`).join('');
    return `<tr><td>${fmtDate(s.date)}</td><td><strong>${esc(s.title)}</strong><div>${subjects}</div>${s.notes?`<small>${esc(s.notes)}</small>`:''}</td><td>${esc(examLabel(s.exam))}<br><small>${esc(s.source||'')}</small></td><td>${Number(s.totalQuestions)||0}</td><td>${Number(s.correctAnswers)||0}</td><td><span class="sim-score">${pct}%</span></td><td>${fmtMinutes(s.minutes)}</td><td><div class="flash-actions"><button class="btn small" data-sim-edit="${esc(s.id)}">Editar</button><button class="btn small danger" data-sim-delete="${esc(s.id)}">Excluir</button></div></td></tr>`;
  }).join('')}</tbody></table></div>` : '<div class="empty">Nenhum simulado registrado com esse filtro.</div>';
}
function saveSimulation(event) {
  event.preventDefault();
  const data = stateData();
  const id = $('simId').value;
  const total = Number($('simTotal').value);
  const correct = Number($('simCorrect').value);
  const minutes = Number($('simMinutes').value) || 0;
  const subjects = collectSimulationSubjects();
  if (!Number.isInteger(total) || total < 1) return alert('Informe um total de questões válido.');
  if (!Number.isInteger(correct) || correct < 0 || correct > total) return alert('Os acertos devem estar entre zero e o total de questões.');
  if (!subjects.length) return alert('Selecione ao menos uma disciplina.');
  const old = data.simulations.find(s => s.id === id);
  const simulation = {
    id: id || randomId('sim'),
    title: $('simTitle').value.trim(),
    exam: $('simExam').value,
    date: $('simDate').value,
    totalQuestions: total,
    correctAnswers: correct,
    minutes,
    source: $('simSource').value.trim(),
    subjects,
    notes: $('simNotes').value.trim(),
    createdAt: old?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  if (old) data.simulations = data.simulations.map(s => s.id === id ? simulation : s);
  else data.simulations.unshift(simulation);
  resetSimulationForm();
  persist();
  $('simHistory').scrollIntoView({behavior:'smooth',block:'nearest'});
}
function editSimulation(id) {
  const s = stateData().simulations.find(x => x.id === id);
  if (!s) return;
  $('simId').value = s.id;
  $('simTitle').value = s.title;
  $('simExam').value = s.exam;
  $('simDate').value = s.date;
  $('simTotal').value = s.totalQuestions;
  $('simCorrect').value = s.correctAnswers;
  $('simMinutes').value = s.minutes || 0;
  $('simSource').value = s.source || '';
  $('simNotes').value = s.notes || '';
  renderSubjectChoices(s.subjects || []);
  $('simFormTitle').textContent = 'Editar simulado';
  $('simSaveBtn').textContent = 'Salvar alterações';
  $('simForm').scrollIntoView({behavior:'smooth',block:'start'});
}
function deleteSimulation(id) {
  if (!confirm('Excluir este simulado do histórico?')) return;
  const data = stateData();
  data.simulations = data.simulations.filter(s => s.id !== id);
  persist();
}

// ---------------------------- FLASHCARDS / FSRS-7 ----------------------------
function serializeCard(fsrsCard) {
  return JSON.parse(JSON.stringify(fsrsCard));
}
function restoreFsrsCard(card) {
  const copy = { ...card };
  copy.dueAt = new Date(copy.dueAt);
  copy.lastReviewAt = copy.lastReviewAt ? new Date(copy.lastReviewAt) : null;
  return copy;
}
function flashStatus(card) {
  const fs = card.fsrs || {};
  if (fs.scheduleStatus === 'learning' || fs.scheduleStatus === 'relearning' || fs.state === State.Learning || fs.state === State.Relearning) return 'Aprendendo';
  if (fs.scheduleStatus === 'review' || fs.state === State.Review) return 'Revisão';
  return 'Novo';
}
function flashStatusClass(card) {
  const status = flashStatus(card);
  return status === 'Aprendendo' ? 'badge-learn' : status === 'Revisão' ? 'badge-review' : 'badge-new';
}
function dueCards() {
  const data = stateData();
  const now = Date.now();
  const today = dateKey();
  const currentCards = data.flashcards.filter(c => !c.suspended && new Date(c.fsrs?.dueAt || 0).getTime() <= now);
  const learning = currentCards.filter(c => c.fsrs?.scheduleStatus !== 'new' && c.fsrs?.state !== State.New);
  const newCards = currentCards.filter(c => c.fsrs?.scheduleStatus === 'new' || c.fsrs?.state === State.New);
  const newSeenToday = data.flashcards.filter(c => (c.reviewLog||[]).some(r => r.firstReview && dateKey(r.reviewedAt) === today)).length;
  const newLimit = Math.max(0, Number(data.settings.flashcardNewPerDay ?? 10) - newSeenToday);
  const maxReviews = Math.max(1, Number(data.settings.flashcardMaxReviews ?? 100));
  return [...learning.sort((a,b)=>new Date(a.fsrs.dueAt)-new Date(b.fsrs.dueAt)), ...newCards.sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||'')).slice(0,newLimit)].slice(0,maxReviews);
}
function reviewedTodayCount() {
  const today = dateKey();
  return stateData().flashcards.reduce((sum,c)=>sum+(c.reviewLog||[]).filter(r=>dateKey(r.reviewedAt)===today).length,0);
}
function retentionStats() {
  const logs = stateData().flashcards.flatMap(c=>c.reviewLog||[]);
  if (!logs.length) return '—';
  const passed = logs.filter(r=>r.grade !== 'Again').length;
  return `${Math.round(passed/logs.length*100)}%`;
}
function intervalLabel(dueAt, now = new Date()) {
  const minutes = Math.max(1, Math.round((new Date(dueAt).getTime()-now.getTime())/60000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.round(minutes/60*10)/10} h`;
  const days = Math.round(minutes/1440*10)/10;
  return `${days} d`;
}
function previewIntervals(card) {
  const now = new Date();
  const restored = restoreFsrsCard(card.fsrs);
  const previews = Array.from(scheduler.preview({card:restored,now}));
  const labels = new Map([[Rating.Again,'Errei'],[Rating.Hard,'Difícil'],[Rating.Good,'Bom'],[Rating.Easy,'Fácil']]);
  return previews.map(p=>({grade:p.grade,label:labels.get(p.grade)||'Revisar',interval:intervalLabel(p.card.dueAt,now)}));
}
function currentFlashCard() {
  return stateData().flashcards.find(c=>c.id===activeFlashcardId) || null;
}
function renderFlashReview() {
  const area = $('flashReviewArea');
  const card = currentFlashCard();
  const due = dueCards();
  $('flashQueueInfo').textContent = `${due.length} cartão(ões) disponíveis agora • limite de 10 novos cartões por dia.`;
  if (!card) {
    const dueCount = due.length;
    area.innerHTML = dueCount
      ? `<div class="empty"><strong>${dueCount} cartão(ões) aguardando revisão.</strong><br>Inicie uma sessão para revisar os cartões vencidos e os novos disponíveis.</div>`
      : '<div class="empty">Nenhum cartão pendente neste momento. Você concluiu as revisões disponíveis ou ainda não criou cartões.</div>';
    $('flashStartBtn').disabled = !dueCount;
    $('flashStartBtn').textContent = dueCount ? 'Iniciar revisão' : 'Sem revisões pendentes';
    return;
  }
  $('flashStartBtn').disabled = true;
  $('flashStartBtn').textContent = 'Sessão em andamento';
  const question = answerRevealed ? card.back : card.front;
  const context = [examLabel(card.exam),card.subject,card.tags].filter(Boolean).join(' • ');
  const progress = `${Math.max(1, reviewedTodayCount())} revisão(ões) hoje`;
  const ratingButtons = answerRevealed ? previewIntervals(card).map(p => {
    const key = p.grade === Rating.Again ? 'again' : p.grade === Rating.Hard ? 'hard' : p.grade === Rating.Good ? 'good' : 'easy';
    const label = p.grade === Rating.Again ? 'Errei' : p.grade === Rating.Hard ? 'Difícil' : p.grade === Rating.Good ? 'Bom' : 'Fácil';
    return `<button class="flash-rating ${key}" data-flash-grade="${p.grade}">${label}<small>${p.interval}</small></button>`;
  }).join('') : '';
  area.innerHTML = `<div class="flash-review-card"><div class="flash-side-label">${answerRevealed?'Resposta':'Pergunta'}</div><div class="flash-main-text">${esc(question)}</div><div class="flash-context">${esc(context)}</div><div class="flash-context">${progress} • ${esc(flashStatus(card))}</div></div>${answerRevealed ? `<div class="flash-ratings">${ratingButtons}</div><p class="small-text">Avalie como você realmente lembrou: use “Errei” quando não soube responder; “Difícil” quando lembrou com esforço.</p>` : `<div class="btn-row" style="justify-content:center;margin-top:12px"><button class="btn primary" id="flashRevealBtn">Mostrar resposta</button><button class="btn" id="flashStopBtn">Encerrar sessão</button></div>`}`;
  $('flashRevealBtn')?.addEventListener('click',()=>{answerRevealed=true;renderFlashReview();});
  $('flashStopBtn')?.addEventListener('click',()=>{activeFlashcardId=null;answerRevealed=false;renderFlashReview();});
  area.querySelectorAll('[data-flash-grade]').forEach(btn=>btn.addEventListener('click',()=>rateCurrentCard(Number(btn.dataset.flashGrade))));
}
function beginFlashReview() {
  const next = dueCards()[0];
  if (!next) return;
  activeFlashcardId = next.id;
  answerRevealed = false;
  renderFlashReview();
}
function rateCurrentCard(grade) {
  const data = stateData();
  const card = data.flashcards.find(c=>c.id===activeFlashcardId);
  if (!card) return;
  const now = new Date();
  const wasNew = card.fsrs?.state === State.New || card.fsrs?.scheduleStatus === 'new';
  const result = scheduler.review({card:restoreFsrsCard(card.fsrs),grade,now});
  const previousDue = card.fsrs?.dueAt || now.toISOString();
  card.fsrs = serializeCard(result.card);
  card.reviewLog = Array.isArray(card.reviewLog) ? card.reviewLog : [];
  const gradeName = grade === Rating.Again ? 'Again' : grade === Rating.Hard ? 'Hard' : grade === Rating.Good ? 'Good' : 'Easy';
  card.reviewLog.push({reviewedAt:now.toISOString(),grade:gradeName,previousDueAt:previousDue,nextDueAt:result.card.dueAt.toISOString(),firstReview:wasNew});
  card.updatedAt = now.toISOString();
  activeFlashcardId = null;
  answerRevealed = false;
  persist();
  renderFlashReview();
}
function resetFlashForm() {
  $('flashForm').reset();
  $('flashId').value = '';
  $('flashExam').value = 'Compartilhado';
  $('flashFormTitle').textContent = 'Criar flashcard';
  $('flashSaveBtn').textContent = 'Adicionar cartão';
}
function saveFlashcard(event) {
  event.preventDefault();
  const data = stateData();
  const id = $('flashId').value;
  const now = new Date();
  const front = $('flashFront').value.trim();
  const back = $('flashBack').value.trim();
  if (!front || !back) return alert('Preencha a pergunta e a resposta.');
  const existing = data.flashcards.find(c=>c.id===id);
  const card = {
    id: id || randomId('card'),
    front,
    back,
    exam:$('flashExam').value,
    subject:$('flashSubject').value.trim(),
    tags:$('flashTags').value.trim(),
    createdAt:existing?.createdAt || now.toISOString(),
    updatedAt:now.toISOString(),
    fsrs:existing?.fsrs || serializeCard(scheduler.newCard({cardId:id,now})),
    reviewLog:existing?.reviewLog || [],
    suspended:existing?.suspended || false
  };
  if (existing) data.flashcards=data.flashcards.map(c=>c.id===id?card:c);
  else data.flashcards.unshift(card);
  resetFlashForm();
  persist();
}
function editFlashcard(id) {
  const card = stateData().flashcards.find(c=>c.id===id);
  if (!card) return;
  $('flashId').value=card.id;
  $('flashFront').value=card.front;
  $('flashBack').value=card.back;
  $('flashExam').value=card.exam;
  $('flashSubject').value=card.subject||'';
  $('flashTags').value=card.tags||'';
  $('flashFormTitle').textContent='Editar flashcard';
  $('flashSaveBtn').textContent='Salvar alterações';
  $('flashForm').scrollIntoView({behavior:'smooth',block:'start'});
}
function deleteFlashcard(id) {
  if (!confirm('Excluir este flashcard e seu histórico de revisões?')) return;
  const data=stateData();
  data.flashcards=data.flashcards.filter(c=>c.id!==id);
  if(activeFlashcardId===id){activeFlashcardId=null;answerRevealed=false;}
  persist();
}
function renderFlashCollection() {
  const data=stateData();
  const exam=$('flashFilterExam')?.value||'all';
  const q=($('flashFilterSearch')?.value||'').toLowerCase();
  const list=data.flashcards.filter(c=>(exam==='all'||c.exam===exam)&&(!q||(c.front+' '+c.back+' '+c.subject+' '+c.tags).toLowerCase().includes(q))).sort((a,b)=>new Date(a.fsrs?.dueAt||0)-new Date(b.fsrs?.dueAt||0));
  $('flashCollection').innerHTML=list.length?list.map(c=>{
    const due=new Date(c.fsrs?.dueAt||0);
    const dueText=due.getTime()<=Date.now()?'Disponível agora':'Próxima: '+due.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
    return `<div class="flash-card-row"><div style="min-width:0;flex:1"><strong>${esc(c.front)}</strong><small>${esc(examLabel(c.exam))}${c.subject?' • '+esc(c.subject):''}${c.tags?' • '+esc(c.tags):''}</small><small><span class="pill ${flashStatusClass(c)}">${flashStatus(c)}</span> ${esc(dueText)} • ${c.reviewLog?.length||0} revisão(ões)</small></div><div class="flash-actions"><button class="btn small" data-flash-edit="${esc(c.id)}">Editar</button><button class="btn small danger" data-flash-delete="${esc(c.id)}">Excluir</button></div></div>`;
  }).join(''):'<div class="empty">Nenhum cartão encontrado. Use o botão “Deck inicial (217)” acima para carregar os 217 cartões prontos, ou crie seu primeiro flashcard.</div>';
  $('flashCollection').querySelectorAll('[data-flash-edit]').forEach(b=>b.addEventListener('click',()=>editFlashcard(b.dataset.flashEdit)));
  $('flashCollection').querySelectorAll('[data-flash-delete]').forEach(b=>b.addEventListener('click',()=>deleteFlashcard(b.dataset.flashDelete)));
}
function renderFlashcards() {
  const data=stateData();
  // Semear o deck inicial na primeira vez que a coleção é exibida vazia.
  // Não apaga nem duplica nada: só adiciona os cartões que faltam.
  const wasSeeded = !!data.settings?.starterDeckSeeded;
  const seeded = seedStarterDeck();
  if (seeded > 0 || (!wasSeeded && data.settings?.starterDeckSeeded)) app.save();
  const due=dueCards();
  const logs=data.flashcards.flatMap(c=>c.reviewLog||[]);
  $('flashTotal').textContent=data.flashcards.length;
  $('flashDue').textContent=due.length;
  $('flashToday').textContent=reviewedTodayCount();
  $('flashRetention').textContent=retentionStats();
  const opts=app.getSubjectCatalog().map(s=>`<option value="${esc(s.name)}">`).join('');
  $('subjectOptions3').innerHTML=opts;
  renderFlashReview();
  renderFlashCollection();
}

// Event binding
$('simExam').addEventListener('change',()=>renderSubjectChoices());
$('simForm').addEventListener('submit',saveSimulation);
$('simClearBtn').addEventListener('click',resetSimulationForm);
$('simFilter').addEventListener('change',renderSimulations);
$('simHistory').addEventListener('click',(event)=>{
  const edit=event.target.closest('[data-sim-edit]');
  const del=event.target.closest('[data-sim-delete]');
  if(edit) editSimulation(edit.dataset.simEdit);
  if(del) deleteSimulation(del.dataset.simDelete);
});
$('flashForm').addEventListener('submit',saveFlashcard);
$('flashClearBtn').addEventListener('click',resetFlashForm);
$('flashStartBtn').addEventListener('click',beginFlashReview);
$('flashFilterExam').addEventListener('change',renderFlashCollection);
$('flashFilterSearch').addEventListener('input',renderFlashCollection);

function renderAll() {
  renderSimulations();
  renderFlashcards();
}
window.studyTools = { renderAll, renderSimulations, renderFlashcards, restoreStarterDeck };

// Defaults for form controls and first render.
$('simDate').value=dateKey();
$('simExam').value='BCB';
$('simSource').value='FGV';
renderSubjectChoices();
resetFlashForm();
renderAll();
