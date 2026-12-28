import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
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
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const continueGuestBtn = document.getElementById('continueGuestBtn');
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

function openAuth() {
  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-hidden', 'false');
  authLoading.classList.add('hidden');
  clearFeedback();

  if (!supabase) {
    authConfigError.classList.remove('hidden');
    authForm.classList.add('hidden');
    authModeArea.classList.add('hidden');
    authTitle.textContent = 'Sincronização indisponível';
    return;
  }

  authConfigError.classList.add('hidden');
  authForm.classList.remove('hidden');
  authModeArea.classList.remove('hidden');
  setAuthMode(authMode);
  authEmail.focus();
}

function closeAuth() {
  overlay.classList.add('hidden');
  overlay.setAttribute('aria-hidden', 'true');
  clearFeedback();
}

function setAccountButtons(user) {
  if (user) {
    loginBtn.classList.add('hidden');
    authUserLabel.textContent = user.email || 'Conta conectada';
    authUserLabel.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
  } else {
    loginBtn.classList.remove('hidden');
    authUserLabel.classList.add('hidden');
    logoutBtn.classList.add('hidden');
  }
}

function setCloudStatus(message, state = 'normal') {
  app?.setSaveText(message);
  const dot = document.querySelector('#saveStatus .dot');
  if (dot) {
    dot.style.background = state === 'error' ? '#e58b8b' : state === 'pending' ? '#e2bd70' : '#70d2a5';
  }
  if (cloudAccountStatus) {
    cloudAccountStatus.textContent = activeUser
      ? `Conta: ${activeUser.email || activeUser.id} • ${message}`
      : (message || 'Modo local: os dados ficam salvos neste navegador. Entre para ativar a sincronização na nuvem.');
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
    (Array.isArray(value.records) && value.records.length) ||
    (Array.isArray(value.simulations) && value.simulations.length) ||
    (Array.isArray(value.flashcards) && value.flashcards.length)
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

function startGuestMode() {
  if (activeUser) app.flushLocalSave?.();
  activeUser = null;
  loadedUserId = null;
  loadingUserId = null;
  cloudReady = false;
  pendingPayload = null;
  clearTimeout(saveTimer);
  app.setStorageScope(null);
  app.hydrateState(app.readStorageState());
  setAccountButtons(null);
  closeAuth();
  setCloudStatus('Modo local ativo • alterações salvas neste navegador.');
}

async function activateUser(session) {
  const user = session?.user;
  if (!user) return;
  const userId = user.id;
  if (loadedUserId === userId || loadingUserId === userId) return;

  // Persist pending edits before changing storage scope, then preserve the guest workspace.
  app.flushLocalSave?.();
  const guestState = app.getState();
  loadingUserId = userId;
  activeUser = user;
  cloudReady = false;
  app.setStorageScope(userId);
  setCloudStatus('Carregando seus dados da nuvem…', 'pending');

  try {
    const { data: remoteRow, error } = await supabase
      .from('study_progress')
      .select('payload, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;

    const perUserCache = parseStoredState(localStorage.getItem(userCacheKey(userId)) || '');
    if (remoteRow?.payload) {
      const localSavedAt = Date.parse(perUserCache?.lastSaved || '') || 0;
      const cloudSavedAt = Date.parse(remoteRow.updated_at || '') || 0;

      // Preserve account edits made offline: a newer account cache is uploaded to the cloud.
      if (perUserCache && localSavedAt > cloudSavedAt) {
        app.hydrateState(perUserCache);
        saveUserCache(perUserCache, userId);
        await writeCloud(perUserCache, userId);
        cloudReady = true;
        setCloudStatus('Alterações locais mais recentes foram recuperadas e sincronizadas na nuvem.');
      } else {
        // Cloud is authoritative when its copy is at least as recent as the local cache.
        app.hydrateState(remoteRow.payload);
        saveUserCache(remoteRow.payload, userId);
        cloudReady = true;
        setCloudStatus(`Dados carregados da nuvem • última atualização ${new Date(remoteRow.updated_at).toLocaleString('pt-BR')}`);
      }
    } else {
      // For a new account, bring the guest workspace into the cloud automatically.
      const initialState = perUserCache || (hasMeaningfulStudyData(guestState) ? guestState : app.freshState());
      app.hydrateState(initialState);
      saveUserCache(initialState, userId);
      await writeCloud(initialState, userId);
      cloudReady = true;
      setCloudStatus(hasMeaningfulStudyData(guestState)
        ? 'Seus estudos deste navegador foram importados para a nova conta.'
        : 'Conta conectada e dados iniciais sincronizados na nuvem.');
    }

    loadedUserId = userId;
    setAccountButtons(user);
    closeAuth();
  } catch (error) {
    console.error('Falha ao carregar dados do Supabase:', error);
    const perUserCache = parseStoredState(localStorage.getItem(userCacheKey(userId)) || '');
    app.hydrateState(perUserCache || guestState || app.freshState());
    cloudReady = false;
    loadedUserId = userId;
    setAccountButtons(user);
    closeAuth();
    setCloudStatus('Banco indisponível. Suas alterações ficam em cache local até a conexão ser restabelecida.', 'error');
  } finally {
    loadingUserId = null;
  }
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

loginBtn.addEventListener('click', openAuth);
continueGuestBtn.addEventListener('click', closeAuth);
overlay.addEventListener('click', (event) => {
  if (event.target === overlay) closeAuth();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !overlay.classList.contains('hidden')) closeAuth();
});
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
        setFeedback('Conta criada. Verifique seu e-mail e confirme o cadastro antes de entrar. Você pode continuar estudando sem conta enquanto isso.', 'success');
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
    app.flushLocalSave?.();
    if (window.cloudSync) await window.cloudSync.flush();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    startGuestMode();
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
  // The dashboard always opens in guest/local mode; authentication is optional.
  startGuestMode();

  if (!SUPABASE_URL || !SUPABASE_KEY || SUPABASE_URL.includes('SEU-PROJETO')) {
    setCloudStatus('Modo local ativo • configure o Supabase para habilitar a sincronização.');
    return;
  }

  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    supabase.auth.onAuthStateChange((event, session) => {
      // Defer database calls outside the Auth callback.
      setTimeout(() => {
        if (session?.user) activateUser(session);
        else if (event === 'SIGNED_OUT') startGuestMode();
      }, 0);
    });

    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session) await activateUser(data.session);
    else setCloudStatus('Modo local ativo • entre para sincronizar seus estudos na nuvem.');
  } catch (error) {
    console.error('Erro ao inicializar Supabase Auth:', error);
    setCloudStatus('Modo local ativo • não foi possível conectar ao Supabase. Você pode continuar estudando neste navegador.', 'error');
  }
}

init();
