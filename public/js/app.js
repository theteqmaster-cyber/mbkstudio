/**
 * MBK Studio — Frontend Application
 * Handles the full 5-step production wizard.
 */

const API = '/api';

// ─── State ───────────────────────────────────────────────────────────────────
const state = {
  currentView: 'studio',
  currentStep: 1,
  storyIdea: '',
  selectedGenre: null,
  targetMinutes: 6,
  hooks: [],
  selectedHookIndex: null,
  projectId: null,
  script: null,
  selectedVoice: null,
  genres: [],
  voices: [],
  progressStream: null,
};

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await loadConfig();
  bindEvents();
  renderVoices();
  showView('studio');
  showStep(1);
});

async function loadConfig() {
  try {
    const [genreRes, voiceRes] = await Promise.all([
      fetch(`${API}/genres`),
      fetch(`${API}/voices`),
    ]);
    const gData = await genreRes.json();
    const vData = await voiceRes.json();
    state.genres = gData.genres || [];
    state.voices = vData.voices || [];
    renderGenres();
    renderVoices();
  } catch (err) {
    showToast('Failed to load config. Is the server running?', 'error');
  }
}

// ─── Event Binding ────────────────────────────────────────────────────────────
function bindEvents() {
  // Nav
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const view = item.dataset.view;
      if (view === 'projects') loadProjects();
      showView(view);
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      item.classList.add('active');
    });
  });

  // Idea textarea
  const ideaTA = document.getElementById('story-idea');
  ideaTA.addEventListener('input', () => {
    state.storyIdea = ideaTA.value;
    document.getElementById('idea-char-count').textContent = ideaTA.value.length;
    updateHookButton();
  });

  // Duration buttons
  document.querySelectorAll('.dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.dur-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.targetMinutes = parseInt(btn.dataset.mins);
    });
  });

  // Generate hooks
  document.getElementById('btn-generate-hooks').addEventListener('click', generateHooks);

  // Regen hooks
  document.getElementById('btn-regen-hooks').addEventListener('click', generateHooks);

  // Use hook -> generate script
  document.getElementById('btn-use-hook').addEventListener('click', generateScript);

  // Regen script
  document.getElementById('btn-regen-script').addEventListener('click', generateScript);

  // Start production
  document.getElementById('btn-start-production').addEventListener('click', startProduction);

  // New project from projects view
  document.getElementById('btn-new-project').addEventListener('click', () => {
    showView('studio');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById('nav-studio').classList.add('active');
  });

  // Save settings
  document.getElementById('btn-save-settings').addEventListener('click', saveSettings);

  // Load saved settings
  const savedKey = localStorage.getItem('groq_api_key');
  if (savedKey) document.getElementById('setting-groq-key').value = savedKey;
}

// ─── Views ─────────────────────────────────────────────────────────────────────
function showView(view) {
  state.currentView = view;
  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  const el = document.getElementById(`view-${view}`);
  if (el) el.classList.remove('hidden');
}

// ─── Steps ─────────────────────────────────────────────────────────────────────
function showStep(step) {
  state.currentStep = step;
  document.querySelectorAll('.studio-step').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(`step-${getStepId(step)}`);
  if (el) el.classList.add('active');
  updatePipelineIndicator(step);
}

function getStepId(step) {
  return ['idea', 'hooks', 'script', 'production', 'export'][step - 1];
}

function updatePipelineIndicator(activeStep) {
  document.querySelectorAll('.pi-dot').forEach((dot, i) => {
    dot.classList.remove('active', 'done');
    if (i + 1 < activeStep) dot.classList.add('done');
    else if (i + 1 === activeStep) dot.classList.add('active');
  });
}

// ─── Genre Render ─────────────────────────────────────────────────────────────
function renderGenres() {
  const grid = document.getElementById('genre-grid');
  grid.innerHTML = state.genres.map(g => `
    <div class="genre-card" data-genre="${g.id}" id="genre-${g.id}">
      <span class="genre-icon">${g.icon}</span>
      <div class="genre-label">${g.label}</div>
      <div class="genre-desc">${g.description}</div>
    </div>
  `).join('');

  grid.querySelectorAll('.genre-card').forEach(card => {
    card.addEventListener('click', () => {
      grid.querySelectorAll('.genre-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      state.selectedGenre = card.dataset.genre;
      updateHookButton();
    });
  });
}

// ─── Voice Render ─────────────────────────────────────────────────────────────
function renderVoices() {
  const grid = document.getElementById('voice-grid');
  if (!grid || state.voices.length === 0) return;
  grid.innerHTML = state.voices.map(v => `
    <button class="voice-btn" data-voice="${v.id}">${v.label}</button>
  `).join('');

  grid.querySelectorAll('.voice-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      grid.querySelectorAll('.voice-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.selectedVoice = btn.dataset.voice;
    });
  });

  // Auto-select first
  const first = grid.querySelector('.voice-btn');
  if (first) { first.classList.add('selected'); state.selectedVoice = first.dataset.voice; }
}

function updateHookButton() {
  const btn = document.getElementById('btn-generate-hooks');
  btn.disabled = !(state.storyIdea.trim().length > 10 && state.selectedGenre);
}

// ─── Step 1 → Step 2: Generate Hooks ─────────────────────────────────────────
async function generateHooks() {
  if (!state.storyIdea || !state.selectedGenre) return;

  showLoading('Crafting your hooks...');
  try {
    const res = await fetch(`${API}/generate/hooks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storyIdea: state.storyIdea, genre: state.selectedGenre }),
    });

    if (!res.ok) throw new Error((await res.json()).error || 'Hook generation failed');
    const data = await res.json();
    state.hooks = Array.isArray(data.hooks) ? data.hooks : [];
    state.selectedHookIndex = null;

    renderHooks();
    showStep(2);
    showToast('Hooks generated!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    hideLoading();
  }
}

function renderHooks() {
  const container = document.getElementById('hooks-container');
  container.innerHTML = state.hooks.map((h, i) => `
    <div class="hook-card" data-index="${i}" id="hook-${i}">
      <div class="hook-text">"${h.hook}"</div>
      <div class="hook-meta">
        <div class="hook-score">
          <span>Curiosity</span>
          <div class="score-dots">
            ${Array.from({length:10}).map((_,j) => `<div class="score-dot ${j < (h.curiosityScore||7) ? 'filled' : ''}"></div>`).join('')}
          </div>
        </div>
        <div class="hook-rationale">${h.rationale || ''}</div>
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.hook-card').forEach(card => {
    card.addEventListener('click', () => {
      container.querySelectorAll('.hook-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      state.selectedHookIndex = parseInt(card.dataset.index);
      document.getElementById('btn-use-hook').disabled = false;
    });
  });
}

// ─── Step 2 → Step 3: Generate Script ─────────────────────────────────────────
async function generateScript() {
  if (state.selectedHookIndex === null) return;
  const hook = state.hooks[state.selectedHookIndex].hook;

  showLoading('Writing your story script...');
  try {
    const res = await fetch(`${API}/generate/script`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storyIdea: state.storyIdea,
        selectedHook: hook,
        genre: state.selectedGenre,
        targetMinutes: state.targetMinutes,
        projectId: state.projectId,
      }),
    });

    if (!res.ok) throw new Error((await res.json()).error || 'Script generation failed');
    const data = await res.json();
    state.projectId = data.projectId;
    state.script = data.script;

    renderScript(data.script);
    showStep(3);
    showToast('Script ready!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    hideLoading();
  }
}

function renderScript(script) {
  // Meta
  const meta = document.getElementById('script-meta');
  meta.innerHTML = `
    <div class="script-badge"><strong>${script.totalScenes}</strong> Scenes</div>
    <div class="script-badge"><strong>${state.targetMinutes}</strong> min target</div>
    <div class="script-badge"><strong>${state.selectedGenre}</strong> genre</div>
    <div class="script-badge"><strong>${script.title}</strong></div>
  `;

  // Scenes
  const container = document.getElementById('script-scenes');
  container.innerHTML = (script.scenes || []).map(s => `
    <div class="scene-card">
      <div class="scene-num">${String(s.id).padStart(2,'0')}</div>
      <div class="scene-narration">${s.narration}</div>
      <div class="scene-mood">${s.mood || 'neutral'}</div>
    </div>
  `).join('');
}

// ─── Step 3 → Step 4: Start Production ───────────────────────────────────────
async function startProduction() {
  if (!state.projectId) return;

  // Update voice in project if selected
  if (state.selectedVoice) {
    await fetch(`${API}/projects/${state.projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { voiceConfig: { name: state.selectedVoice, rate: '+0%', pitch: '+0Hz' } } }),
    }).catch(() => {});
  }

  showStep(4);
  renderProductionStages();
  startProgressStream();

  const res = await fetch(`${API}/produce/${state.projectId}`, { method: 'POST' });
  if (!res.ok) {
    showToast('Failed to start production', 'error');
  }
}

function renderProductionStages() {
  const stages = [
    { key: 'voice',     icon: '🎙️', label: 'Narration Voice' },
    { key: 'images',    icon: '🎨', label: 'Scene Images' },
    { key: 'video',     icon: '🎬', label: 'Video Clips & Motion' },
    { key: 'subtitles', icon: '📝', label: 'Subtitles' },
    { key: 'assembly',  icon: '🔧', label: 'Final Assembly' },
    { key: 'export',    icon: '✅', label: 'Export' },
  ];

  const container = document.getElementById('production-stages');
  container.innerHTML = stages.map(s => `
    <div class="stage-row" id="stage-${s.key}">
      <div class="stage-icon">${s.icon}</div>
      <div class="stage-label">${s.label}</div>
      <div class="stage-status" id="status-${s.key}">Waiting</div>
    </div>
  `).join('');
}

function startProgressStream() {
  if (state.progressStream) state.progressStream.close();

  state.progressStream = new EventSource(`${API}/progress/${state.projectId}`);

  state.progressStream.onmessage = (e) => {
    const data = JSON.parse(e.data);
    updateProductionUI(data);

    if (data.status === 'completed') {
      state.progressStream.close();
      setTimeout(() => showExportStep(data), 1000);
    } else if (data.status === 'error') {
      state.progressStream.close();
      showToast('Production encountered an error. Check logs.', 'error');
    }
  };

  state.progressStream.onerror = () => {
    // Reconnect silently
  };
}

function updateProductionUI(data) {
  const { progress, title } = data;
  document.getElementById('production-title').textContent =
    title || 'Processing...';

  Object.entries(progress || {}).forEach(([key, status]) => {
    const row = document.getElementById(`stage-${key}`);
    const statusEl = document.getElementById(`status-${key}`);
    if (!row || !statusEl) return;

    row.classList.remove('running', 'done', 'error');
    if (status === 'running' || status === 'done' || status === 'error') {
      row.classList.add(status);
    }

    const labels = { pending: 'Waiting', running: '⏳ Running...', done: '✅ Done', error: '❌ Error' };
    statusEl.textContent = labels[status] || status;
  });
}

// ─── Step 4 → Step 5: Export ───────────────────────────────────────────────────
async function showExportStep(data) {
  showStep(5);
  showToast('🎉 Your video is ready!', 'success');

  const panel = document.getElementById('export-panel');

  let seoData = null;
  let seoHTML = '';
  try {
    const seoRes = await fetch(`${API}/generate/seo/${state.projectId}`, { method: 'POST' });
    if (seoRes.ok) {
      const { seo } = await seoRes.json();
      seoData = seo;
      // Store on state for copy buttons — avoid inline JS quote issues
      state.seo = seo;
      seoHTML = `
        <div class="seo-box">
          <h4>📦 SEO Package</h4>
          <div class="seo-field">
            <label>Title <button class="seo-copy-btn" data-copy="title">📋 Copy</button></label>
            <div class="seo-value">${seo.optimizedTitle || ''}</div>
          </div>
          <div class="seo-field">
            <label>Description <button class="seo-copy-btn" data-copy="desc">📋 Copy</button></label>
            <div class="seo-value" style="max-height:120px;overflow-y:auto">${(seo.fullDescription || seo.description || '').replace(/\n/g,'<br>')}</div>
          </div>
          <div class="seo-field">
            <label>Tags <button class="seo-copy-btn" data-copy="tags">📋 Copy</button></label>
            <div class="seo-value">${(seo.tags || []).join(', ')}</div>
          </div>
        </div>
      `;
    }
  } catch {}

  panel.innerHTML = `
    ${data.exportPath ? `
      <div class="export-row">
        <div class="export-info">
          <div class="export-icon">📹</div>
          <div>
            <div class="export-label">Full Video (6 min)</div>
            <div class="export-sublabel">YouTube-ready MP4</div>
          </div>
        </div>
        <a class="btn btn-primary" href="${data.exportPath}" download>⬇ Download</a>
      </div>
    ` : ''}
    ${data.shortPath ? `
      <div class="export-row">
        <div class="export-info">
          <div class="export-icon">📱</div>
          <div>
            <div class="export-label">Short / Reel (60s)</div>
            <div class="export-sublabel">Vertical 9:16 — TikTok / Shorts / Reels</div>
          </div>
        </div>
        <a class="btn btn-primary" href="${data.shortPath}" download>⬇ Download</a>
      </div>
    ` : ''}
    ${seoHTML}
    <div style="margin-top:8px">
      <button class="btn btn-ghost" onclick="resetStudio()">+ Create Another Video</button>
    </div>
  `;
}

// ─── Projects View ─────────────────────────────────────────────────────────────
async function loadProjects() {
  const grid = document.getElementById('projects-grid');
  grid.innerHTML = '<p style="color:var(--text-muted);padding:20px">Loading projects...</p>';
  try {
    const res = await fetch(`${API}/projects`);
    const { projects } = await res.json();
    if (!projects.length) {
      grid.innerHTML = '<p style="color:var(--text-muted);padding:20px">No projects yet. Create your first video!</p>';
      return;
    }
    grid.innerHTML = projects.map(p => `
      <div class="project-card" id="pcard-${p.id}">
        <div class="project-status-badge status-${p.status}">${p.status}</div>
        <div class="project-card-title">${p.title}</div>
        <div class="project-card-meta">
          <span>🎬 ${p.genre || 'custom'}</span>
          <span>📅 ${new Date(p.updatedAt).toLocaleDateString()}</span>
        </div>
        <div class="project-card-actions">
          ${p.status === 'processing' ? `<button class="btn btn-primary" onclick="resumeProject('${p.id}')">👁 View Progress</button>` : ''}
          ${p.exportPath ? `<a class="btn btn-primary" href="${p.exportPath}" download>⬇ Download</a>` : ''}
          <button class="btn btn-ghost" onclick="deleteProject('${p.id}')">🗑 Delete</button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    grid.innerHTML = `<p style="color:var(--text-error)">${err.message}</p>`;
  }
}

async function deleteProject(id) {
  if (!confirm('Delete this project and all its files?')) return;
  await fetch(`${API}/projects/${id}`, { method: 'DELETE' });
  loadProjects();
}

async function resumeProject(id) {
  state.projectId = id;
  // Switch UI to Studio View
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('nav-studio').classList.add('active');
  showView('studio');
  
  // Setup Production step
  showStep(4);
  renderProductionStages();
  startProgressStream();
}

// ─── Settings ─────────────────────────────────────────────────────────────────
function saveSettings() {
  const key = document.getElementById('setting-groq-key').value.trim();
  if (key) {
    localStorage.setItem('groq_api_key', key);
    showToast('Settings saved! Restart the server to apply the API key.', 'success');
  }
}

// ─── Reset ─────────────────────────────────────────────────────────────────────
function resetStudio() {
  state.projectId = null;
  state.script = null;
  state.hooks = [];
  state.selectedHookIndex = null;
  state.storyIdea = '';
  state.selectedGenre = null;

  document.getElementById('story-idea').value = '';
  document.getElementById('idea-char-count').textContent = '0';
  document.querySelectorAll('.genre-card').forEach(c => c.classList.remove('selected'));

  showStep(1);
}

// ─── Utilities ─────────────────────────────────────────────────────────────────
function showLoading(text = 'Processing...') {
  document.getElementById('loading-text').textContent = text;
  document.getElementById('loading-overlay').classList.remove('hidden');
}

function hideLoading() {
  document.getElementById('loading-overlay').classList.add('hidden');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

function copyText(text) {
  navigator.clipboard.writeText(text).then(() => showToast('Copied!', 'success'));
}
