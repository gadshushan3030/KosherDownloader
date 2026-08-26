'use strict';

/**
 * ניהול מנוע ההורדה (yt-dlp).
 *
 * למה הקובץ הזה קיים: יוטיוב משנה כל הזמן את מנגנון ההגנה שלו, ולכן בינארי
 * yt-dlp שנארז פעם אחת בזמן הבנייה מפסיק לעבוד תוך שבועות ומחזיר
 * "HTTP Error 403: Forbidden". שתי הבעיות שנפתרות כאן:
 *
 * 1. עדכון עצמי - מעתיקים את הבינארי המצורף לתיקייה שניתן לכתוב אליה
 *    (userData) ומריצים שם `yt-dlp -U`, כך שהמנוע מתעדכן גם בלי להתקין
 *    מחדש את האפליקציה. אי אפשר לעדכן במקום בתוך חבילת האפליקציה עצמה,
 *    כי היא לקריאה בלבד וחתומה.
 * 2. סביבת JavaScript חיצונית - מגרסה 2025.11.12 yt-dlp דורש מנוע JS חיצוני
 *    כדי לפענח את אתגרי החתימה של יוטיוב. בלעדיו רוב הפורמטים חסומים והורדות
 *    מחזירות 403. אלקטרון עצמו כולל Node, אז אנחנו מפנים את yt-dlp לבינארי
 *    שלנו במצב ELECTRON_RUN_AS_NODE - בלי הורדה נוספת.
 */

const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const IS_WINDOWS = process.platform === 'win32';
const EXE_SUFFIX = IS_WINDOWS ? '.exe' : '';

// כל כמה זמן בודקים אם יצאה גרסה חדשה של yt-dlp
const UPDATE_INTERVAL_MS = 12 * 60 * 60 * 1000;
// עדכון חייב להסתיים בזמן סביר כדי לא לתקוע הורדה
const UPDATE_TIMEOUT_MS = 3 * 60 * 1000;
const PROBE_TIMEOUT_MS = 10 * 1000;
// גבול לפלט שנצבר בזיכרון, כדי שתהליך שמשתולל לא יפיל את האפליקציה
const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;

// הגרסאות המינימליות ש-yt-dlp תומך בהן (yt_dlp/utils/_jsruntime.py)
const MIN_DENO_VERSION = [2, 3, 0];
const MIN_NODE_VERSION = [22, 0, 0];
// מ-Node 23.5.0 הדגל היציב --permission החליף את --experimental-permission
const NODE_STABLE_PERMISSION_VERSION = [23, 5, 0];

let seedPromise = null;
let updatePromise = null;
let jsRuntimePromise = null;
let listener = null;
let preferredJsRuntime = null;

// ---------- נתיבים ----------

function bundledBinDir() {
  // עוקף לצורכי בדיקות ותמיכה: מצביע על תיקיית בינארים חלופית
  if (process.env.KOSHER_BIN_DIR) return process.env.KOSHER_BIN_DIR;
  if (app.isPackaged) return path.join(process.resourcesPath, 'bin');
  const dir = IS_WINDOWS ? 'win' : `mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}`;
  return path.join(__dirname, 'bin', dir);
}

function bundledYtdlpPath() {
  return path.join(bundledBinDir(), `yt-dlp${EXE_SUFFIX}`);
}

function engineDir() {
  return path.join(app.getPath('userData'), 'engine');
}

function managedYtdlpPath() {
  return path.join(engineDir(), `yt-dlp${EXE_SUFFIX}`);
}

function enginePath() {
  return fs.existsSync(managedYtdlpPath()) ? managedYtdlpPath() : bundledYtdlpPath();
}

function ffmpegDir() {
  return bundledBinDir();
}

function cacheDir() {
  return path.join(app.getPath('userData'), 'yt-dlp-cache');
}

function statePath() {
  return path.join(engineDir(), 'state.json');
}

function loadState() {
  try {
    const state = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
    return state && typeof state === 'object' ? state : {};
  } catch {
    return {};
  }
}

function saveState(patch) {
  try {
    fs.mkdirSync(engineDir(), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify({ ...loadState(), ...patch }, null, 2));
  } catch {
    // כישלון בכתיבת המצב לא אמור לעצור הורדה
  }
}

// ---------- דיווח מצב לממשק ----------

function setStatusListener(fn) {
  listener = typeof fn === 'function' ? fn : null;
}

function report(status, detail) {
  if (listener) listener({ status, ...(detail || {}) });
}

// ---------- הרצת תהליכים ----------

function runProcess(command, args, { input = null, timeout = PROBE_TIMEOUT_MS, env = null } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, args, {
        env: env ? { ...process.env, ...env } : process.env,
        windowsHide: true,
      });
    } catch {
      return resolve(null);
    }

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // התהליך כבר הסתיים
      }
      finish(null);
    }, timeout);

    child.stdout?.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk.toString();
    });
    child.on('error', () => finish(null));
    child.on('close', (code) => finish({ code, stdout, stderr }));

    if (child.stdin) {
      child.stdin.on('error', () => {
        // הרצה שנסגרה מוקדם - התוצאה תיקבע לפי קוד היציאה
      });
      child.stdin.end(input === null ? '' : input);
    }
  });
}

// ---------- זריעת המנוע לתיקייה שניתן לכתוב אליה ----------

function bundledFingerprint() {
  try {
    const stat = fs.statSync(bundledYtdlpPath());
    return `${stat.size}:${Math.round(stat.mtimeMs)}`;
  } catch {
    return '';
  }
}

function copyBundledEngine() {
  const source = bundledYtdlpPath();
  const target = managedYtdlpPath();
  const temp = `${target}.tmp`;

  fs.mkdirSync(engineDir(), { recursive: true });
  fs.copyFileSync(source, temp);
  if (!IS_WINDOWS) fs.chmodSync(temp, 0o755);
  fs.renameSync(temp, target);
  saveState({ seededFrom: bundledFingerprint(), lastUpdateCheck: 0 });
}

/**
 * מוודא שקיים עותק בר-כתיבה של yt-dlp. מעתיק מחדש כשהותקנה גרסה חדשה של
 * האפליקציה (הבינארי המצורף השתנה) כדי שלא ניתקע על עותק ישן ומקולקל.
 */
function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = (async () => {
      const fingerprint = bundledFingerprint();
      const hasManaged = fs.existsSync(managedYtdlpPath());

      if (!fingerprint) {
        // אין בינארי מצורף (למשל בפיתוח בלי `npm run fetch-binaries`)
        if (!hasManaged) throw new Error('ERR_ENGINE_MISSING');
        return managedYtdlpPath();
      }

      if (!hasManaged || loadState().seededFrom !== fingerprint) {
        copyBundledEngine();
      }
      return managedYtdlpPath();
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

// ---------- עדכון עצמי ----------

async function runUpdate() {
  const binary = await ensureSeeded();
  report('updating');
  const result = await runProcess(binary, ['-U'], { timeout: UPDATE_TIMEOUT_MS });
  saveState({ lastUpdateCheck: Date.now() });
  const ok = Boolean(result) && result.code === 0;
  report(ok ? 'ready' : 'update-failed');
  return ok;
}

/**
 * מריץ `yt-dlp -U` לכל היותר פעם ב-12 שעות. `force` מדלג על ההשהיה - משתמשים
 * בזה אחרי כישלון שנראה כמו חסימה של יוטיוב, כי אז סביר שיצאה גרסה מתקנת.
 */
function ensureUpdated({ force = false } = {}) {
  if (updatePromise) return updatePromise;

  const dueAt = (loadState().lastUpdateCheck || 0) + UPDATE_INTERVAL_MS;
  if (!force && Date.now() < dueAt) return ensureSeeded().then(() => false);

  updatePromise = runUpdate()
    .catch(() => false)
    .finally(() => {
      updatePromise = null;
    });
  return updatePromise;
}

// ---------- איתור סביבת JavaScript ----------

function compareVersions(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function probeDeno(binary) {
  const result = await runProcess(binary, ['--version']);
  if (!result || result.code !== 0) return null;
  const match = /deno\s+(\d+)\.(\d+)\.(\d+)/i.exec(result.stdout);
  if (!match) return null;
  const version = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (compareVersions(version, MIN_DENO_VERSION) < 0) return null;
  return { name: 'deno', path: binary, env: null, version: version.join('.') };
}

async function probeNode(binary, env) {
  const versionResult = await runProcess(binary, ['--version'], { env });
  if (!versionResult || versionResult.code !== 0) return null;
  const match = /v(\d+)\.(\d+)\.(\d+)/.exec(versionResult.stdout.trim());
  if (!match) return null;
  const version = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (compareVersions(version, MIN_NODE_VERSION) < 0) return null;

  // בודקים בפועל שהדגלים ש-yt-dlp מעביר עוברים. אלקטרון למשל דוחה את
  // --experimental-permission אבל מקבל את --permission היציב.
  const permissionArgs = compareVersions(version, NODE_STABLE_PERMISSION_VERSION) < 0
    ? ['--experimental-permission', '--no-warnings=ExperimentalWarning']
    : ['--permission'];
  const run = await runProcess(binary, [...permissionArgs, '-'], {
    env,
    input: 'console.log("kosher-js-runtime-ok")\n',
  });
  if (!run || run.code !== 0 || !run.stdout.includes('kosher-js-runtime-ok')) return null;

  return { name: 'node', path: binary, env: env || null, version: version.join('.') };
}

async function probeQuickjs(binary) {
  // ל-QuickJS אין --version, ו---help מחזיר קוד יציאה 1
  const result = await runProcess(binary, ['--help']);
  if (!result) return null;
  const output = `${result.stdout}${result.stderr}`;
  if (!/QuickJS/i.test(output)) return null;
  return { name: 'quickjs', path: binary, env: null, version: 'unknown' };
}

function probeByName(name, binary, env) {
  if (name === 'deno') return probeDeno(binary);
  if (name === 'node') return probeNode(binary, env);
  if (name === 'quickjs') return probeQuickjs(binary);
  return Promise.resolve(null);
}

function runtimeCandidates(preferred) {
  const candidates = [];

  // עדיפות ראשונה: הגדרה ידנית ("deno" או "node:/path/to/node")
  if (preferred) {
    const [name, ...rest] = String(preferred).split(':');
    const custom = rest.join(':');
    if (['deno', 'node', 'quickjs'].includes(name)) {
      candidates.push({ name, binary: custom || (name === 'quickjs' ? 'qjs' : name), env: null });
    }
  }

  // סביבה שנארזה יחד עם האפליקציה, אם קיימת
  candidates.push(
    { name: 'deno', binary: path.join(bundledBinDir(), `deno${EXE_SUFFIX}`), env: null },
    { name: 'quickjs', binary: path.join(bundledBinDir(), `qjs${EXE_SUFFIX}`), env: null },
    // deno מותקן במערכת - הסביבה המומלצת של yt-dlp
    { name: 'deno', binary: 'deno', env: null },
    // ה-Node שמובנה באלקטרון - תמיד זמין, בלי הורדה נוספת
    { name: 'node', binary: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } },
    { name: 'node', binary: 'node', env: null },
    { name: 'quickjs', binary: 'qjs', env: null },
  );

  return candidates;
}

/**
 * מאפשר להצביע ידנית על סביבת JS דרך settings.json, למשל "deno" או
 * "node:/usr/local/bin/node". שימושי לתמיכה במקרי קצה.
 */
function setPreferredJsRuntime(value) {
  const next = value ? String(value) : null;
  if (next === preferredJsRuntime) return;
  preferredJsRuntime = next;
  jsRuntimePromise = null;
}

function resolveJsRuntime() {
  if (!jsRuntimePromise) {
    jsRuntimePromise = (async () => {
      for (const candidate of runtimeCandidates(preferredJsRuntime)) {
        if (candidate.binary.includes(path.sep) && !fs.existsSync(candidate.binary)) continue;
        const runtime = await probeByName(candidate.name, candidate.binary, candidate.env);
        if (runtime) return runtime;
      }
      return null;
    })();
  }
  return jsRuntimePromise;
}

// ---------- בניית ארגומנטים והרצה ----------

async function baseArgs() {
  const args = ['--no-warnings', '--cache-dir', cacheDir()];
  const runtime = await resolveJsRuntime();
  if (runtime) args.push('--js-runtimes', `${runtime.name}:${runtime.path}`);
  return args;
}

async function spawnArgs(extraArgs) {
  const [binary, base, runtime] = await Promise.all([
    ensureSeeded(),
    baseArgs(),
    resolveJsRuntime(),
  ]);
  return {
    binary,
    args: [...base, ...extraArgs],
    env: runtime?.env ? { ...process.env, ...runtime.env } : process.env,
  };
}

/**
 * מריץ yt-dlp ומחזיר את הפלט. משמש לחיפוש, שבו אין צורך בהתקדמות חיה.
 */
async function run(extraArgs, timeout = 60000) {
  const { binary, args, env } = await spawnArgs(extraArgs);
  const result = await runProcess(binary, args, { timeout, env });
  if (!result) throw new Error('ERR_TIMEOUT');
  if (result.code !== 0) throw new Error(result.stderr || `ERR_FAILED:${result.code}`);
  return result.stdout;
}

/**
 * מפעיל yt-dlp עם פלט חי (הורדה). מחזיר את התהליך עצמו כדי לאפשר ביטול.
 */
async function start(extraArgs) {
  const { binary, args, env } = await spawnArgs(extraArgs);
  return spawn(binary, args, { env, windowsHide: true });
}

function clearCache() {
  try {
    fs.rmSync(cacheDir(), { recursive: true, force: true });
  } catch {
    // אם לא הצלחנו לנקות, ההורדה תמשיך עם המטמון הקיים
  }
}

/**
 * מכינים את המנוע ברקע כבר בהפעלה, כדי שההורדה הראשונה לא תחכה לעדכון.
 */
function warmUp() {
  ensureSeeded()
    .then(() => Promise.all([ensureUpdated(), resolveJsRuntime()]))
    .catch(() => {
      // כישלון בחימום מדווח שוב בזמן ההורדה עצמה
    });
}

module.exports = {
  bundledBinDir,
  enginePath,
  ffmpegDir,
  cacheDir,
  clearCache,
  ensureSeeded,
  ensureUpdated,
  resolveJsRuntime,
  setPreferredJsRuntime,
  setStatusListener,
  run,
  start,
  warmUp,
};
