const STORAGE_KEY = 'oriondocs_state_v1';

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
    return saved ? { ...defaultState, currentFilter: JSON.parse(saved).currentFilter || 'all' } : { ...defaultState };
  } catch (e) {
    return { ...defaultState };
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({currentFilter:state.currentFilter}));
  } catch (e) {
    // Ignore storage quota issues
  }
}


/* Supabase Auth */
let currentUser=null,currentProfile=null,authMode='login';
const supabaseClient=window.supabase.createClient(ORION_SUPABASE_URL,ORION_SUPABASE_PUBLISHABLE_KEY);
function openAuthModal(mode='login'){authMode=mode;renderAuthMode();openModal('modal-auth');}
function toggleAuthMode(){authMode=authMode==='login'?'signup':'login';renderAuthMode();}
function renderAuthMode(){const s=authMode==='signup';document.getElementById('auth-title').textContent=s?'Criar conta':'Entrar no ORIONDOCS';document.getElementById('auth-description').textContent=s?'Cadastre-se para salvar seus rascunhos.':'Acesse sua conta.';document.getElementById('auth-name-wrap').style.display=s?'flex':'none';document.getElementById('auth-password').autocomplete=s?'new-password':'current-password';document.getElementById('auth-submit').textContent=s?'Criar minha conta':'Entrar';document.getElementById('auth-toggle').textContent=s?'Já tenho uma conta':'Criar uma conta';}
async function handleAuthSubmit(e){e.preventDefault();const email=document.getElementById('auth-email').value.trim().toLowerCase(),password=document.getElementById('auth-password').value,name=document.getElementById('auth-name').value.trim(),btn=document.getElementById('auth-submit');btn.disabled=true;try{if(authMode==='signup'){const {data,error}=await supabaseClient.auth.signUp({email,password,options:{data:{display_name:name}}});if(error)throw error;if(!data.session){showToast('Conta criada. Confirme o e-mail para entrar.');closeModal('modal-auth');return;}currentUser=data.user;}else{const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});if(error)throw error;currentUser=data.user;}await loadCurrentProfile();await loadUserDocuments();closeModal('modal-auth');switchView('app');showToast('Conta conectada.');}catch(err){const m=String(err?.message||'').toLowerCase();showToast(m.includes('invalid login')?'E-mail ou senha incorretos.':'Não foi possível concluir. Confira os dados.');}finally{btn.disabled=false;}}
async function loadCurrentProfile(){if(!currentUser)return;const {data,error}=await supabaseClient.from('profiles').select('id,display_name,role').eq('id',currentUser.id).single();if(error)throw error;currentProfile=data;const n=document.getElementById('signed-in-email');if(n)n.textContent=currentUser.email||'Conta conectada';}
async function signOut(){const {error}=await supabaseClient.auth.signOut();if(error){showToast('Falha ao sair.');return;}currentUser=null;currentProfile=null;state.documents=[];switchView('landing');showToast('Você saiu da conta.');}
async function loadUserDocuments(){if(!currentUser)return;const {data,error}=await supabaseClient.from('forms').select('id,form_type,title,payload,status,created_at').eq('user_id',currentUser.id).order('created_at',{ascending:false});if(error)throw error;state.documents=(data||[]).map(r=>({id:r.id,time:new Date(r.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),status:'previa',category:r.form_type==='proposta'?'diploma':r.form_type==='relatorio'?'saude':'cnh',title:r.title,holder:r.payload?.holder||'',cpf:r.payload?.details||'',protocol:r.id.slice(0,8)}));updateMetrics();renderDocuments();}
document.addEventListener('DOMContentLoaded',async()=>{const {data}=await supabaseClient.auth.getSession();currentUser=data.session?.user||null;if(currentUser){try{await loadCurrentProfile();await loadUserDocuments();}catch(e){showToast('Não foi possível carregar a conta.');}}supabaseClient.auth.onAuthStateChange(async(_e,s)=>{currentUser=s?.user||null;if(currentUser){try{await loadCurrentProfile();await loadUserDocuments();}catch(e){console.error('Erro ao carregar conta.');}}else{currentProfile=null;state.documents=[];}});});

/* =========================================================
   VIEW & TAB NAVIGATION
========================================================= */
function switchView(viewName) { if(viewName==='app'&&!currentUser){openAuthModal('login');return;}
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
  switchView('app');
  switchTab('inicio');
  const map = {
    'Currículo': 'CURRÍCULO PROFISSIONAL',
    'Propostas': 'PROPOSTA COMERCIAL',
    'Saúde': 'RELATÓRIO PESSOAL'
  };
  openCreateModal(map[cat] || 'CURRÍCULO PROFISSIONAL');
}

function switchTab(tabName) {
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

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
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
      doc.cpf.toLowerCase().includes(query);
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
            <span class="doc-time">${escapeHtml(doc.time)}</span>
            <span class="status-badge ${doc.status}">${doc.status === 'final' ? 'FINAL' : 'PRÉVIA'}</span>
          </div>

          <div class="doc-info-col">
            <div class="doc-type-icon">${getCategoryIconSvg(doc.category)}</div>
            <div>
              <h3 class="doc-title">${escapeHtml(doc.title)}</h3>
              <p class="doc-subtitle">${escapeHtml(doc.holder)} • ${escapeHtml(doc.cpf)}</p>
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
          <strong>Protocolo:</strong> <span class="mono-text">${escapeHtml(doc.protocol)}</span><br/>
          <strong>Resolução:</strong> 300 DPI Alta Definição • Prévia ilustrativa<br/>
          <strong>Status:</strong> ${doc.status === 'final' ? 'Finalizado e liberado' : 'Aguardando finalização (1 crédito)'}
        </div>
      </article>
    `
    )
    .join('');
}

/* =========================================================
   DOCUMENT ACTIONS
========================================================= */
function openCreateModal(presetTitle) { if(!currentUser){openAuthModal('login');return;}
  if (presetTitle) {
    document.getElementById('doc-template-select').value = presetTitle;
  }
  openModal('modal-create');
}


async function handleCreateDocument(e){e.preventDefault();if(!currentUser){openAuthModal('login');return;}const title=document.getElementById('doc-template-select').value,holder=document.getElementById('doc-holder-input').value.trim(),details=document.getElementById('doc-cpf-input').value.trim(),formType=title.includes('PROPOSTA')?'proposta':title.includes('RELATÓRIO')?'relatorio':'curriculo',btn=e.target.querySelector('button[type="submit"]');btn.disabled=true;try{const {error}=await supabaseClient.from('forms').insert({user_id:currentUser.id,form_type:formType,title,payload:{holder,details}});if(error)throw error;await loadUserDocuments();closeModal('modal-create');switchTab('arquivos');showToast('Rascunho salvo na sua conta.');e.target.reset();}catch(err){showToast('Não foi possível salvar o rascunho.');}finally{btn.disabled=false;}}

function finalizeDoc(id){showToast('A emissão final depende da integração de pagamento e geração autorizada.');}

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
  const text = `${escapeHtml(doc.title)} | Titular: ${escapeHtml(doc.holder)} | Registro: ${escapeHtml(doc.cpf)} | Protocolo: ${escapeHtml(doc.protocol)}`;
  navigator.clipboard?.writeText(text);
  showToast('Dados copiados para a área de transferência!');
}

function toggleDetails(id) {
  const drawer = document.getElementById(`details-${id}`);
  if (drawer) drawer.classList.toggle('open');
}

function downloadDocPdf(id){showToast('PDF final ainda não habilitado.');}

function openPreviewModal(id) {
  const doc = state.documents.find(d => d.id === id);
  if (!doc) return;

  document.getElementById('preview-watermark-badge').textContent =
    doc.status === 'final' ? 'DOCUMENTO FINAL' : 'PRÉVIA ILUSTRATIVA';
  document.getElementById('preview-doc-time').textContent = doc.time;
  document.getElementById('preview-doc-module').textContent = doc.title;
  document.getElementById('preview-doc-holder').textContent = `Titular: ${escapeHtml(doc.holder)}`;
  document.getElementById('preview-doc-cpf').textContent = doc.cpf;

  drawSimulatedQr(doc.protocol);
  openModal('modal-preview');
}

function drawSimulatedQr(seedText){const c=document.getElementById('qr-canvas');if(!c)return;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#334155';x.font='10px sans-serif';x.textAlign='center';x.fillText('SEM QR CODE',c.width/2,c.height/2);}

/* =========================================================
   CREDITS & SIGNATURE PAD
========================================================= */
function addCredits(amount){closeModal('modal-recharge');showToast('Pagamento ainda não conectado; nenhum crédito foi cobrado.');}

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
