'use strict';

/**
 * חתימת ad-hoc על האפליקציה בזמן הבנייה.
 *
 * בלי תעודת מפתח של אפל האפליקציה יוצאת ללא שום חתימה, ו-macOS על מעבדי
 * Apple Silicon מסרב להריץ קוד לא חתום בכלל ("האפליקציה פגומה"). חתימה
 * מקומית פותרת את זה. במק עם אינטל זה לא נדרש אבל גם לא מזיק.
 *
 * זה לא מחליף תעודת מפתח: בהורדה הראשונה macOS עדיין יבקש אישור ידני.
 */

const path = require('path');
const { execFileSync } = require('child_process');

exports.default = async function adhocSign(context) {
  if (context.electronPlatformName !== 'darwin') return;

  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
  console.log(`  • ad-hoc signed  ${appPath}`);
};
