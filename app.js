window.ORION_SUPABASE_CONFIG = {
  url: "https://eeplmisryfzwpaicocse.supabase.co",
  anonKey: "sb_publishable_pkyAafZnwOvk5gnNQ1EeBw_8dsvfQKs"
};
/* ORIONDOCS — autenticação e persistência Supabase (com RLS no servidor). */
(() => {
  const cfg = window.ORION_SUPABASE_CONFIG || {};
  const configured = cfg.url?.startsWith('https://') && cfg.anonKey && !cfg.anonKey.includes('COLE_AQUI');
  const client = configured && window.supabase
    ? window.supabase.createClient(cfg.url, cfg.anonKey)
    : null;
  let currentUser = null;
  let currentRole = 'user';

  const status = (message, error = false) => {
    const el = document.getElementById('auth-message');
    if (el) { el.textContent = message; el.dataset.error = error ? 'true' : 'false'; }
  };
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  async function refreshSession() {
    if (!client) return;
    const { data } = await client.auth.getSession();
    currentUser = data.session?.user || null;
    if (currentUser) {
      const { data: profile } = await client.from('profiles').select('full_name, role').eq('id', currentUser.id).maybeSingle();
      currentRole = profile?.role || 'user';
      const name = profile?.full_name || currentUser.email?.split('@')[0] || 'cliente';
      const nameEl = document.getElementById('user-display-name');
      if (nameEl) nameEl.textContent = `${name}.`;
      const accountName = document.querySelector('.account-name-row h2');
      if (accountName) accountName.textContent = name;
      const adminNav = document.getElementById('admin-nav-item');
      if (adminNav) adminNav.hidden = currentRole !== 'owner';
      const userEmail = document.getElementById('account-user-email');
      if (userEmail) userEmail.textContent = currentUser.email || '';
      const { data: docs } = await client.from('documents').select('id, title, document_type, form_data, status, created_at').eq('user_id', currentUser.id).order('created_at', { ascending: false });
      window.setCloudDocuments?.((docs || []).map(d => ({
        id: d.id, time: new Date(d.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        status: 'previa', category: d.document_type, title: d.title,
        holder: d.form_data?.holder || '', subtitle: d.form_data?.subtitle || '',
        description: d.form_data?.description || '', protocol: String(d.id).slice(0, 12).toUpperCase()
      })));
    } else {
      window.clearUserDocuments?.();
    }
  }

  async function signUp(event) {
    event.preventDefault();
    if (!client) return status('Configure a URL e a chave pública do Supabase em js/supabase-config.js antes de ativar o cadastro.', true);
    const name = document.getElementById('auth-name').value.trim();
    const email = document.getElementById('auth-email-create').value.trim();
    const password = document.getElementById('auth-password-create').value;
    if (password.length < 10) return status('Use uma senha com pelo menos 10 caracteres.', true);
    const { error } = await client.auth.signUp({ email, password, options: { data: { full_name: name } } });
    if (error) return status(error.message, true);
    status('Cadastro enviado. Confira seu e-mail para confirmar a conta.');
  }

  async function signIn(event) {
    event.preventDefault();
    if (!client) return status('O backend ainda não está configurado. Consulte o arquivo SETUP.md.', true);
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) return status(error.message, true);
    await refreshSession();
    closeModal('modal-auth');
    enterDashboard();
    status('');
  }

  async function saveDocument(doc) {
    if (!client || !currentUser) return { localOnly: true };
    const { error } = await client.from('documents').insert({
      user_id: currentUser.id,
      title: doc.title,
      document_type: doc.category,
      form_data: { holder: doc.holder, subtitle: doc.subtitle, description: doc.description },
      status: 'preview'
    });
    if (error) { console.error(error); return { error }; }
    return { ok: true };
  }

  async function loadAdminData() {
    if (currentUser?.id === 'demo-owner' && currentRole === 'owner') {
      const users = [
        { full_name: 'Mariana Costa', email: 'mariana@email.com', role: 'user' },
        { full_name: 'Lucas Almeida', email: 'lucas@email.com', role: 'user' },
        { full_name: 'Beatriz Souza', email: 'beatriz@email.com', role: 'user' },
        { full_name: 'Rafael Mendes', email: 'rafael@email.com', role: 'user' }
      ];
      const docs = [
        { title: 'Currículo profissional', document_type: 'Currículo', status: 'Prévia', created_at: new Date().toISOString(), form_data: { nome: 'Mariana Costa', área: 'Design gráfico' } },
        { title: 'Proposta comercial', document_type: 'Proposta', status: 'Aguardando revisão', created_at: new Date(Date.now()-3600000).toISOString(), form_data: { empresa: 'Almeida Studio', contato: 'Lucas Almeida' } },
        { title: 'Relatório personalizado', document_type: 'Relatório', status: 'Concluído', created_at: new Date(Date.now()-86400000).toISOString(), form_data: { responsável: 'Beatriz Souza', projeto: 'Relatório mensal' } }
      ];
      const usersEl = document.getElementById('admin-users-list');
      const docsEl = document.getElementById('admin-documents-list');
      if (usersEl) usersEl.innerHTML = users.map(u => `<div class="admin-row"><strong>${escapeHtml(u.full_name)}</strong><span>${escapeHtml(u.email)}</span><small>${escapeHtml(u.role)}</small></div>`).join('');
      if (docsEl) docsEl.innerHTML = docs.map(d => `<div class="admin-row"><strong>${escapeHtml(d.title)}</strong><span>${escapeHtml(d.document_type)}</span><small>${escapeHtml(d.status)} · ${new Date(d.created_at).toLocaleString('pt-BR')}</small><p>${escapeHtml(JSON.stringify(d.form_data))}</p></div>`).join('');
      document.getElementById('admin-users-count').textContent = users.length;
      document.getElementById('admin-docs-count').textContent = docs.length;
      return;
    }
    if (!client || !currentUser || currentRole !== 'owner') {
      showToast('Acesso restrito ao proprietário.'); return;
    }
    const [usersRes, docsRes] = await Promise.all([
      client.rpc('owner_user_directory'),
      client.from('documents').select('id, title, document_type, status, created_at, user_id, form_data').order('created_at', { ascending: false }).limit(100)
    ]);
    if (usersRes.error || docsRes.error) { showToast('Não foi possível carregar os dados administrativos.'); return; }
    const users = usersRes.data || [], docs = docsRes.data || [];
    const usersEl = document.getElementById('admin-users-list');
    const docsEl = document.getElementById('admin-documents-list');
    if (usersEl) usersEl.innerHTML = users.map(u => `<div class="admin-row"><strong>${escapeHtml(u.full_name || 'Sem nome')}</strong><span>${escapeHtml(u.email || u.id.slice(0,8))}</span><small>${escapeHtml(u.role)}</small></div>`).join('') || '<p>Nenhum usuário.</p>';
    if (docsEl) docsEl.innerHTML = docs.map(d => `<div class="admin-row"><strong>${escapeHtml(d.title)}</strong><span>${escapeHtml(d.document_type)}</span><small>${escapeHtml(d.status)} · ${new Date(d.created_at).toLocaleString('pt-BR')}</small><p>${escapeHtml(JSON.stringify(d.form_data || {}))}</p></div>`).join('') || '<p>Nenhum formulário recebido.</p>';
    const usersCount = document.getElementById('admin-users-count');
    const docsCount = document.getElementById('admin-docs-count');
    if (usersCount) usersCount.textContent = users.length;
    if (docsCount) docsCount.textContent = docs.length;
  }

  async function signOut() {
    if (client) await client.auth.signOut();
    currentUser = null; currentRole = 'user';
    window.clearUserDocuments?.();
    const adminNav = document.getElementById('admin-nav-item');
    if (adminNav) adminNav.hidden = true;
    switchView('landing');
    showToast('Você saiu da sua conta.');
  }

  function demoOwner() {
    currentUser = { id: 'demo-owner', email: 'owner@oriondocs.demo' };
    currentRole = 'owner';
    const adminNav = document.getElementById('admin-nav-item');
    if (adminNav) adminNav.hidden = false;
    const userEmail = document.getElementById('account-user-email');
    if (userEmail) userEmail.textContent = currentUser.email;
    const nameEl = document.getElementById('user-display-name');
    if (nameEl) nameEl.textContent = 'Proprietário.';
    closeModal('modal-auth');
    enterDashboard();
    switchTab('admin');
    loadAdminData();
    showToast('Modo de demonstração OWNER ativado.');
  }

  window.orionAuth = {
    configured: !!client,
    get user() { return currentUser; },
    get role() { return currentRole; },
    signUp, signIn, signOut, refreshSession, saveDocument, loadAdminData, demoOwner,
    openAuth() { openModal('modal-auth'); }
  };
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('signup-form')?.addEventListener('submit', signUp);
    document.getElementById('login-form')?.addEventListener('submit', signIn);
    refreshSession();
  });
})();

  

/* ===== APLICAÇÃO ORIONDOCS ===== */

const STORAGE_KEY = 'oriondocs_state_v2';

const defaultState = {
  credits: 0,
  freePreviews: 2,
  currentFilter: 'all',
  signatureDataUrl: null,
  documents: []
};

let state = loadState();

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? { ...defaultState, ...JSON.parse(saved) } : { ...defaultState };
  } catch (e) {
    return { ...defaultState };
  }
}

function saveState() {
  if (window.orionAuth?.configured && window.orionAuth.user) return; // dados autenticados são persistidos no Supabase
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // Ignore storage quota issues
  }
}

/* =========================================================
   VIEW & TAB NAVIGATION
========================================================= */
function switchView(viewName) {
  document.querySelectorAll('.view-container').forEach(v => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function enterDashboard() {
  switchView('app');
  switchTab('inicio');
}

function enterDashboardWithCategory(cat) {
  if (window.orionAuth?.configured && !window.orionAuth.user) { window.orionAuth.openAuth(); return; }
  switchView('app');
  switchTab('inicio');
  const map = {
    'Currículos': 'Currículo profissional',
    'Certificados': 'Certificado personalizado',
    'Propostas': 'Proposta comercial'
  };
  openCreateModal(map[cat] || 'Currículo profissional');
}

function switchTab(tabName) {
  if (tabName === 'admin' && window.orionAuth?.role !== 'owner') { showToast('Área exclusiva do proprietário.'); return; }
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById(`tab-${tabName}`);
  if (panel) panel.classList.add('active');

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* =========================================================
   THEME TOGGLE
========================================================= */
function toggleTheme() {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  showToast(next === 'light' ? 'Tema claro ativado' : 'Tema escuro Obsidian ativado');
}

/* =========================================================
   METRICS & RENDERING
========================================================= */
function updateMetrics() {
  const total = state.documents.length;
  const finals = state.documents.filter(d => d.status === 'final').length;
  const previews = state.documents.filter(d => d.status === 'previa').length;

  // Header & Início Ring
  document.getElementById('header-credits-count').textContent = state.credits;
  document.getElementById('ring-credits-value').textContent = state.credits;
  document.getElementById('free-previews-count').textContent = state.freePreviews;

  // Ring SVG progress
  const circumference = 351.86;
  const pct = Math.min(state.credits / 10, 1);
  const offset = circumference - (pct * circumference || 28);
  document.getElementById('credits-ring-arc').style.strokeDashoffset = offset;

  // Arquivos statement
  document.getElementById('stat-total-files').textContent = total;
  document.getElementById('stat-finals').textContent = finals;
  document.getElementById('stat-previews').textContent = previews;
  document.getElementById('stat-credits').textContent = state.credits;

  document.getElementById('filter-count-all').textContent = total;
  document.getElementById('filter-count-final').textContent = finals;
  document.getElementById('filter-count-previa').textContent = previews;
  document.getElementById('today-docs-count').textContent = total;

  // Conta tab
  document.getElementById('acc-credits').textContent = `${state.credits} créditos`;
  document.getElementById('acc-previews').textContent = `${state.freePreviews} restantes`;

  if (state.signatureDataUrl) {
    const img = document.getElementById('saved-signature-preview');
    img.src = state.signatureDataUrl;
    img.style.display = 'block';
    document.getElementById('no-signature-msg').style.display = 'none';
  }
}

function setFilter(filter, btnEl) {
  state.currentFilter = filter;
  document.querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderDocuments();
}

function getCategoryIconSvg(category) {
  if (category === 'saude') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/>
      <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/>
      <circle cx="20" cy="10" r="2"/>
    </svg>`;
  }
  if (category === 'diploma') {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
      <path d="M6 12v5c3 3 9 3 12 0v-5"/>
    </svg>`;
  }
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/>
    <circle cx="7" cy="17" r="2"/>
    <circle cx="17" cy="17" r="2"/>
  </svg>`;
}

function renderDocuments() {
  const container = document.getElementById('documents-list');
  const query = (document.getElementById('search-docs-input')?.value || '').toLowerCase().trim();

  const filtered = state.documents.filter(doc => {
    const matchesFilter = state.currentFilter === 'all' || doc.status === state.currentFilter;
    const matchesQuery =
      !query ||
      doc.title.toLowerCase().includes(query) ||
      doc.holder.toLowerCase().includes(query) ||
      (doc.subtitle || '').toLowerCase().includes(query);
    return matchesFilter && matchesQuery;
  });

  if (!filtered.length) {
    container.innerHTML = `<div class="doc-card" style="text-align:center;color:var(--text-secondary);">Nenhum arquivo encontrado para este filtro.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map(
      doc => `
      <article class="doc-card">
        <div class="doc-card-top">
          <div class="doc-time-col">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
            <span class="doc-time">${doc.time}</span>
            <span class="status-badge ${doc.status}">${doc.status === 'final' ? 'ARQUIVO' : 'PRÉVIA'}</span>
          </div>

          <div class="doc-info-col">
            <div class="doc-type-icon">${getCategoryIconSvg(doc.category)}</div>
            <div>
              <h3 class="doc-title">${doc.title}</h3>
              <p class="doc-subtitle">${doc.holder} • ${doc.subtitle || ''}</p>
            </div>
          </div>
        </div>

        <div class="doc-actions-grid">
          <button class="doc-btn primary" onclick="downloadDocPdf('${doc.id}')">
            ⬇ Baixar PDF
          </button>
          <button class="doc-btn" onclick="openPreviewModal('${doc.id}')">
            👁 Imagem
          </button>
          <button class="doc-btn" onclick="renameDoc('${doc.id}')">
            ✏️ Nome
          </button>
          <button class="doc-btn" onclick="finalizeDoc('${doc.id}')">
            ✅ Finalizar
          </button>
          <button class="doc-btn" onclick="copyDocData('${doc.id}')">
            📋 Copiar dados
          </button>
          <button class="doc-btn" onclick="toggleDetails('${doc.id}')">
            Detalhes ⌄
          </button>
        </div>

        <div id="details-${doc.id}" class="doc-details-drawer">
          <strong>Protocolo:</strong> <span class="mono-text">${doc.protocol}</span><br/>
          <strong>Tipo:</strong> Documento personalizado • sem validação oficial<br/>
          <strong>Status:</strong> ${'Prévia disponível para exportação em PDF'}
        </div>
      </article>
    `
    )
    .join('');
}

// Recebe a coleção autenticada carregada pelo backend Supabase.
window.setCloudDocuments = function(rows) {
  state.documents = rows;
  updateMetrics();
  renderDocuments();
};
window.clearUserDocuments = function() {
  state.documents = [];
  try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
  updateMetrics();
  renderDocuments();
};

/* =========================================================
   DOCUMENT ACTIONS
========================================================= */
function openCreateModal(presetTitle) {
  if (window.orionAuth?.configured && !window.orionAuth.user) { window.orionAuth.openAuth(); return; }
  if (presetTitle) {
    document.getElementById('doc-template-select').value = presetTitle;
  }
  openModal('modal-create');
}

function handleCreateDocument(e) {
  e.preventDefault();
  const title = document.getElementById('doc-template-select').value;
  const holder = document.getElementById('doc-holder-input').value.trim().toUpperCase();
  const subtitle = document.getElementById('doc-reference-input').value.trim();
  const description = document.getElementById('doc-description-input')?.value.trim() || '';

  if (state.freePreviews <= 0 && state.credits <= 0) {
    closeModal('modal-create');
    openModal('modal-recharge');
    showToast('Sem prévias grátis hoje. Recarregue para continuar.');
    return;
  }

  if (state.freePreviews > 0) {
    state.freePreviews -= 1;
  }

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const category = title.toLowerCase().includes('certificado') ? 'certificado' : title.toLowerCase().includes('proposta') ? 'proposta' : 'curriculo';

  state.documents.unshift({
    id: 'doc-' + Date.now(),
    time: timeStr,
    status: 'previa',
    category,
    title,
    holder,
    subtitle,
    description,
    protocol: 'ORD-2026-' + Math.floor(10000 + Math.random() * 90000)
  });

  saveState();
  window.orionAuth?.saveDocument(state.documents[0]);
  updateMetrics();
  renderDocuments();
  closeModal('modal-create');
  switchTab('arquivos');
  showToast('Prévia gerada com sucesso!');
  e.target.reset();
}

function finalizeDoc(id) {
  const doc = state.documents.find(d => d.id === id);
  if (!doc) return;
  showToast('A exportação gera um documento personalizado. Pagamentos e integrações ainda precisam ser configurados.');
}

function renameDoc(id) {
  const doc = state.documents.find(d => d.id === id);
  if (!doc) return;
  const newName = prompt('Editar nome do titular:', doc.holder);
  if (newName && newName.trim()) {
    doc.holder = newName.trim().toUpperCase();
    saveState();
    renderDocuments();
    showToast('Nome atualizado!');
  }
}

function copyDocData(id) {
  const doc = state.documents.find(d => d.id === id);
  if (!doc) return;
  const text = `${doc.title} | Titular: ${doc.holder} | Registro: ${doc.subtitle || ''} | Protocolo: ${doc.protocol}`;
  navigator.clipboard?.writeText(text);
  showToast('Dados copiados para a área de transferência!');
}

function toggleDetails(id) {
  const drawer = document.getElementById(`details-${id}`);
  if (drawer) drawer.classList.toggle('open');
}

function downloadDocPdf(id) {
  const doc = state.documents.find(d => d.id === id);
  if (!doc) return;
  if (!window.jspdf?.jsPDF) { showToast('Biblioteca de PDF indisponível. Verifique sua conexão.'); return; }
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  pdf.setFillColor(6, 11, 25); pdf.rect(0, 0, pageWidth, 34, 'F');
  pdf.setTextColor(56, 189, 248); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(19);
  pdf.text('ORIONDOCS', 18, 21);
  pdf.setTextColor(255, 255, 255); pdf.setFontSize(9); pdf.setFont('helvetica', 'normal');
  pdf.text('DOCUMENTO PERSONALIZADO', 18, 28);
  pdf.setTextColor(20, 30, 48); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(17);
  pdf.text(doc.title, 18, 54, { maxWidth: pageWidth - 36 });
  pdf.setDrawColor(37, 99, 235); pdf.line(18, 61, pageWidth - 18, 61);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.text('Nome / responsável', 18, 76);
  pdf.setFont('helvetica', 'normal'); pdf.text(doc.holder || 'Não informado', 18, 84);
  pdf.setFont('helvetica', 'bold'); pdf.text('Área / referência', 18, 99);
  pdf.setFont('helvetica', 'normal'); pdf.text(doc.subtitle || 'Não informado', 18, 107);
  pdf.setFont('helvetica', 'bold'); pdf.text('Informações adicionais', 18, 122);
  pdf.setFont('helvetica', 'normal');
  const lines = pdf.splitTextToSize(doc.description || 'Sem informações adicionais.', pageWidth - 36);
  pdf.text(lines, 18, 130);
  const y = Math.min(255, 145 + lines.length * 6);
  pdf.setDrawColor(210, 220, 235); pdf.line(18, y, pageWidth - 18, y);
  pdf.setTextColor(100, 116, 139); pdf.setFontSize(8);
  pdf.text('Arquivo personalizado criado pelo usuário. Não é documento público, oficial ou certificação de terceiros.', 18, y + 8, { maxWidth: pageWidth - 36 });
  pdf.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, 18, y + 15);
  pdf.save(`${(doc.title || 'documento').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
  showToast('PDF personalizado gerado.');
}

function openPreviewModal(id) {
  const doc = state.documents.find(d => d.id === id);
  if (!doc) return;

  document.getElementById('preview-watermark-badge').textContent =
    'PRÉVIA • DOCUMENTO PERSONALIZADO';
  document.getElementById('preview-doc-time').textContent = doc.time;
  document.getElementById('preview-doc-module').textContent = doc.title;
  document.getElementById('preview-doc-holder').textContent = `Titular: ${doc.holder}`;
  document.getElementById('preview-doc-reference').textContent = doc.subtitle || '';
  const description = document.getElementById('preview-doc-description');
  if (description) description.textContent = doc.description || '';

  openModal('modal-preview');
}


/* =========================================================
   CREDITS & SIGNATURE PAD
========================================================= */
function addCredits() {
  closeModal('modal-recharge');
  showToast('Pagamentos ainda não estão conectados. Nenhum crédito foi cobrado ou adicionado.');
}

let isDrawing = false;
function initSignaturePad() {
  const canvas = document.getElementById('signature-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#060B19';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';

  const getPos = e => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const start = e => {
    isDrawing = true;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = e => {
    if (!isDrawing) return;
    e.preventDefault();
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const stop = () => {
    isDrawing = false;
  };

  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', draw);
  canvas.addEventListener('mouseup', stop);
  canvas.addEventListener('mouseleave', stop);

  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', draw, { passive: false });
  canvas.addEventListener('touchend', stop);
}

function clearSignaturePad() {
  const canvas = document.getElementById('signature-canvas');
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function saveSignaturePad() {
  const canvas = document.getElementById('signature-canvas');
  state.signatureDataUrl = canvas.toDataURL('image/png');
  saveState();
  updateMetrics();
  closeModal('modal-signature');
  showToast('Assinatura salva com sucesso!');
}

function copyReferralLink() {
  const input = document.getElementById('referral-link-input');
  navigator.clipboard?.writeText(input.value);
  showToast('Link de indicação copiado!');
}

/* =========================================================
   MODALS & TOAST HELPERS
========================================================= */
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

function closeModalOnBackdrop(e, id) {
  if (e.target.id === id) closeModal(id);
}

let toastTimer;
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

document.addEventListener('DOMContentLoaded', () => {
  updateMetrics();
  renderDocuments();
  initSignaturePad();
});

  