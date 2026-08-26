'use strict';

/**
 * עוזרים לבדיקות: מזריקים מודול electron מזויף ומתקינים yt-dlp מדומה,
 * כדי לבדוק את מסלול ההורדה בלי אלקטרון ובלי לגעת ביוטיוב.
 */

const Module = require('module');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const tempDirs = [];

function makeTempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function cleanup() {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * מתקין yt-dlp מדומה שמתנהג לפי קובץ מצב, כדי שאפשר יהיה להחליף תרחיש
 * באמצע הבדיקה (המנוע האמיתי נזרע פעם אחת לכל הרצת אפליקציה).
 */
function installFakeYtdlp({ binDir, stateDir, musicDir }) {
  const counter = path.join(stateDir, 'runs.txt');
  const modeFile = path.join(stateDir, 'mode.txt');
  const argsDir = path.join(stateDir, 'args');
  fs.mkdirSync(binDir, { recursive: true });
  fs.mkdirSync(argsDir, { recursive: true });

  const binary = path.join(binDir, 'yt-dlp');
  fs.writeFileSync(binary, `#!/bin/sh
if [ "$1" = "--version" ]; then echo "2026.08.19"; exit 0; fi
if [ "$1" = "-U" ]; then echo "yt-dlp is up to date"; exit 0; fi
n=$(cat "${counter}" 2>/dev/null || echo 0)
n=$((n+1)); echo "$n" > "${counter}"
echo "$@" > "${argsDir}/$n.txt"
mode=$(cat "${modeFile}" 2>/dev/null || echo flaky)
if [ "$mode" = "ok" ]; then echo "$@"; exit 0; fi
if [ "$mode" = "unavailable" ]; then
  echo "ERROR: [youtube] abc: Video unavailable" >&2
  exit 1
fi
if [ "$mode" = "slow" ]; then
  echo "[download]  5.0% of 3.00MiB"
  exec sleep 30
fi
if [ "$mode" = "orphan" ]; then
  # תהליך בן ששורד את ההריגה ומחזיק את הצינור פתוח, כמו ffmpeg תקוע
  echo "[download]  5.0% of 3.00MiB"
  sleep 30 &
  exec sleep 30
fi
if [ "$mode" = "forbidden" ] || [ "$n" -lt 3 ]; then
  echo "[download]  12.3% of 3.00MiB"
  echo "ERROR: unable to download video data: HTTP Error 403: Forbidden" >&2
  exit 1
fi
echo "[download] 100.0% of 3.00MiB"
echo "[ExtractAudio] Destination: ${musicDir}/song.mp3"
exit 0
`);
  fs.chmodSync(binary, 0o755);

  return {
    binary,
    setMode(mode) {
      fs.writeFileSync(modeFile, mode);
      fs.rmSync(counter, { force: true });
    },
    runCount() {
      try {
        return Number(fs.readFileSync(counter, 'utf8').trim());
      } catch {
        return 0;
      }
    },
    argsOfRun(n) {
      return fs.readFileSync(path.join(argsDir, `${n}.txt`), 'utf8').trim();
    },
  };
}

/**
 * מחליף את מודול electron בגרסה מזויפת ומחזיר את מפתחות ה-IPC שנרשמו.
 */
function stubElectron({ userData, musicDir }) {
  const sent = [];
  const handlers = {};

  class BrowserWindow {
    constructor() {
      this.webContents = {
        send: (channel, data) => sent.push({ channel, data }),
        setWindowOpenHandler() {},
        on() {},
      };
    }

    setMenuBarVisibility() {}

    loadFile() {}

    isDestroyed() {
      return false;
    }

    static getAllWindows() {
      return [1];
    }
  }

  const electron = {
    app: {
      isPackaged: false,
      getPath: (key) => (key === 'music' ? musicDir : userData),
      whenReady: () => Promise.resolve(),
      on() {},
    },
    BrowserWindow,
    ipcMain: { handle: (name, fn) => { handlers[name] = fn; } },
    dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
    shell: { openPath: async () => '', showItemInFolder() {} },
  };

  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'electron') return electron;
    return originalLoad.call(this, request, parent, isMain);
  };

  return { handlers, sent, electron };
}

/**
 * טוען מודול של האפליקציה מאפס. מנקה את כל מודולי האפליקציה יחד, כי הם
 * שומרים מצב (המנוע נזרע פעם אחת) וכל חבילת בדיקות מתחילה כהפעלה חדשה.
 */
function freshRequire(relativePath) {
  for (const cached of Object.keys(require.cache)) {
    if (cached.startsWith(`${ROOT}${path.sep}`) && !cached.includes(`${path.sep}node_modules${path.sep}`)
      && !cached.startsWith(path.join(ROOT, 'test'))) {
      delete require.cache[cached];
    }
  }
  return require(path.join(ROOT, relativePath));
}

function waitFor(predicate, { timeout = 10000, interval = 25 } = {}) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeout;
    const timer = setInterval(() => {
      if (predicate()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() > deadline) {
        clearInterval(timer);
        reject(new Error('timed out waiting for condition'));
      }
    }, interval);
  });
}

module.exports = { ROOT, makeTempDir, cleanup, installFakeYtdlp, stubElectron, freshRequire, waitFor };
