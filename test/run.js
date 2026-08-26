'use strict';

/**
 * מריץ את כל הבדיקות. שימוש: npm test
 */

const SUITES = [
  ['engine', require('./engine.test')],
  ['errors', require('./errors.test')],
  ['download', require('./download.test')],
];

async function main() {
  if (process.platform === 'win32') {
    console.log('Tests use a shell-script stand-in for yt-dlp and only run on macOS/Linux.');
    return;
  }

  let failed = 0;
  for (const [name, run] of SUITES) {
    console.log(`\n${name}`);
    try {
      await run((message) => console.log(`  ✓ ${message}`));
    } catch (err) {
      failed += 1;
      console.error(`  ✗ ${err.message}`);
      if (process.env.VERBOSE) console.error(err);
    }
  }

  if (failed) {
    console.error(`\n${failed} suite(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll suites passed.');
  process.exit(0);
}

main();
