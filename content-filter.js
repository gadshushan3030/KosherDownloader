// סינון תוכן לא צנוע - נבדק מול כותרת השיר ושם הערוץ בתוצאות החיפוש.
// הסינון קבוע ואינו ניתן לכיבוי מתוך האפליקציה.
// להרחבת הרשימה: מוסיפים מילה למערך המתאים ושומרים.

// מילים באנגלית - נבדקות כתחילית של מילה: "sex" חוסם גם sexy, sexyy, sexual,
// אבל לא מילים שהמונח מופיע באמצען (Essex יעבור). כך נתפסות גם הטיות ואיותים מוזרים.
const BLOCKED_ENGLISH = [
  'sex', 'porn', 'xxx', 'nsfw', 'explicit',
  'nude', 'nudi', 'naked', 'erotic', 'sensual', 'seduc',
  'twerk', 'bikini', 'lingerie', 'stripper', 'striptease',
  'hentai', 'hot girl', 'belly danc',
];

// מילים בעברית - נבדקות כרצף (כדי לתפוס גם הטיות: "סקסי", "חשפנית" וכו')
const BLOCKED_HEBREW = [
  'סקס', 'עירום', 'עירומ', 'חשפנ', 'ארוטי', 'פורנו', 'ביקיני', 'ריקודי בטן',
];

const englishPattern = new RegExp(`\\b(?:${BLOCKED_ENGLISH.join('|')})`, 'i');

// סימוני גיל כמו "18+" או "+18"
const agePattern = /(?:^|[^\d])18\s*\+|\+\s*18(?:[^\d]|$)/;

function isBlocked(...fields) {
  const text = fields.filter(Boolean).join(' ').toLowerCase();
  if (!text) return false;
  if (englishPattern.test(text)) return true;
  if (agePattern.test(text)) return true;
  return BLOCKED_HEBREW.some((word) => text.includes(word));
}

module.exports = { isBlocked };
