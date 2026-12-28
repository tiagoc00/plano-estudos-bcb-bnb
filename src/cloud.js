import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const LEGACY_MIGRATION_KEY = 'plano_bcb_bnb_2027_cloud_migration_v1';
const app = window.studyApp;

const overlay = document.getElementById('cloudAuthOverlay');
const authLoading = document.getElementById('authLoading');
const authConfigError = document.getElementById('authConfigError');
const authForm = document.getElementById('authForm');
const authModeArea = document.getElementById('authModeArea');
const authModeToggle = document.getElementById('authModeToggle');
const authModeHint = document.getElementById('authModeHint');
const authTitle = document.getElementById('authTitle');
const authSubmit = document.getElementById('authSubmit');
const authFeedback = document.getElementById('authFeedback');
const authEmail = document.getElementById('authEmail');
const authPassword = document.getElementById('authPassword');
const authUserLabel = document.getElementById('authUserLabel');
const logoutBtn = document.getElementById('logoutBtn');
const cloudAccountStatus = document.getElementById('cloudAccountStatus');

let supabase = null;
let authMode = 'signin';
let activeUser = null;
let loadedUserId = null;
let loadingUserId = null;
let cloudReady = false;
let saveTimer = null;
let saveChain = Promise.resolve();
let pendingPayload = null;

function setFeedback(message, type = 'info') {
  authFeedback.textContent = message;
  authFeedback.className = `auth-feedback ${type}`;
  authFeedback.classList.remove('hidden');
}

function clearFeedback() {
  authFeedback.textContent = '';
  authFeedback.className = 'auth-feedback hidden';
}

function showAuth(message = '') {
  overlay.classList.remove('hidden');
  authLoading.classList.add('hidden');
  authForm.classList.remove('hidden');
  authModeArea.classList.remove('hidden');
  if (message) setFeedback(message, 'error');
}

function showApp(user) {
  overlay.classList.add('hidden');
  activeUser = user;
  authUserLabel.textContent = user.email || 'Conta conectada';
  authUserLabel.classList.remove('hidden');
  logoutBtn.classList.remove('hidden');
  if (cloudAccountStatus) {
    cloudAccountStatus.textContent = `Conta conectada: ${user.email || user.id}. Os dados são separados por usuário.`;
  }
}

function setCloudStatus(message, state = 'normal') {
  app?.setSaveText(message);
  const dot = document.querySelector('#saveStatus .dot');
  if (dot) {
    dot.style.background = state === 'error' ? '#e58b8b' : state === 'pending' ? '#e2bd70' : '#70d2a5';
  }
  if (cloudAccountStatus && activeUser) {
    cloudAccountStatus.textContent = `Conta: ${activeUser.email || activeUser.id} • ${message}`;
  }
}

function userCacheKey(userId) {
  return `${app.storageKey}:user:${userId}`;
}

function parseStoredState(value) {
  try {
    const parsed = JSON.parse(value);
    if (!parsed || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hasMeaningfulStudyData(value) {
  if (!value || typeof value !== 'object') return false;
  return Boolean(
    Object.keys(value.checks || {}).length ||
    Object.keys(value.weekChecks || {}).length ||
    Object.keys(value.roadmapChecks || {}).length ||
    (Array.isArray(value.doubts) && value.doubts.length) ||
    (Array.isArray(value.records) && value.records.length)
  );
}

function saveUserCache(payload, userId = activeUser?.id) {
  if (!userId) return;
  try {
    localStorage.setItem(userCacheKey(userId), JSON.stringify(payload));
  } catch (error) {
    console.warn('Não foi possível atualizar o cache local por usuário.', error);
  }
}

async function writeCloud(payload, userId) {
  const snapshot = JSON.parse(JSON.stringify(payload));
  saveChain = saveChain.catch(() => undefined).then(async () => {
    const { error } = await supabase
      .from('study_progress')
      .upsert({
        user_id: userId,
        payload: snapshot,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' });

    if (error) throw error;
    if (activeUser?.id === userId) {
      cloudReady = true;
      setCloudStatus(`Sincronizado na nuvem às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`);
    }
  });
  return saveChain;
}

async function activateUser(session) {
  const user = session?.user;
  if (!user) return;
  const userId = user.id;
  if (loadedUserId === userId || loadingUserId === userId) return;

  loadingUserId = userId;
  activeUser = user;
  cloudReady = false;
  setCloudStatus('Carregando seus dados…', 'pending');

  try {
    const { data: remoteRow, error } = await supabase
      .from('study_progress')
      .select('payload, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;

    if (remoteRow?.payload) {
      app.hydrateState(remoteRow.payload);
      saveUserCache(remoteRow.payload, userId);
      cloudReady = true;
      setCloudStatus(`Dados carregados da nuvem • última atualização ${new Date(remoteRow.updated_at).toLocaleString('pt-BR')}`);
    } else {
      const perUserCache = parseStoredState(localStorage.getItem(userCacheKey(userId)) || '');
      let initialState = perUserCache;

      // Migra automaticamente o localStorage legado apenas uma vez, para a primeira conta.
      // Isso cobre atualizações no mesmo domínio/origem do navegador.
      if (!initialState && localStorage.getItem(LEGACY_MIGRATION_KEY) !== 'done') {
        const legacyState = parseStoredState(localStorage.getItem(app.storageKey) || '');
        if (hasMeaningfulStudyData(legacyState)) initialState = legacyState;
        localStorage.setItem(LEGACY_MIGRATION_KEY, 'done');
      }

      if (!initialState) initialState = app.freshState();
      app.hydrateState(initialState);
      saveUserCache(initialState, userId);
      await writeCloud(initialState, userId);
      cloudReady = true;
      setCloudStatus('Conta criada e dados iniciais sincronizados na nuvem.');
    }

    loadedUserId = userId;
    showApp(user);
  } catch (error) {
    console.error('Falha ao carregar dados do Supabase:', error);
    const perUserCache = parseStoredState(localStorage.getItem(userCacheKey(userId)) || '');
    app.hydrateState(perUserCache || app.freshState());
    cloudReady = false;
    loadedUserId = userId;
    showApp(user);
    setCloudStatus('Banco indisponível. As alterações ficarão em cache local até corrigir a conexão.', 'error');
  } finally {
    loadingUserId = null;
  }
}

function handleSignedOut() {
  activeUser = null;
  loadedUserId = null;
  loadingUserId = null;
  cloudReady = false;
  pendingPayload = null;
  clearTimeout(saveTimer);
  authUserLabel.classList.add('hidden');
  logoutBtn.classList.add('hidden');
  app.hydrateState(app.freshState());
  authPassword.value = '';
  clearFeedback();
  showAuth();
  app.setSaveText('Entre para sincronizar seus dados na nuvem.');
  if (cloudAccountStatus) cloudAccountStatus.textContent = 'Nenhuma conta conectada.';
}

function queueCloudSave(payload) {
  if (!activeUser) return;
  const snapshot = JSON.parse(JSON.stringify(payload));
  pendingPayload = snapshot;
  saveUserCache(snapshot, activeUser.id);

  if (!navigator.onLine) {
    setCloudStatus('Sem conexão: cópia local salva; aguardando internet.', 'pending');
    return;
  }
  if (!cloudReady) {
    setCloudStatus('Cópia local salva; sincronização pendente de conexão com o banco.', 'pending');
    return;
  }

  setCloudStatus('Salvando na nuvem…', 'pending');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const toSave = pendingPayload;
    const userId = activeUser?.id;
    if (!toSave || !userId || !cloudReady) return;
    try {
      await writeCloud(toSave, userId);
      if (pendingPayload === toSave) pendingPayload = null;
    } catch (error) {
      console.error('Falha ao sincronizar progresso:', error);
      setCloudStatus('Falha ao sincronizar. Cópia local preservada; tente novamente.', 'error');
    }
  }, 700);
}

window.cloudSync = {
  isAuthenticated: () => Boolean(activeUser),
  queueSave: queueCloudSave,
  flush: async () => {
    clearTimeout(saveTimer);
    if (activeUser && cloudReady && navigator.onLine) {
      const payload = app.getState();
      const userId = activeUser.id;
      await writeCloud(payload, userId);
      pendingPayload = null;
    }
  }
};

function setAuthMode(mode) {
  authMode = mode;
  clearFeedback();
  const creating = mode === 'signup';
  authTitle.textContent = creating ? 'Crie sua conta' : 'Acesse seu plano de estudos';
  authSubmit.textContent = creating ? 'Criar conta' : 'Entrar';
  authPassword.autocomplete = creating ? 'new-password' : 'current-password';
  authModeHint.textContent = creating ? 'Já tem uma conta?' : 'Ainda não tem uma conta?';
  authModeToggle.textContent = creating ? 'Entrar' : 'Criar conta';
}

authModeToggle.addEventListener('click', () => setAuthMode(authMode === 'signin' ? 'signup' : 'signin'));

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) return;
  clearFeedback();
  authSubmit.disabled = true;
  authSubmit.textContent = authMode === 'signup' ? 'Criando conta…' : 'Entrando…';

  const email = authEmail.value.trim();
  const password = authPassword.value;

  try {
    if (authMode === 'signup') {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin }
      });
      if (error) throw error;
      if (data.session) {
        await activateUser(data.session);
      } else {
        setFeedback('Conta criada. Verifique seu e-mail e confirme o cadastro antes de entrar.', 'success');
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await activateUser(data.session);
    }
  } catch (error) {
    setFeedback(error?.message || 'Não foi possível autenticar. Confira seus dados e tente novamente.', 'error');
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = authMode === 'signup' ? 'Criar conta' : 'Entrar';
  }
});

logoutBtn.addEventListener('click', async () => {
  logoutBtn.disabled = true;
  try {
    if (window.cloudSync) await window.cloudSync.flush();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    handleSignedOut();
  } catch (error) {
    setCloudStatus(error?.message || 'Não foi possível sair da conta.', 'error');
  } finally {
    logoutBtn.disabled = false;
  }
});

window.addEventListener('online', async () => {
  if (!activeUser) return;
  try {
    const payload = pendingPayload || app.getState();
    await writeCloud(payload, activeUser.id);
    cloudReady = true;
    pendingPayload = null;
  } catch (error) {
    setCloudStatus('Internet voltou, mas a sincronização falhou. Verifique o banco e tente novamente.', 'error');
  }
});

async function init() {
  if (!SUPABASE_URL || !SUPABASE_KEY || SUPABASE_URL.includes('SEU-PROJETO')) {
    authLoading.classList.add('hidden');
    authConfigError.classList.remove('hidden');
    authForm.classList.add('hidden');
    authModeArea.classList.add('hidden');
    return;
  }

  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    supabase.auth.onAuthStateChange((event, session) => {
      // Adia chamadas de banco para fora do callback do Auth.
      setTimeout(() => {
        if (session?.user) activateUser(session);
        else if (event === 'SIGNED_OUT') handleSignedOut();
      }, 0);
    });

    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    authLoading.classList.add('hidden');
    authForm.classList.remove('hidden');
    authModeArea.classList.remove('hidden');

    if (data.session) await activateUser(data.session);
    else showAuth();
  } catch (error) {
    console.error('Erro ao inicializar Supabase Auth:', error);
    authLoading.classList.add('hidden');
    showAuth(error?.message || 'Não foi possível conectar ao Supabase. Confira a configuração.');
  }
}

init();
