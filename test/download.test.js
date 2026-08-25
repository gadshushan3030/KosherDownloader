'use strict';

/**
 * מסלול ההורדה מקצה לקצה: חסימת 403 חייבת להסתיים בניסיונות חוזרים חכמים,
 * שגיאות סופיות חייבות להיכשל מיד, וביטול חייב לעבוד בכל שלב.
 */

const path = require('path');
const fs = require('fs');
const assert = require('assert');

const { makeTempDir, cleanup, installFakeYtdlp, stubElectron, freshRequire, waitFor } = require('./helpers');

module.exports = async function run(log) {
  const userData = makeTempDir('kosher-download-');
  const musicDir = makeTempDir('kosher-download-music-');
  const binDir = makeTempDir('kosher-download-bin-');
  process.env.KOSHER_BIN_DIR = binDir;

  const { handlers, sent } = stubElectron({ userData, musicDir });
  const fake = installFakeYtdlp({ binDir, stateDir: userData, musicDir });
  fake.setMode('flaky');

  freshRequire('main.js');
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(handlers.download, 'the download IPC handler must be registered');

  // --- 403 שנפתר בניסיון חוזר ---
  const result = await handlers.download(null, { id: 'dQw4w9WgXcQ', title: 'Test Song' });
  assert.strictEqual(fake.runCount(), 3, 'a 403 must be retried, not surfaced immediately');
  assert.strictEqual(result.ok, true);
  assert.ok(result.filePath.endsWith('song.mp3'), `unexpected file path ${result.filePath}`);
  log('a 403 is retried until the download succeeds');

  const attempts = [1, 2, 3].map((n) => fake.argsOfRun(n));
  assert.ok(!attempts[0].includes('player_client'), 'the first attempt leaves the client choice to yt-dlp');
  assert.ok(attempts[1].includes('player_client=default,tv,mweb'), 'the second attempt widens the client list');
  assert.ok(attempts[2].includes('player_client=tv_simply'), 'the third attempt switches client family');
  assert.ok(attempts.every((args) => args.includes('--js-runtimes')), 'every attempt passes a JS runtime');
  log('each retry escalates to different YouTube player clients');

  const states = sent.filter((entry) => entry.channel === 'download-state').map((entry) => entry.data.status);
  assert.ok(states.includes('downloading'), 'live progress is reported through the retries');
  assert.strictEqual(states[states.length - 1], 'completed');
  const history = JSON.parse(fs.readFileSync(path.join(userData, 'downloads.json'), 'utf8'));
  assert.strictEqual(history[0].status, 'completed');
  assert.strictEqual(history[0].percent, 100);
  log('the retries stay invisible to the user: one entry, one completed download');

  // --- שגיאה סופית ---
  fake.setMode('unavailable');
  await assert.rejects(
    () => handlers.download(null, { id: 'abcdefghijk', title: 'Gone' }),
    /ERR_UNAVAILABLE/,
  );
  assert.strictEqual(fake.runCount(), 1, 'an unavailable video must not be retried');
  log('an unavailable video fails immediately with a clear code');

  // --- חסימה מתמשכת ---
  fake.setMode('forbidden');
  await assert.rejects(
    () => handlers.download(null, { id: 'zzzzzzzzzzz', title: 'Blocked' }),
    /ERR_FORBIDDEN/,
  );
  assert.strictEqual(fake.runCount(), 3, 'every attempt should be used before giving up');
  log('a persistent block reports ERR_FORBIDDEN after exhausting the retries');

  // --- ביטול ---
  fake.setMode('slow');
  sent.length = 0;
  const pending = handlers.download(null, { id: 'cancelme123', title: 'Long Song' });
  const rejection = assert.rejects(() => pending, /ERR_CANCELED/);
  await waitFor(() => sent.some((entry) => entry.data && entry.data.status === 'downloading'));
  await handlers['cancel-download'](null, 'cancelme123');
  await rejection;
  const canceled = JSON.parse(fs.readFileSync(path.join(userData, 'downloads.json'), 'utf8'))[0];
  assert.strictEqual(canceled.status, 'canceled');
  assert.ok(canceled.canceledAt, 'a cancel timestamp is recorded');
  log('cancel stops the running attempt and records it');

  const again = handlers.download(null, { id: 'cancelme123', title: 'Long Song' });
  const rejectAgain = assert.rejects(() => again, /ERR_CANCELED/);
  await waitFor(() => sent.some((entry) => entry.data && entry.data.id === 'cancelme123' && entry.data.status === 'starting'));
  await handlers['cancel-download'](null, 'cancelme123');
  await rejectAgain;
  log('the same song can be downloaded again after a cancel');

  // תהליך בן ששרד (ffmpeg תקוע) מחזיק את הצינורות פתוחים. הביטול חייב
  // להיענות מיד ולא לחכות לו, אחרת הממשק נראה תקוע.
  fake.setMode('orphan');
  sent.length = 0;
  const stuck = handlers.download(null, { id: 'orphanhold1', title: 'Stuck' });
  const stuckRejection = assert.rejects(() => stuck, /ERR_CANCELED/);
  await waitFor(() => sent.some((entry) => entry.data && entry.data.status === 'downloading'));
  const startedAt = Date.now();
  await handlers['cancel-download'](null, 'orphanhold1');
  await stuckRejection;
  const elapsed = Date.now() - startedAt;
  assert.ok(elapsed < 5000, `cancel took ${elapsed}ms; it must not wait for a surviving child process`);
  log(`cancel answers immediately (${elapsed}ms) even when a child process holds the pipes open`);

  delete process.env.KOSHER_BIN_DIR;
  cleanup();
};
