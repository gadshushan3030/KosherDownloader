const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { isBlocked } = require('./content-filter');
const ytdlp = require('./ytdlp');

let mainWindow = null;

const DOWNLOAD_HISTORY_LIMIT = 20;
// שומרים רק את סוף הפלט של השגיאות - שם נמצאת השורה שמסבירה את הכישלון
const MAX_ERROR_BYTES = 64 * 1024;
const activeDownloads = new Map();

// טקסטים של התהליך הראשי (דיאלוגים מקוריים של המערכת) לפי שפת הממשק
const SUPPORTED_LANGUAGES = new Set(['he', 'en', 'fr']);
const DIALOG_TITLES = {
  he: 'בחירת תיקיית הורדה',
  en: 'Choose download folder',
  fr: 'Choisir le dossier de téléchargement',
};

function getLanguage() {
  const lang = loadSettings().language;
  return SUPPORTED_LANGUAGES.has(lang) ? lang : 'he';
}

// ---------- הגדרות (תיקיית הורדה) ----------

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
  } catch {
    return {};
  }
}

function saveSettings(settings) {
  fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
}

function getDownloadDir() {
  const settings = loadSettings();
  if (settings.downloadDir && fs.existsSync(settings.downloadDir)) {
    return settings.downloadDir;
  }
  const fallback = path.join(app.getPath('music'), 'KosherMusic');
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

// ---------- היסטוריית הורדות ----------

function downloadHistoryPath() {
  return path.join(app.getPath('userData'), 'downloads.json');
}

function loadDownloadHistory() {
  try {
    const data = JSON.parse(fs.readFileSync(downloadHistoryPath(), 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveDownloadHistory(history) {
  fs.writeFileSync(downloadHistoryPath(), JSON.stringify(history, null, 2));
}

function rememberDownload(entry) {
  const history = loadDownloadHistory().filter((item) => item && item.id !== entry.id);
  history.unshift(entry);
  saveDownloadHistory(history.slice(0, DOWNLOAD_HISTORY_LIMIT));
}

function emitDownloadState(state) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('download-state', state);
}

// ---------- שגיאות ----------

// שגיאות שסביר שיסתדרו בניסיון נוסף עם הגדרות אחרות (חסימה של יוטיוב)
const RETRYABLE_ERROR = /http error 403|\bforbidden\b|nsig|signature|throttl|unable to download (video data|webpage|api page|player)|fragment|failed to extract|player response|js challenge|javascript runtime|requested format is not available|not a bot/i;
// שגיאות סופיות - הסרטון עצמו לא זמין, ניסיון נוסף רק יבזבז זמן
const FINAL_ERROR = /video unavailable|this video is not available|private video|members[- ]only|removed by the uploader|has been terminated|available in your country|sign in to confirm your age|age[- ]restricted/i;

function lastMeaningfulLine(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .pop() || '';
}

function shouldRetry(text) {
  const value = String(text || '');
  return !FINAL_ERROR.test(value) && RETRYABLE_ERROR.test(value);
}

// קודי שגיאה (ERR_*) מתורגמים בצד הממשק לשפה הפעילה
function classifyError(text) {
  const value = String(text || '');
  if (FINAL_ERROR.test(value)) return 'ERR_UNAVAILABLE';
  if (/sign in to confirm/i.test(value)) return 'ERR_BOT_CHECK';
  if (/http error 403|\bforbidden\b/i.test(value)) return 'ERR_FORBIDDEN';
  if (/javascript runtime|js runtime/i.test(value)) return 'ERR_NO_JS_RUNTIME';
  if (/ffmpeg|postprocessing/i.test(value)) return 'ERR_FFMPEG';
  return '';
}

async function describeError(text) {
  const code = classifyError(text);
  // 403 בלי סביבת JS זמינה הוא כמעט תמיד תוצאה של החוסר הזה, ולא של יוטיוב
  if ((code === 'ERR_FORBIDDEN' || code === 'ERR_BOT_CHECK') && !(await ytdlp.resolveJsRuntime())) {
    return 'ERR_NO_JS_RUNTIME';
  }
  return code || lastMeaningfulLine(text) || 'ERR_DOWNLOAD_FAILED';
}

// ---------- חיפוש ----------

ipcMain.handle('search', async (_event, query) => {
  const q = String(query || '').trim();
  if (!q) return [];
  // מבקשים יותר תוצאות מהנדרש כדי שיישארו מספיק אחרי סינון התוכן
  const stdout = await ytdlp.run([
    `ytsearch25:${q}`,
    '--flat-playlist',
    '--dump-single-json',
    '--skip-download',
  ]);
  const data = JSON.parse(stdout);
  // טקסט בלבד - שום תמונה ממוזערת לא עוברת לממשק
  return (data.entries || [])
    .filter((e) => e && e.id)
    .filter((e) => !isBlocked(e.title, e.channel, e.uploader, e.description))
    .slice(0, 15)
    .map((e) => ({
      id: e.id,
      title: e.title || '',
      channel: e.channel || e.uploader || '',
      duration: e.duration || 0,
    }));
});

// ---------- הורדה ----------

/**
 * סדר הניסיונות. הראשון משאיר ל-yt-dlp לבחור לקוח בעצמו, ואם יוטיוב חוסם
 * עוברים ללקוחות אחרים. שמות לקוח שיוסרו בעתיד רק יזכו לאזהרה ויידלגו,
 * אז הרשימה לא תשבור גרסאות חדשות של yt-dlp.
 */
const DOWNLOAD_ATTEMPTS = [
  [],
  ['--extractor-args', 'youtube:player_client=default,tv,mweb'],
  ['--extractor-args', 'youtube:player_client=tv_simply,ios,android_vr,web_safari'],
];

function downloadArgs(videoId, outDir, extraArgs) {
  return [
    `https://www.youtube.com/watch?v=${videoId}`,
    '-f', 'bestaudio/best',
    '-x',
    '--audio-format', 'mp3',
    '--audio-quality', '0',
    '--embed-metadata',
    '--ffmpeg-location', ytdlp.ffmpegDir(),
    '--no-playlist',
    '--newline',
    '--windows-filenames',
    '-o', path.join(outDir, '%(title).120s.%(ext)s'),
    ...extraArgs,
  ];
}

function runDownloadAttempt({ videoId, outDir, extraArgs, active, onProgress }) {
  return ytdlp.start(downloadArgs(videoId, outDir, extraArgs)).then((proc) => new Promise((resolve) => {
    active.proc = proc;

    let errorText = '';
    let filePath = '';

    const handleOutput = (chunk, includeInErrorBuffer) => {
      const text = chunk.toString();
      if (includeInErrorBuffer) {
        errorText = `${errorText}${text}`.slice(-MAX_ERROR_BYTES);
      }

      for (const line of text.split(/\r?\n/).filter(Boolean)) {
        const progressMatch = line.match(/\[download\]\s+([\d.]+)%/);
        if (progressMatch) {
          onProgress({
            status: 'downloading',
            percent: Math.min(100, parseFloat(progressMatch[1]) || 0),
          });
        }

        const extractMatch = line.match(/\[ExtractAudio\]\s+Destination:\s+(.+)/);
        if (extractMatch) {
          filePath = extractMatch[1].trim();
        }

        if (/\[ExtractAudio\]/.test(line)) {
          onProgress({ status: 'converting', percent: 100, converting: true });
        }
      }
    };

    let settled = false;
    const settle = (result) => {
      if (settled) return;
      settled = true;
      active.proc = null;
      resolve(result);
    };

    proc.stdout.on('data', (chunk) => handleOutput(chunk, false));
    proc.stderr.on('data', (chunk) => handleOutput(chunk, true));

    proc.on('error', (err) => settle({ ok: false, error: err.message }));

    // ביטול נענה מיד ביציאת התהליך. 'close' מחכה לסגירת הצינורות, ותהליך בן
    // ששרד (למשל ffmpeg) יכול להחזיק אותם פתוחים ולהשאיר את הממשק תקוע.
    proc.on('exit', () => {
      if (active.canceled) settle({ ok: false, canceled: true });
    });

    proc.on('close', (code, signal) => {
      if (active.canceled) return settle({ ok: false, canceled: true });
      if (code === 0) return settle({ ok: true, filePath });
      settle({
        ok: false,
        error: errorText || (signal ? `ERR_STOPPED:${signal}` : `ERR_FAILED:${code}`),
      });
    });
  })).catch((err) => ({ ok: false, error: err.message }));
}

ipcMain.handle('download', async (_event, { id, title }) => {
  const videoId = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!videoId) throw new Error('ERR_INVALID_ID');
  if (activeDownloads.has(videoId)) throw new Error('ERR_ALREADY_DOWNLOADING');

  const displayTitle = String(title || '').trim();
  const outDir = getDownloadDir();
  const startedAt = new Date().toISOString();
  const active = { proc: null, canceled: false };
  activeDownloads.set(videoId, active);

  let percent = 0;
  let converting = false;

  const emit = (patch) => {
    if (typeof patch.percent === 'number') percent = patch.percent;
    if (typeof patch.converting === 'boolean') converting = patch.converting;
    emitDownloadState({
      id: videoId,
      title: displayTitle,
      dir: outDir,
      startedAt,
      updatedAt: new Date().toISOString(),
      percent,
      converting,
      ...patch,
    });
  };

  const finalize = (state) => {
    rememberDownload(state);
    emitDownloadState(state);
    return state;
  };

  try {
    emit({ status: 'starting', percent: 0 });

    let lastError = '';
    for (let attempt = 0; attempt < DOWNLOAD_ATTEMPTS.length; attempt += 1) {
      if (active.canceled) break;

      if (attempt === 0) {
        await ytdlp.ensureUpdated();
      } else {
        // חסימה של יוטיוב נפתרת כמעט תמיד בגרסה חדשה של המנוע ובמטמון נקי
        await ytdlp.ensureUpdated({ force: true });
        ytdlp.clearCache();
        emit({ status: 'starting', percent: 0, converting: false });
      }
      if (active.canceled) break;

      const result = await runDownloadAttempt({
        videoId,
        outDir,
        extraArgs: DOWNLOAD_ATTEMPTS[attempt],
        active,
        onProgress: emit,
      });

      if (result.ok) {
        const timestamp = new Date().toISOString();
        finalize({
          id: videoId,
          title: displayTitle,
          dir: outDir,
          filePath: result.filePath || '',
          status: 'completed',
          percent: 100,
          startedAt,
          completedAt: timestamp,
          updatedAt: timestamp,
        });
        return { ok: true, dir: outDir, filePath: result.filePath || '' };
      }

      if (result.canceled || active.canceled) break;
      lastError = result.error || lastError;
      if (!shouldRetry(lastError)) break;
    }

    const timestamp = new Date().toISOString();

    if (active.canceled) {
      finalize({
        id: videoId,
        title: displayTitle,
        dir: outDir,
        status: 'canceled',
        percent,
        startedAt,
        canceledAt: timestamp,
        updatedAt: timestamp,
      });
      throw new Error('ERR_CANCELED');
    }

    const message = await describeError(lastError);
    finalize({
      id: videoId,
      title: displayTitle,
      dir: outDir,
      status: 'error',
      percent,
      error: message,
      startedAt,
      failedAt: timestamp,
      updatedAt: timestamp,
    });
    throw new Error(message);
  } finally {
    activeDownloads.delete(videoId);
  }
});

ipcMain.handle('cancel-download', async (_event, id) => {
  const active = activeDownloads.get(id);
  if (active) {
    active.canceled = true;
    try {
      active.proc?.kill();
    } catch {
      // התהליך כבר הסתיים בין ניסיונות
    }
  }
  return true;
});

ipcMain.handle('get-download-history', async () => loadDownloadHistory());

ipcMain.handle('clear-download-history', async () => {
  saveDownloadHistory([]);
  return true;
});

// ---------- תיקיית הורדה ----------

ipcMain.handle('get-download-dir', async () => getDownloadDir());

ipcMain.handle('set-language', async (_event, lang) => {
  if (!SUPPORTED_LANGUAGES.has(lang)) return false;
  const settings = loadSettings();
  settings.language = lang;
  saveSettings(settings);
  return true;
});

ipcMain.handle('choose-download-dir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: DIALOG_TITLES[getLanguage()],
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: getDownloadDir(),
  });
  if (result.canceled || !result.filePaths[0]) return getDownloadDir();
  const settings = loadSettings();
  settings.downloadDir = result.filePaths[0];
  saveSettings(settings);
  return result.filePaths[0];
});

ipcMain.handle('open-download-dir', async () => {
  await shell.openPath(getDownloadDir());
  return true;
});

ipcMain.handle('open-path', async (_event, targetPath) => {
  const resolvedPath = String(targetPath || '').trim();
  if (!resolvedPath) return false;
  await shell.openPath(resolvedPath);
  return true;
});

ipcMain.handle('open-downloaded-file', async (_event, filePath) => {
  const targetPath = String(filePath || '').trim();
  if (!targetPath) return false;
  if (fs.existsSync(targetPath)) {
    shell.showItemInFolder(targetPath);
    return true;
  }
  await shell.openPath(path.dirname(targetPath));
  return true;
});

// ---------- חלון ----------

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1160,
    height: 760,
    minWidth: 760,
    minHeight: 560,
    backgroundColor: '#0a0a0a',
    title: 'KosherMusic',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // חסימת כל ניווט או חלון חיצוני - האפליקציה סגורה לגמרי
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (e) => e.preventDefault());
}

app.whenReady().then(() => {
  ytdlp.setPreferredJsRuntime(loadSettings().jsRuntime);
  ytdlp.setStatusListener((state) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('engine-state', state);
  });

  createWindow();
  // מכינים ומעדכנים את מנוע ההורדה ברקע כבר עכשיו
  ytdlp.warmUp();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
