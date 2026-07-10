#!/bin/bash
# שליחת קובץ ההתקנה של האפליקציה בוואטסאפ (מק):
# מעתיק את קובץ ה-DMG האחרון ללוח ההעתקה ופותח את וואטסאפ.
# בתוך וואטסאפ: נכנסים לשיחה ומדביקים עם Cmd+V - והקובץ נשלח.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DMG="$(ls -t "$ROOT"/dist/*.dmg 2>/dev/null | head -1 || true)"

if [ -z "$DMG" ]; then
  echo "לא נמצא קובץ התקנה בתיקיית dist/."
  echo "יש לבנות קודם עם: npm run build:mac"
  read -r -p "ללחוץ Enter לסגירה..."
  exit 1
fi

# העתקת הקובץ עצמו (לא הנתיב) ללוח ההעתקה
osascript -e "set the clipboard to (POSIX file \"$DMG\")"

# פתיחת וואטסאפ אם מותקן, אחרת וואטסאפ ווב
if [ -d "/Applications/WhatsApp.app" ] || [ -d "$HOME/Applications/WhatsApp.app" ]; then
  open -a WhatsApp
else
  open "https://web.whatsapp.com"
fi

osascript -e 'display notification "הקובץ הועתק - הדביקו בשיחה עם Cmd+V" with title "מוזיקה כשרה" subtitle "שליחת קובץ התקנה בוואטסאפ"' || true

echo ""
echo "✓ קובץ ההתקנה הועתק ללוח: $(basename "$DMG")"
echo "✓ וואטסאפ נפתח."
echo ""
echo "עכשיו פשוט נכנסים לשיחה הרצויה ומדביקים עם Cmd+V - הקובץ ייצורף לשליחה."
