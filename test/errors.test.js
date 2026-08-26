'use strict';

/**
 * סיווג שגיאות: הודעות אמיתיות של yt-dlp נקראות מקוד המקור של main.js
 * כדי שהבדיקה תמיד תבחן את הביטויים שבאמת רצים באפליקציה.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const { ROOT } = require('./helpers');

function loadClassifiers() {
  const src = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const pick = (name, re) => {
    const match = re.exec(src);
    assert.ok(match, `could not find ${name} in main.js`);
    return match[0];
  };
  const sandbox = [
    pick('RETRYABLE_ERROR', /^const RETRYABLE_ERROR = .*$/m),
    pick('FINAL_ERROR', /^const FINAL_ERROR = .*$/m),
    pick('shouldRetry', /function shouldRetry\([\s\S]*?\n}/),
    pick('classifyError', /function classifyError\([\s\S]*?\n}/),
    'module.exports = { shouldRetry, classifyError };',
  ].join('\n\n');
  const mod = { exports: {} };
  new Function('module', sandbox)(mod);
  return mod.exports;
}

// [הודעת yt-dlp, האם לנסות שוב, קוד השגיאה הצפוי]
const CASES = [
  ['ERROR: unable to download video data: HTTP Error 403: Forbidden', true, 'ERR_FORBIDDEN'],
  ["ERROR: [youtube] abc: Sign in to confirm you're not a bot. Use --cookies-from-browser or --cookies for the authentication.", true, 'ERR_BOT_CHECK'],
  ['ERROR: [youtube] abc: Video unavailable', false, 'ERR_UNAVAILABLE'],
  ['ERROR: [youtube] abc: This video is not available', false, 'ERR_UNAVAILABLE'],
  ["ERROR: [youtube] abc: Private video. Sign in if you've been granted access to this video", false, 'ERR_UNAVAILABLE'],
  ['ERROR: [youtube] abc: Join this channel to get access to members-only content like this video, and other exclusive perks.', false, 'ERR_UNAVAILABLE'],
  ['ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate for some users.', false, 'ERR_UNAVAILABLE'],
  ['ERROR: [youtube] abc: The uploader has not made this video available in your country', false, 'ERR_UNAVAILABLE'],
  ['ERROR: [youtube] abc: This video has been removed by the uploader', false, 'ERR_UNAVAILABLE'],
  ['ERROR: fragment 1 not found, unable to continue', true, ''],
  ['ERROR: [youtube] abc: Requested format is not available. Use --list-formats for a list of available formats', true, ''],
  ['ERROR: [youtube] abc: nsig extraction failed: Some formats may be missing', true, ''],
  ['ERROR: [youtube] abc: Failed to extract any player response', true, ''],
  ['WARNING: No supported JavaScript runtime could be found. Only deno is enabled by default', true, 'ERR_NO_JS_RUNTIME'],
  ['ERROR: ffmpeg not found. Please install or provide the path using --ffmpeg-location', false, 'ERR_FFMPEG'],
  ['ERROR: unable to open for writing: [Errno 28] No space left on device', false, ''],
];

module.exports = async function run(log) {
  const { shouldRetry, classifyError } = loadClassifiers();

  for (const [message, retry, code] of CASES) {
    assert.strictEqual(shouldRetry(message), retry, `wrong retry decision for: ${message}`);
    assert.strictEqual(classifyError(message), code, `wrong error code for: ${message}`);
  }
  log(`all ${CASES.length} real yt-dlp error messages are classified correctly`);

  // מספרים בשם קובץ לא אמורים להיקרא כחסימה של יוטיוב
  const innocent = 'ERROR: unable to open for writing: /music/Track 403 Live.mp3';
  assert.strictEqual(classifyError(innocent), '', 'a title containing 403 must not be read as a block');
  assert.strictEqual(shouldRetry(innocent), false, 'a title containing 403 must not trigger retries');
  log('a song title containing "403" is not mistaken for a YouTube block');
};
