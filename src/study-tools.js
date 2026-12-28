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
  }).join(''):'<div class="empty">Nenhum cartão encontrado. Crie seu primeiro flashcard acima.</div>';
  $('flashCollection').querySelectorAll('[data-flash-edit]').forEach(b=>b.addEventListener('click',()=>editFlashcard(b.dataset.flashEdit)));
  $('flashCollection').querySelectorAll('[data-flash-delete]').forEach(b=>b.addEventListener('click',()=>deleteFlashcard(b.dataset.flashDelete)));
}
function renderFlashcards() {
  const data=stateData();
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
window.studyTools = { renderAll, renderSimulations, renderFlashcards };

// Defaults for form controls and first render.
$('simDate').value=dateKey();
$('simExam').value='BCB';
$('simSource').value='FGV';
renderSubjectChoices();
resetFlashForm();
renderAll();
