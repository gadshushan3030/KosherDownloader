const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');
const { isBlocked } = require('./content-filter');

let mainWindow = null;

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
      title: e.title || 'ללא שם',
      channel: e.channel || e.uploader || '',
      duration: e.duration || 0,
    }));
});

// ---------- הורדה ----------

const activeDownloads = new Map();

ipcMain.handle('download', async (event, { id, title }) => {
  const videoId = String(id || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!videoId) throw new Error('מזהה שיר לא תקין');
  const outDir = getDownloadDir();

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
    activeDownloads.set(videoId, proc);

    let lastError = '';
    proc.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      const match = text.match(/\[download\]\s+([\d.]+)%/);
      if (match && !event.sender.isDestroyed()) {
        event.sender.send('download-progress', { id: videoId, percent: parseFloat(match[1]) });
      }
      if (/\[ExtractAudio\]/.test(text) && !event.sender.isDestroyed()) {
        event.sender.send('download-progress', { id: videoId, percent: 100, converting: true });
      }
    });
    proc.stderr.on('data', (chunk) => {
      lastError += chunk.toString();
    });
    proc.on('close', (code) => {
      activeDownloads.delete(videoId);
      if (code === 0) {
        resolve({ ok: true, dir: outDir });
      } else {
        reject(new Error(lastError.split('\n').filter(Boolean).pop() || `ההורדה נכשלה (קוד ${code})`));
      }
    });
    proc.on('error', (err) => {
      activeDownloads.delete(videoId);
      reject(err);
    });
  });
});

ipcMain.handle('cancel-download', async (_event, id) => {
  const proc = activeDownloads.get(id);
  if (proc) proc.kill();
  return true;
});

// ---------- תיקיית הורדה ----------

ipcMain.handle('get-download-dir', async () => getDownloadDir());

ipcMain.handle('choose-download-dir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'בחירת תיקיית הורדה',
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

// ---------- חלון ----------

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 720,
    minWidth: 760,
    minHeight: 540,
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
