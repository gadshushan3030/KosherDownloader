const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');
const { isBlocked } = require('./content-filter');

let mainWindow = null;

const DOWNLOAD_HISTORY_LIMIT = 20;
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

// ---------- נתיבי בינארים ----------

function binDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'bin');
  const dir = process.platform === 'win32' ? 'win' : `mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}`;
  return path.join(__dirname, 'bin', dir);
}

function ytdlpPath() {
  return path.join(binDir(), process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
}

function ffmpegDir() {
  return binDir();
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

// ---------- חיפוש ----------

function runYtdlp(args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    execFile(ytdlpPath(), args, { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      resolve(stdout);
    });
  });
}

ipcMain.handle('search', async (_event, query) => {
  const q = String(query || '').trim();
  if (!q) return [];
  // מבקשים יותר תוצאות מהנדרש כדי שיישארו מספיק אחרי סינון התוכן
  const stdout = await runYtdlp([
    `ytsearch25:${q}`,
    '--flat-playlist',
    '--dump-single-json',
    '--no-warnings',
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

ipcMain.handle('download', async (_event, { id, title }) => {
  // קודי שגיאה (ERR_*) מתורגמים בצד הממשק לשפה הפעילה
  const videoId = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!videoId) throw new Error('ERR_INVALID_ID');
  if (activeDownloads.has(videoId)) throw new Error('ERR_ALREADY_DOWNLOADING');

  const displayTitle = String(title || '').trim();
  const outDir = getDownloadDir();
  const startedAt = new Date().toISOString();

  return new Promise((resolve, reject) => {
    const args = [
      `https://www.youtube.com/watch?v=${videoId}`,
      '-f', 'bestaudio/best',
      '-x',
      '--audio-format', 'mp3',
      '--audio-quality', '0',
      '--embed-metadata',
      '--ffmpeg-location', ffmpegDir(),
      '--no-playlist',
      '--no-warnings',
      '--newline',
      '--windows-filenames',
      '-o', path.join(outDir, '%(title).120s.%(ext)s'),
    ];

    const proc = spawn(ytdlpPath(), args);
    const active = { proc, canceled: false };
    activeDownloads.set(videoId, active);

    let settled = false;
    let lastPercent = 0;
    let converting = false;
    let lastError = '';
    let finalFilePath = '';

    const pushState = (patch) => {
      emitDownloadState({
        id: videoId,
        title: displayTitle,
        dir: outDir,
        startedAt,
        updatedAt: new Date().toISOString(),
        percent: lastPercent,
        converting,
        ...patch,
      });
    };

    const finish = ({ state, response, error }) => {
      if (settled) return;
      settled = true;
      activeDownloads.delete(videoId);
      rememberDownload(state);
      emitDownloadState(state);
      if (error) {
        reject(error);
      } else {
        resolve(response);
      }
    };

    const handleOutput = (chunk, includeInErrorBuffer = false) => {
      const text = chunk.toString();
      if (includeInErrorBuffer) lastError += text;

      for (const line of text.split(/\r?\n/).filter(Boolean)) {
        const progressMatch = line.match(/\[download\]\s+([\d.]+)%/);
        if (progressMatch) {
          lastPercent = Math.min(100, parseFloat(progressMatch[1]) || 0);
          pushState({ status: 'downloading', percent: lastPercent });
        }

        const extractMatch = line.match(/\[ExtractAudio\]\s+Destination:\s+(.+)/);
        if (extractMatch) {
          finalFilePath = extractMatch[1].trim();
        }

        if (/\[ExtractAudio\]/.test(line)) {
          converting = true;
          lastPercent = 100;
          pushState({ status: 'converting', percent: 100, converting: true });
        }
      }
    };

    pushState({ status: 'starting', percent: 0 });

    proc.stdout.on('data', (chunk) => handleOutput(chunk));
    proc.stderr.on('data', (chunk) => handleOutput(chunk, true));

    proc.on('close', (code, signal) => {
      const timestamp = new Date().toISOString();

      if (active.canceled) {
        const state = {
          id: videoId,
          title: displayTitle,
          dir: outDir,
          status: 'canceled',
          percent: lastPercent,
          startedAt,
          canceledAt: timestamp,
          updatedAt: timestamp,
        };
        finish({ state, error: new Error('ERR_CANCELED') });
        return;
      }

      if (code === 0) {
        const state = {
          id: videoId,
          title: displayTitle,
          dir: outDir,
          filePath: finalFilePath || '',
          status: 'completed',
          percent: 100,
          startedAt,
          completedAt: timestamp,
          updatedAt: timestamp,
        };
        finish({
          state,
          response: { ok: true, dir: outDir, filePath: finalFilePath || '' },
        });
        return;
      }

      const message = lastError
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .pop() || (signal ? `ERR_STOPPED:${signal}` : `ERR_FAILED:${code}`);

      const state = {
        id: videoId,
        title: displayTitle,
        dir: outDir,
        status: 'error',
        percent: lastPercent,
        error: message,
        startedAt,
        failedAt: timestamp,
        updatedAt: timestamp,
      };
      finish({ state, error: new Error(message) });
    });

    proc.on('error', (err) => {
      const timestamp = new Date().toISOString();
      const state = {
        id: videoId,
        title: displayTitle,
        dir: outDir,
        status: 'error',
        percent: lastPercent,
        error: err.message,
        startedAt,
        failedAt: timestamp,
        updatedAt: timestamp,
      };
      finish({ state, error: err });
    });
  });
});

ipcMain.handle('cancel-download', async (_event, id) => {
  const active = activeDownloads.get(id);
  if (active) {
    active.canceled = true;
    active.proc.kill();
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
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
