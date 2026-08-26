'use strict';

/**
 * ניהול מנוע ההורדה: זריעה לתיקייה בת-כתיבה, עדכון עצמי מווסת,
 * ואיתור סביבת JavaScript שבלעדיה יוטיוב מחזיר 403.
 */

const path = require('path');
const fs = require('fs');
const assert = require('assert');

const { makeTempDir, cleanup, installFakeYtdlp, stubElectron, freshRequire } = require('./helpers');

module.exports = async function run(log) {
  const userData = makeTempDir('kosher-engine-');
  const musicDir = makeTempDir('kosher-engine-music-');
  const binDir = makeTempDir('kosher-engine-bin-');
  process.env.KOSHER_BIN_DIR = binDir;

  stubElectron({ userData, musicDir });
  const fake = installFakeYtdlp({ binDir, stateDir: userData, musicDir });

  const ytdlp = freshRequire('ytdlp.js');
  const events = [];
  ytdlp.setStatusListener((state) => events.push(state.status));

  const seeded = await ytdlp.ensureSeeded();
  assert.ok(seeded.startsWith(userData), 'the managed engine must live in userData, not inside the read-only app');
  assert.ok((fs.statSync(seeded).mode & 0o111) !== 0, 'the managed engine must stay executable');
  log('the bundled engine is copied to a writable location so it can update itself');

  assert.strictEqual(await ytdlp.ensureUpdated(), true, 'the first launch should check for an update');
  assert.deepStrictEqual(events, ['updating', 'ready'], 'the UI is told an update is running');
  log('ensureUpdated runs yt-dlp -U and reports progress to the UI');

  events.length = 0;
  assert.strictEqual(await ytdlp.ensureUpdated(), false, 'a second check within the interval is skipped');
  assert.deepStrictEqual(events, [], 'a throttled check stays silent');
  assert.strictEqual(await ytdlp.ensureUpdated({ force: true }), true, 'force ignores the throttle');
  log('update checks are throttled, and a block can force one immediately');

  const runtime = await ytdlp.resolveJsRuntime();
  assert.ok(runtime, 'yt-dlp needs an external JS runtime for YouTube; one must always be found');
  assert.ok(['deno', 'node', 'quickjs'].includes(runtime.name), `unexpected runtime ${runtime.name}`);
  log(`a JavaScript runtime is available for yt-dlp (${runtime.name} ${runtime.version})`);

  fake.setMode('ok');
  const args = await ytdlp.run(['--dump-single-json', 'ytsearch1:test']);
  assert.ok(args.includes('--js-runtimes'), 'every yt-dlp call must pass the JS runtime');
  assert.ok(args.includes(`${runtime.name}:${runtime.path}`), 'the runtime path must be passed');
  assert.ok(args.includes('--cache-dir'), 'the cache dir must be ours so we can clear it on a block');
  log('every yt-dlp invocation carries the JS runtime and our own cache directory');

  fs.mkdirSync(path.join(ytdlp.cacheDir(), 'youtube'), { recursive: true });
  ytdlp.clearCache();
  assert.ok(!fs.existsSync(ytdlp.cacheDir()), 'a stale player cache must be removable');
  log('the yt-dlp cache can be cleared before a retry');

  // התקנה חדשה של האפליקציה מביאה מנוע חדש שצריך להחליף את העותק הישן
  const before = fs.readFileSync(seeded, 'utf8');
  fs.writeFileSync(fake.binary, `${before}\n# newer build\n`);
  fs.chmodSync(fake.binary, 0o755);
  const reloaded = freshRequire('ytdlp.js');
  await reloaded.ensureSeeded();
  assert.notStrictEqual(fs.readFileSync(seeded, 'utf8'), before, 'a newer bundled engine must replace the managed copy');
  log('installing a newer app build refreshes the managed engine');

  fs.rmSync(fake.binary);
  fs.rmSync(path.join(userData, 'engine'), { recursive: true, force: true });
  const broken = freshRequire('ytdlp.js');
  await assert.rejects(() => broken.ensureSeeded(), /ERR_ENGINE_MISSING/);
  log('a missing engine reports ERR_ENGINE_MISSING instead of a raw spawn failure');

  delete process.env.KOSHER_BIN_DIR;
  cleanup();
};
