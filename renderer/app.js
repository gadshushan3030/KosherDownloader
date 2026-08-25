const { t, getLang, setLang, locale, languages } = window.i18n;

// חיבור דמה לתצוגה מקדימה בדפדפן רגיל (מחוץ ל-Electron); באפליקציה עצמה window.api מגיע מ-preload.js
if (!window.api) {
  const demoFolder = '/Users/demo/Music/KosherMusic';
  const demoHistory = [];
  const demoListeners = new Set();
  const demoDownloads = new Map();

  const rememberDemoState = (state) => {
    const index = demoHistory.findIndex((item) => item.id === state.id);
    if (index >= 0) demoHistory.splice(index, 1);
    demoHistory.unshift({ ...state });
    demoHistory.splice(20);
  };

  const emitDemoState = (state) => {
    rememberDemoState(state);
    for (const listener of demoListeners) listener(state);
  };

  window.api = {
    search: async (q) => [
      { id: 'demo1', title: `${q} - ${t('demoResult1')}`, channel: t('demoChannel1'), duration: 245 },
      { id: 'demo2', title: `${q} - ${t('demoResult2')}`, channel: t('demoChannel2'), duration: 3721 },
      { id: 'demo3', title: `${q} - ${t('demoResult3')}`, channel: t('demoChannel3'), duration: 198 },
    ],
    download: (item) => new Promise((resolve, reject) => {
      if (demoDownloads.has(item.id)) {
        reject(new Error('ERR_ALREADY_DOWNLOADING'));
        return;
      }

      const startedAt = new Date().toISOString();
      let progress = 0;

      emitDemoState({
        id: item.id,
        title: item.title,
        dir: demoFolder,
        status: 'starting',
        percent: 0,
        startedAt,
        updatedAt: startedAt,
      });

      const timer = setInterval(() => {
        const active = demoDownloads.get(item.id);
        if (!active) {
          clearInterval(timer);
          reject(new Error('ERR_CANCELED'));
          return;
        }

        progress += 14;
        const updatedAt = new Date().toISOString();

        if (progress >= 100) {
          emitDemoState({
            id: item.id,
            title: item.title,
            dir: demoFolder,
            status: 'converting',
            percent: 100,
            startedAt,
            updatedAt,
          });

          clearInterval(timer);
          demoDownloads.delete(item.id);

          const completedAt = new Date().toISOString();
          const finalState = {
            id: item.id,
            title: item.title,
            dir: demoFolder,
            filePath: `${demoFolder}/${item.title}.mp3`,
            status: 'completed',
            percent: 100,
            startedAt,
            completedAt,
            updatedAt: completedAt,
          };
          emitDemoState(finalState);
          resolve({ ok: true, dir: demoFolder, filePath: finalState.filePath });
          return;
        }

        emitDemoState({
          id: item.id,
          title: item.title,
          dir: demoFolder,
          status: 'downloading',
          percent: progress,
          startedAt,
          updatedAt,
        });
      }, 300);

      demoDownloads.set(item.id, { timer, item, startedAt });
    }),
    cancelDownload: async (id) => {
      const active = demoDownloads.get(id);
      if (!active) return true;
      clearInterval(active.timer);
      demoDownloads.delete(id);
      const canceledAt = new Date().toISOString();
      emitDemoState({
        id,
        title: active.item.title,
        dir: demoFolder,
        status: 'canceled',
        percent: 0,
        startedAt: active.startedAt,
        canceledAt,
        updatedAt: canceledAt,
      });
      return true;
    },
    getDownloadHistory: async () => demoHistory.map((item) => ({ ...item })),
    clearDownloadHistory: async () => {
      demoHistory.splice(0, demoHistory.length);
      return true;
    },
    getDownloadDir: async () => demoFolder,
    chooseDownloadDir: async () => demoFolder,
    openDownloadDir: async () => true,
    openPath: async () => true,
    openDownloadedFile: async () => true,
    setLanguage: async () => true,
    onDownloadState: (callback) => {
      demoListeners.add(callback);
    },
    onEngineState: () => {},
  };
}

const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const searchSection = document.getElementById('searchSection');
const statusEl = document.getElementById('status');
const resultsSection = document.getElementById('results');
const resultsList = document.getElementById('resultsList');
const downloadsSummaryEl = document.getElementById('downloadsSummary');
const downloadsListEl = document.getElementById('downloadsList');
const clearDownloadsBtn = document.getElementById('clearDownloadsBtn');
const folderPathEl = document.getElementById('folderPath');
const chooseFolderBtn = document.getElementById('chooseFolderBtn');
const openFolderBtn = document.getElementById('openFolderBtn');
const langSelect = document.getElementById('langSelect');

const downloads = new Map();
let currentResults = [];
let lastStatus = null;
// האם שורת הסטטוס שייכת כרגע להודעה על מנוע ההורדה
let engineStatusActive = false;

// ---- שפה ----

for (const { code, label } of languages) {
  const option = document.createElement('option');
  option.value = code;
  option.textContent = label;
  langSelect.appendChild(option);
}
langSelect.value = getLang();

langSelect.addEventListener('change', () => setLang(langSelect.value));

function applyStaticTranslations() {
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.title = t(el.dataset.i18nTitle);
  }
}

document.addEventListener('app-language-changed', () => {
  applyStaticTranslations();
  renderResults(currentResults);
  if (currentResults.length) resultsSection.hidden = false;
  renderDownloads();
  if (lastStatus) {
    const wasEngineStatus = engineStatusActive;
    setStatus(lastStatus.key, lastStatus.params, lastStatus.isError);
    engineStatusActive = wasEngineStatus;
  }
  window.api.setLanguage(getLang());
});

// ---- תיקיית הורדה ----

async function refreshFolder() {
  folderPathEl.textContent = await window.api.getDownloadDir();
}

chooseFolderBtn.addEventListener('click', async () => {
  folderPathEl.textContent = await window.api.chooseDownloadDir();
});

openFolderBtn.addEventListener('click', () => window.api.openDownloadDir());
folderPathEl.addEventListener('click', () => window.api.openDownloadDir());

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

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale(), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function setStatus(key, params = null, isError = false) {
  engineStatusActive = false;
  lastStatus = key ? { key, params, isError } : null;
  statusEl.textContent = key ? t(key, params || undefined) : '';
  statusEl.classList.toggle('error', isError);
}

// עדכון המנוע רץ ברקע, אז הוא תופס את שורת הסטטוס רק אם היא פנויה
function setEngineStatus(key, isError = false) {
  setStatus(key, null, isError);
  engineStatusActive = true;
}

// הודעות שגיאה מהתהליך הראשי מגיעות כקודים כדי שיוצגו בשפת הממשק
function translateError(raw) {
  const text = String(raw || '');
  const match = text.match(/ERR_[A-Z_]+(?::[\w-]+)?/);
  if (!match) return text;
  const [code, detail] = match[0].split(':');
  switch (code) {
    case 'ERR_CANCELED': return t('errCanceled');
    case 'ERR_ALREADY_DOWNLOADING': return t('errAlreadyDownloading');
    case 'ERR_INVALID_ID': return t('errInvalidId');
    case 'ERR_STOPPED': return t('errStopped', { signal: detail || '' });
    case 'ERR_FAILED': return t('errFailedCode', { code: detail || '' });
    case 'ERR_DOWNLOAD_FAILED': return t('errDownloadFailed');
    case 'ERR_FORBIDDEN': return t('errForbidden');
    case 'ERR_BOT_CHECK': return t('errBotCheck');
    case 'ERR_UNAVAILABLE': return t('errUnavailable');
    case 'ERR_NO_JS_RUNTIME': return t('errNoJsRuntime');
    case 'ERR_FFMPEG': return t('errFfmpeg');
    case 'ERR_ENGINE_MISSING': return t('errEngineMissing');
    case 'ERR_TIMEOUT': return t('errTimeout');
    default: return text;
  }
}

function isCanceledError(err) {
  return String(err?.message || '').includes('ERR_CANCELED');
}

function isActiveStatus(status) {
  return status === 'starting' || status === 'downloading' || status === 'converting';
}

function getDownloadMeta(entry) {
  switch (entry.status) {
    case 'starting':
      return { label: t('preparing'), chip: 'active', detail: t('preparingDetail') };
    case 'downloading':
      return { label: t('downloadingNow'), chip: 'active', detail: t('percentDone', { percent: Math.floor(entry.percent || 0) }) };
    case 'converting':
      return { label: t('convertingLabel'), chip: 'active', detail: t('convertingDetail') };
    case 'completed':
      return {
        label: t('savedLabel'),
        chip: 'success',
        detail: entry.completedAt ? t('savedAt', { time: formatTimestamp(entry.completedAt) }) : t('fileReady'),
      };
    case 'canceled':
      return {
        label: t('canceledLabel'),
        chip: 'muted',
        detail: entry.canceledAt ? t('canceledAt', { time: formatTimestamp(entry.canceledAt) }) : t('downloadStopped'),
      };
    case 'error':
      return {
        label: t('failedLabel'),
        chip: 'danger',
        detail: entry.error ? translateError(entry.error) : t('failedDetail'),
      };
    default:
      return { label: t('readyLabel'), chip: 'muted', detail: '' };
  }
}

function sortDownloads(a, b) {
  const order = {
    starting: 0,
    downloading: 0,
    converting: 0,
    error: 1,
    canceled: 2,
    completed: 3,
  };
  const statusDelta = (order[a.status] ?? 9) - (order[b.status] ?? 9);
  if (statusDelta !== 0) return statusDelta;
  return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
}

function findDownloadEntry(id) {
  return downloads.get(id) || null;
}

function upsertDownload(update) {
  const current = downloads.get(update.id) || {};
  downloads.set(update.id, { ...current, ...update });
  renderDownloads();
  syncResultItem(update.id);
}

function syncAllResultItems() {
  for (const item of currentResults) syncResultItem(item.id);
}

// ---- חיפוש ----

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return;

  searchBtn.disabled = true;
  setStatus('searching');
  resultsList.innerHTML = '';
  resultsSection.hidden = true;

  try {
    const results = await window.api.search(query);
    currentResults = results;

    if (!results.length) {
      setStatus('noResults');
    } else {
      setStatus('resultsReady', { count: results.length });
      searchSection.classList.add('compact');
      renderResults(results);
      resultsSection.hidden = false;
    }
  } catch (err) {
    setStatus('searchFailed', null, true);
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

    const titleRow = document.createElement('div');
    titleRow.className = 'result-title-row';

    const title = document.createElement('div');
    title.className = 'result-title';
    title.textContent = item.title || t('untitled');

    const badge = document.createElement('span');
    badge.className = 'result-badge';
    badge.hidden = true;

    titleRow.appendChild(title);
    titleRow.appendChild(badge);

    const meta = document.createElement('div');
    meta.className = 'result-meta';
    meta.textContent = item.channel;

    info.appendChild(titleRow);
    info.appendChild(meta);

    const duration = document.createElement('span');
    duration.className = 'result-duration';
    duration.textContent = formatDuration(item.duration);

    const btn = document.createElement('button');
    btn.className = 'download-btn';
    btn.textContent = t('download');
    btn.addEventListener('click', () => startDownload(item));

    const progress = document.createElement('div');
    progress.className = 'progress-bar';

    li.appendChild(info);
    li.appendChild(duration);
    li.appendChild(btn);
    li.appendChild(progress);
    resultsList.appendChild(li);

    syncResultItem(item.id);
  }
}

function syncResultItem(id) {
  const li = resultsList.querySelector(`[data-id="${id}"]`);
  if (!li) return;

  const entry = findDownloadEntry(id);
  const btn = li.querySelector('.download-btn');
  const badge = li.querySelector('.result-badge');
  const bar = li.querySelector('.progress-bar');

  btn.disabled = false;
  btn.className = 'download-btn';
  btn.textContent = t('download');
  bar.style.width = '0%';
  bar.classList.remove('done');
  badge.hidden = true;
  badge.className = 'result-badge';

  if (!entry) return;

  const meta = getDownloadMeta(entry);

  if (entry.status === 'completed') {
    btn.textContent = t('downloadAgain');
    btn.classList.add('secondary');
    badge.hidden = false;
    badge.textContent = t('alreadySaved');
    badge.classList.add('success');
    bar.style.width = '100%';
    bar.classList.add('done');
    return;
  }

  if (entry.status === 'error') {
    btn.textContent = t('tryAgain');
    btn.classList.add('error');
    badge.hidden = false;
    badge.textContent = t('failedLabel');
    badge.classList.add('danger');
    return;
  }

  if (entry.status === 'canceled') {
    btn.textContent = t('redownload');
    badge.hidden = false;
    badge.textContent = t('canceledLabel');
    badge.classList.add('muted');
    return;
  }

  if (isActiveStatus(entry.status)) {
    btn.textContent = entry.status === 'converting' ? t('convertingBtn') : `${Math.floor(entry.percent || 0)}%`;
    btn.classList.add('downloading');
    btn.disabled = true;
    badge.hidden = false;
    badge.textContent = meta.label;
    badge.classList.add('active');
    bar.style.width = `${Math.max(6, Math.floor(entry.percent || 0))}%`;
  }
}

// ---- הורדות ----

async function startDownload(item) {
  const existing = findDownloadEntry(item.id);
  if (existing && isActiveStatus(existing.status)) return;

  upsertDownload({
    id: item.id,
    title: item.title,
    dir: folderPathEl.textContent,
    status: 'starting',
    percent: 0,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    await window.api.download({ id: item.id, title: item.title });
  } catch (err) {
    if (isCanceledError(err)) return;

    const current = findDownloadEntry(item.id);
    if (!current || isActiveStatus(current.status)) {
      upsertDownload({
        id: item.id,
        title: item.title,
        status: 'error',
        error: err?.message || t('errDownloadFailed'),
        updatedAt: new Date().toISOString(),
      });
    }
    console.error(err);
  }
}

async function retryDownload(id) {
  const entry = findDownloadEntry(id);
  if (!entry) return;
  await startDownload({ id, title: entry.title });
}

async function cancelDownload(id) {
  await window.api.cancelDownload(id);
}

function renderDownloads() {
  const entries = Array.from(downloads.values()).sort(sortDownloads);

  clearDownloadsBtn.hidden = entries.length === 0;

  const activeCount = entries.filter((entry) => isActiveStatus(entry.status)).length;
  const completedCount = entries.filter((entry) => entry.status === 'completed').length;
  const problemCount = entries.filter((entry) => entry.status === 'error' || entry.status === 'canceled').length;

  if (!entries.length) {
    downloadsSummaryEl.textContent = t('downloadsEmptySummary');
    const emptyItem = document.createElement('li');
    emptyItem.className = 'downloads-empty';
    emptyItem.textContent = t('downloadsEmptyHint');
    downloadsListEl.innerHTML = '';
    downloadsListEl.appendChild(emptyItem);
    return;
  }

  if (activeCount) {
    downloadsSummaryEl.textContent = t('summaryActive', { active: activeCount, completed: completedCount });
  } else if (problemCount) {
    downloadsSummaryEl.textContent = t('summaryProblems', { problems: problemCount });
  } else {
    downloadsSummaryEl.textContent = t('summaryCompleted', { completed: completedCount });
  }

  downloadsListEl.innerHTML = '';

  for (const entry of entries) {
    const meta = getDownloadMeta(entry);

    const li = document.createElement('li');
    li.className = `download-item ${entry.status || 'idle'}`;

    const head = document.createElement('div');
    head.className = 'download-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'download-title-wrap';

    const title = document.createElement('div');
    title.className = 'download-title';
    title.textContent = entry.title || t('untitled');

    const detail = document.createElement('div');
    detail.className = 'download-detail';
    detail.textContent = meta.detail;

    titleWrap.appendChild(title);
    titleWrap.appendChild(detail);

    const chip = document.createElement('span');
    chip.className = `download-chip ${meta.chip}`;
    chip.textContent = meta.label;

    head.appendChild(titleWrap);
    head.appendChild(chip);
    li.appendChild(head);

    if (isActiveStatus(entry.status)) {
      const progressTrack = document.createElement('div');
      progressTrack.className = 'download-progress-track';

      const progressFill = document.createElement('div');
      progressFill.className = 'download-progress-fill';
      progressFill.style.width = `${Math.max(8, Math.floor(entry.percent || 0))}%`;

      progressTrack.appendChild(progressFill);
      li.appendChild(progressTrack);
    }

    if (entry.status === 'error' && entry.error) {
      const errorText = document.createElement('div');
      errorText.className = 'download-error';
      errorText.textContent = translateError(entry.error);
      li.appendChild(errorText);
    }

    const actions = document.createElement('div');
    actions.className = 'download-actions';

    if (isActiveStatus(entry.status)) {
      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'mini-btn danger';
      cancelBtn.textContent = t('cancel');
      cancelBtn.addEventListener('click', () => cancelDownload(entry.id));
      actions.appendChild(cancelBtn);
    } else {
      const retryBtn = document.createElement('button');
      retryBtn.className = 'mini-btn';
      retryBtn.textContent = entry.status === 'completed' ? t('downloadAgain') : t('retry');
      retryBtn.addEventListener('click', () => retryDownload(entry.id));
      actions.appendChild(retryBtn);
    }

    if (entry.filePath) {
      const openFileBtn = document.createElement('button');
      openFileBtn.className = 'mini-btn';
      openFileBtn.textContent = t('showFile');
      openFileBtn.addEventListener('click', () => window.api.openDownloadedFile(entry.filePath));
      actions.appendChild(openFileBtn);
    } else if (entry.dir) {
      const openDirBtn = document.createElement('button');
      openDirBtn.className = 'mini-btn';
      openDirBtn.textContent = t('openDir');
      openDirBtn.addEventListener('click', () => window.api.openPath(entry.dir));
      actions.appendChild(openDirBtn);
    }

    li.appendChild(actions);
    downloadsListEl.appendChild(li);
  }
}

clearDownloadsBtn.addEventListener('click', async () => {
  await window.api.clearDownloadHistory();

  for (const [id, entry] of downloads.entries()) {
    if (!isActiveStatus(entry.status)) downloads.delete(id);
  }

  renderDownloads();
  syncAllResultItems();
});

window.api.onDownloadState((entry) => {
  upsertDownload(entry);
});

window.api.onEngineState((state) => {
  const status = state && state.status;
  const canShow = !lastStatus || engineStatusActive;
  if (status === 'updating') {
    if (canShow) setEngineStatus('engineUpdating');
  } else if (status === 'update-failed') {
    if (canShow) setEngineStatus('engineUpdateFailed', true);
  } else if (engineStatusActive) {
    setStatus(null);
  }
});

async function loadDownloadHistory() {
  const history = await window.api.getDownloadHistory();
  for (const entry of history) {
    downloads.set(entry.id, entry);
  }
  renderDownloads();
  syncAllResultItems();
}

applyStaticTranslations();
window.api.setLanguage(getLang());
refreshFolder();
loadDownloadHistory();
