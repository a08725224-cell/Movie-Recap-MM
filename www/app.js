'use strict';

const $` = (s, r = document) => r.querySelector(s);
const `$ = (s, r = document) => [...r.querySelectorAll(s)];

const LS = {
  user: 'mr_user',
  projects: 'mr_projects',
  theme: 'mr_theme',
  settings: 'mr_settings'
};

const RATIOS = {
  '9:16': [9, 16],
  '16:9': [16, 9],
  '1:1': [1, 1],
  '4:5': [4, 5],
  '4:3': [4, 3]
};

const RESOLUTIONS = { '480p': 480, '720p': 720, '1080p': 1080 };

const FILTERS = {
  none: 'none',
  vivid: 'saturate(1.5) contrast(1.1)',
  warm: 'sepia(0.3) saturate(1.3) hue-rotate(-10deg)',
  cool: 'saturate(1.2) hue-rotate(20deg) brightness(1.05)',
  mono: 'grayscale(1) contrast(1.15)',
  vintage: 'sepia(0.5) contrast(0.95) saturate(0.8)',
  cinema: 'contrast(1.2) saturate(1.15) brightness(0.95)',
  night: 'brightness(0.8) contrast(1.1) saturate(0.85) hue-rotate(200deg)'
};

const VOICES = {
  thiha: { name: 'သီဟ', pitch: 0.70, rate: 0.95, desc: 'နက်ရှိုင်းသော အသံ' },
  shwephyu: { name: 'ရွှေဖြူ', pitch: 1.40, rate: 0.90, desc: 'နူးညံ့သော အသံ' },
  kyawzaw: { name: 'ကျော်ဇော', pitch: 1.00, rate: 1.15, desc: 'တက်ကြွသော အသံ' },
  nanda: { name: 'နန္ဒာ', pitch: 1.20, rate: 0.90, desc: 'အေးဆေးသော အသံ' },
  minkhant: { name: 'မင်းခန့်', pitch: 0.85, rate: 1.00, desc: 'ဇာတ်ကြောင်းပြောသူ' },
  sandar: { name: 'စန္ဒာ', pitch: 1.30, rate: 1.05, desc: 'တောက်ပသော အသံ' },
  aungkyaw: { name: 'အောင်ကျော်', pitch: 0.95, rate: 1.10, desc: 'သတင်းဖတ်သူ' },
  wati: { name: 'ဝတီ', pitch: 1.50, rate: 1.00, desc: 'လူငယ်အသံ' },
  zawlin: { name: 'ဇော်လင်း', pitch: 0.80, rate: 1.05, desc: 'ရုပ်ရှင်တရားလာ' },
  khin: { name: 'ခင်', pitch: 1.10, rate: 0.95, desc: 'နွေးထွေးသော အသံ' }
};

const state = {
  user: null,
  videoFile: null,
  videoURL: null,
  resultBlob: null,
  resultURL: null,
  generating: false,
  options: {
    ratio: '9:16',
    resolution: '720p',
    fps: 30,
    color: 'none',
    speed: 1,
    duration: 30,
    volume: 100,
    voice: 'thiha',
    voiceOn: true
  }
};

const projectBlobs = new Map();

function fmtTime(sec) {
  if (!sec || !isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0, n = bytes;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return n.toFixed(n < 10 ? 1 : 0) + ' ' + units[i];
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function toast(msg, type = '') {
  const el = $`('#toast');
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.className = 'toast', 2600);
}

function setProgress(pct) {
  `$('#progressBar').style.width = Math.max(0, Math.min(100, pct)) + '%';
}

function loadUser() {
  try { state.user = JSON.parse(localStorage.getItem(LS.user) || 'null'); }
  catch { state.user = null; }
}

function saveUser(u) {
  state.user = u;
  localStorage.setItem(LS.user, JSON.stringify(u));
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(LS.theme, theme);
  $`('#themeToggle').textContent = theme === 'dark' ? '🌙' : '☀️';
  `$('[data-opt="theme"] button').forEach(b => {
    b.classList.toggle('active', b.dataset.val === theme);
  });
}

function switchAuthTab(tab) {
  $`('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  `$('.auth-form').forEach(f => f.classList.remove('active'));
  $`('#' + tab + 'Form').classList.add('active');
}

function showApp() {
  `$('#authScreen').classList.add('hidden');
  $`('#app').classList.remove('hidden');
  updateProfile();
  renderProjects();
}

function switchView(name) {
  `$('.view').forEach(v => v.classList.remove('active'));
  $`('#view-' + name).classList.add('active');
  `$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === name));
  if (name === 'project') renderProjects();
  if (name === 'profile') updateProfile();
}

function updatePreviewBadge() {
  const o = state.options;
  $`('#previewBadge').textContent = o.ratio + ' · ' + o.resolution + ' · ' + o.fps + 'fps';
}

function updatePreviewRatio() {
  const [rw, rh] = RATIOS[state.options.ratio];
  `$('#previewBox').style.aspectRatio = rw + ' / ' + rh;
}

function handleFile(file) {
  if (!file || !file.type.startsWith('video/')) {
    toast('ဗီဒီယိုဖိုင်သာ ရွေးပါ', 'err');
    return;
  }
  if (state.videoURL) URL.revokeObjectURL(state.videoURL);
  state.videoFile = file;
  state.videoURL = URL.createObjectURL(file);
  state.resultBlob = null;

  $`('#srcCard').classList.remove('hidden');
  `$('#srcName').textContent = file.name;
  $`('#srcInfo').textContent = formatBytes(file.size);
  `$('#resultActions').classList.add('hidden');

  const pv = $`('#previewVideo');
  pv.src = state.videoURL;
  pv.load();

  pv.onloadedmetadata = () => {
