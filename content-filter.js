// סינון תוכן לא צנוע - נבדק מול כותרת השיר ושם הערוץ בתוצאות החיפוש.
// הסינון קבוע ואינו ניתן לכיבוי מתוך האפליקציה.
// להרחבת הרשימה: מוסיפים מילה למערך המתאים ושומרים.

// מילים באנגלית - נבדקות כמילים שלמות (לא יחסמו מילים תמימות שמכילות אותן)
const BLOCKED_ENGLISH = [
  'sex', 'sexy', 'porn', 'porno', 'xxx', 'nsfw', 'explicit',
  'nude', 'naked', 'erotic', 'erotica', 'sensual', 'seductive',
  'twerk', 'twerking', 'bikini', 'lingerie', 'stripper', 'striptease',
  'hentai', 'hot girl', 'hot girls', 'belly dance', 'belly dancer',
];

// מילים בעברית - נבדקות כרצף (כדי לתפוס גם הטיות: "סקסי", "חשפנית" וכו')
const BLOCKED_HEBREW = [
  'סקס', 'עירום', 'עירומ', 'חשפנ', 'ארוטי', 'פורנו', 'ביקיני', 'ריקודי בטן',
];

const englishPattern = new RegExp(`\\b(?:${BLOCKED_ENGLISH.join('|')})\\b`, 'i');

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
