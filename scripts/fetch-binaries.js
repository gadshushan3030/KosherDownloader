#!/usr/bin/env node
/**
 * מוריד את הבינארים הדרושים (yt-dlp + ffmpeg) לתיקיית bin/ לפי פלטפורמה.
 * שימוש: node scripts/fetch-binaries.js [mac|win|all]
 * ללא ארגומנט - מוריד לפלטפורמה הנוכחית בלבד.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.join(__dirname, '..');

const TARGETS = {
  // yt-dlp_macos הוא בינארי אוניברסלי (אינטל + Apple Silicon), ffmpeg נפרד לכל ארכיטקטורה
  mac: [
    {
      url: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos',
      dest: 'bin/mac-arm64/yt-dlp',
      exec: true,
    },
    {
      url: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos',
      dest: 'bin/mac-x64/yt-dlp',
      exec: true,
    },
    {
      url: 'https://github.com/eugeneware/ffmpeg-static/releases/latest/download/ffmpeg-darwin-arm64',
      dest: 'bin/mac-arm64/ffmpeg',
      exec: true,
    },
    {
      url: 'https://github.com/eugeneware/ffmpeg-static/releases/latest/download/ffmpeg-darwin-x64',
      dest: 'bin/mac-x64/ffmpeg',
      exec: true,
    },
  ],
  win: [
    {
      url: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
      dest: 'bin/win/yt-dlp.exe',
      exec: false,
    },
    {
      url: 'https://github.com/eugeneware/ffmpeg-static/releases/latest/download/ffmpeg-win32-x64',
      dest: 'bin/win/ffmpeg.exe',
      exec: false,
    },
  ],
};

function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 10) return reject(new Error('too many redirects'));
    https.get(url, { headers: { 'User-Agent': 'kosher-music-downloader' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(download(res.headers.location, dest, redirects + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      const file = fs.createWriteStream(dest);
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
      file.on('error', reject);
    }).on('error', reject);
  });
}

async function main() {
  const arg = process.argv[2] || (process.platform === 'win32' ? 'win' : 'mac');
  const platforms = arg === 'all' ? ['mac', 'win'] : [arg];

  for (const platform of platforms) {
    const items = TARGETS[platform];
    if (!items) {
      console.error(`פלטפורמה לא מוכרת: ${platform} (אפשרויות: mac / win / all)`);
      process.exit(1);
    }
    for (const item of items) {
      const dest = path.join(ROOT, item.dest);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (fs.existsSync(dest) && fs.statSync(dest).size > 1024 * 1024) {
        console.log(`✓ קיים כבר: ${item.dest}`);
        continue;
      }
      console.log(`מוריד: ${item.url}`);
      await download(item.url, dest);
      if (item.exec) fs.chmodSync(dest, 0o755);
      console.log(`✓ נשמר: ${item.dest} (${(fs.statSync(dest).size / 1024 / 1024).toFixed(1)} MB)`);
    }
  }
  console.log('כל הבינארים מוכנים.');
}

main().catch((err) => {
  console.error('שגיאה בהורדת בינארים:', err.message);
  process.exit(1);
});
