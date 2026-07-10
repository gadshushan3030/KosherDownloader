// חיבור דמה לתצוגה מקדימה בדפדפן רגיל (מחוץ ל-Electron); באפליקציה עצמה window.api מגיע מ-preload.js
if (!window.api) {
  window.api = {
    search: async (q) => [
      { id: 'demo1', title: `${q} - תוצאה לדוגמה`, channel: 'ערוץ לדוגמה', duration: 245 },
      { id: 'demo2', title: `${q} - גרסה חיה`, channel: 'ערוץ אחר', duration: 3721 },
    ],
    download: (item) => new Promise((resolve) => {
      let p = 0;
      const t = setInterval(() => {
        p += 12;
        (window.__progressCb || (() => {}))({ id: item.id, percent: Math.min(p, 100) });
        if (p >= 100) { clearInterval(t); resolve({ ok: true }); }
      }, 300);
    }),
    cancelDownload: async () => true,
    getDownloadDir: async () => '/Users/demo/Music/KosherMusic',
    chooseDownloadDir: async () => '/Users/demo/Music/KosherMusic',
    openDownloadDir: async () => true,
    onDownloadProgress: (cb) => { window.__progressCb = cb; },
  };
}

const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const searchSection = document.getElementById('searchSection');
const statusEl = document.getElementById('status');
const resultsSection = document.getElementById('results');
const resultsList = document.getElementById('resultsList');
const folderPathEl = document.getElementById('folderPath');
const chooseFolderBtn = document.getElementById('chooseFolderBtn');
const openFolderBtn = document.getElementById('openFolderBtn');

// ---- תיקיית הורדה ----

async function refreshFolder() {
  folderPathEl.textContent = await window.api.getDownloadDir();
}

chooseFolderBtn.addEventListener('click', async () => {
  folderPathEl.textContent = await window.api.chooseDownloadDir();
});

openFolderBtn.addEventListener('click', () => window.api.openDownloadDir());
folderPathEl.addEventListener('click', () => window.api.openDownloadDir());

refreshFolder();

// ---- עזרים ----

function formatDuration(seconds) {
  if (!seconds) return '';
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

// ---- חיפוש ----

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return;

  searchBtn.disabled = true;
  setStatus('מחפש...');
  resultsList.innerHTML = '';
  resultsSection.hidden = true;

  try {
    const results = await window.api.search(query);
    if (!results.length) {
      setStatus('לא נמצאו תוצאות. נסו ניסוח אחר.');
    } else {
      setStatus('');
      searchSection.classList.add('compact');
      renderResults(results);
      resultsSection.hidden = false;
    }
  } catch (err) {
    setStatus('החיפוש נכשל. בדקו את חיבור האינטרנט ונסו שוב.', true);
    console.error(err);
  } finally {
    searchBtn.disabled = false;
  }
});

// ---- תוצאות ----

function renderResults(results) {
  resultsList.innerHTML = '';
  for (const item of results) {
    const li = document.createElement('li');
    li.className = 'result-item';
    li.dataset.id = item.id;

    const info = document.createElement('div');
    info.className = 'result-info';

    const title = document.createElement('div');
    title.className = 'result-title';
    title.textContent = item.title;

    const meta = document.createElement('div');
    meta.className = 'result-meta';
    meta.textContent = item.channel;

    info.appendChild(title);
    info.appendChild(meta);

    const duration = document.createElement('span');
    duration.className = 'result-duration';
    duration.textContent = formatDuration(item.duration);

    const btn = document.createElement('button');
    btn.className = 'download-btn';
    btn.textContent = 'הורדה';
    btn.addEventListener('click', () => startDownload(item, btn, li));

    const progress = document.createElement('div');
    progress.className = 'progress-bar';

    li.appendChild(info);
    li.appendChild(duration);
    li.appendChild(btn);
    li.appendChild(progress);
    resultsList.appendChild(li);
  }
}

// ---- הורדה ----

const progressBars = new Map();

window.api.onDownloadProgress(({ id, percent, converting }) => {
  const entry = progressBars.get(id);
  if (!entry) return;
  entry.bar.style.width = `${percent}%`;
  entry.btn.textContent = converting ? 'ממיר...' : `${Math.floor(percent)}%`;
});

async function startDownload(item, btn, li) {
  if (btn.classList.contains('downloading') || btn.classList.contains('done')) return;

  btn.classList.remove('error');
  btn.classList.add('downloading');
  btn.textContent = '0%';
  const bar = li.querySelector('.progress-bar');
  progressBars.set(item.id, { bar, btn });

  try {
    await window.api.download({ id: item.id, title: item.title });
    btn.classList.remove('downloading');
    btn.classList.add('done');
    btn.textContent = '✓ הושלם';
    bar.style.width = '100%';
    bar.classList.add('done');
  } catch (err) {
    btn.classList.remove('downloading');
    btn.classList.add('error');
    btn.textContent = 'נסו שוב';
    bar.style.width = '0%';
    console.error(err);
  } finally {
    progressBars.delete(item.id);
  }
}
