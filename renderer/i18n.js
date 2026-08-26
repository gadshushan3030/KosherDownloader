// מערכת תרגום: עברית (ברירת מחדל), אנגלית וצרפתית
(() => {
  const TRANSLATIONS = {
    he: {
      brandName: 'מוזיקה כשרה',
      brandSub: 'האזנה נקייה · טקסט בלבד · ללא וידאו וללא תמונות',
      heroTitle: 'איזה שיר תרצו להוריד?',
      searchPlaceholder: 'חיפוש שיר, זמר או אלבום...',
      searchBtn: 'חיפוש',
      downloadsTitle: 'מרכז הורדות',
      downloadsEmptySummary: 'עדיין אין הורדות. כשתתחילו, הכל יופיע כאן.',
      downloadsEmptyHint: 'כשתתחילו להוריד, תראו כאן התקדמות חיה, ביטול, פתיחת קובץ וניסיון חוזר.',
      clearHistory: 'ניקוי היסטוריה',
      folderLabel: 'תיקיית הורדה:',
      openFolder: 'פתיחת התיקייה',
      changeFolder: 'שינוי תיקייה',
      searching: 'מחפש...',
      noResults: 'לא נמצאו תוצאות. נסו ניסוח אחר.',
      resultsReady: '{count} תוצאות מוכנות להורדה',
      searchFailed: 'החיפוש נכשל. בדקו את חיבור האינטרנט ונסו שוב.',
      download: 'הורדה',
      downloadAgain: 'הורד שוב',
      tryAgain: 'נסו שוב',
      redownload: 'הורדה מחדש',
      convertingBtn: 'ממיר...',
      preparing: 'מכין הורדה',
      preparingDetail: 'מתחיל לעבד את השיר',
      downloadingNow: 'יורד עכשיו',
      percentDone: '{percent}% הושלם',
      convertingLabel: 'ממיר ל-MP3',
      convertingDetail: 'ההורדה הסתיימה, מתבצעת המרה',
      savedLabel: 'נשמר בהצלחה',
      savedAt: 'נשמר ב-{time}',
      fileReady: 'הקובץ מוכן לפתיחה',
      canceledLabel: 'בוטל',
      canceledAt: 'בוטל ב-{time}',
      downloadStopped: 'ההורדה הופסקה',
      failedLabel: 'נכשל',
      failedDetail: 'ההורדה נכשלה. אפשר לנסות שוב.',
      readyLabel: 'מוכן',
      alreadySaved: 'כבר נשמר',
      untitled: 'ללא שם',
      summaryActive: '{active} הורדות פעילות עכשיו · {completed} קבצים כבר נשמרו',
      summaryProblems: '{problems} הורדות דורשות תשומת לב · אפשר לנסות שוב בלחיצה אחת',
      summaryCompleted: '{completed} קבצים אחרונים מוכנים לפתיחה',
      cancel: 'ביטול',
      retry: 'נסה שוב',
      showFile: 'הצג קובץ',
      openDir: 'פתח תיקייה',
      errDownloadFailed: 'ההורדה נכשלה. נסו שוב.',
      errCanceled: 'ההורדה בוטלה',
      errAlreadyDownloading: 'השיר כבר נמצא בתהליך הורדה',
      errInvalidId: 'מזהה שיר לא תקין',
      errStopped: 'ההורדה נעצרה ({signal})',
      errFailedCode: 'ההורדה נכשלה (קוד {code})',
      errForbidden: 'יוטיוב חסם את ההורדה. מנוע ההורדה עודכן - נסו שוב.',
      errBotCheck: 'יוטיוב מבקש אימות שאינכם רובוט. המתינו כמה דקות ונסו שוב.',
      errUnavailable: 'הסרטון אינו זמין להורדה (פרטי, הוסר או חסום באזורכם).',
      errNoJsRuntime: 'חסר רכיב JavaScript שנדרש להורדה מיוטיוב. התקינו מחדש את האפליקציה בגרסה העדכנית.',
      errFfmpeg: 'ההמרה ל-MP3 נכשלה. ודאו שיש מקום פנוי בדיסק ונסו שוב.',
      errEngineMissing: 'מנוע ההורדה חסר. התקינו מחדש את האפליקציה.',
      errTimeout: 'הפעולה ארכה זמן רב מדי. בדקו את חיבור האינטרנט ונסו שוב.',
      engineUpdating: 'מעדכן את מנוע ההורדה...',
      engineUpdateFailed: 'לא הצלחנו לעדכן את מנוע ההורדה. בדקו את חיבור האינטרנט.',
      demoResult1: 'תוצאה לדוגמה',
      demoResult2: 'גרסה חיה',
      demoResult3: 'ביצוע ווקאלי',
      demoChannel1: 'ערוץ לדוגמה',
      demoChannel2: 'ערוץ אחר',
      demoChannel3: 'אולפן לדוגמה',
    },
    en: {
      brandName: 'Kosher Music',
      brandSub: 'Clean listening · Text only · No video, no images',
      heroTitle: 'Which song would you like to download?',
      searchPlaceholder: 'Search for a song, artist or album...',
      searchBtn: 'Search',
      downloadsTitle: 'Download Center',
      downloadsEmptySummary: 'No downloads yet. Once you start, everything will appear here.',
      downloadsEmptyHint: 'When you start downloading, you will see live progress, cancel, open file and retry right here.',
      clearHistory: 'Clear history',
      folderLabel: 'Download folder:',
      openFolder: 'Open folder',
      changeFolder: 'Change folder',
      searching: 'Searching...',
      noResults: 'No results found. Try different wording.',
      resultsReady: '{count} results ready to download',
      searchFailed: 'Search failed. Check your internet connection and try again.',
      download: 'Download',
      downloadAgain: 'Download again',
      tryAgain: 'Try again',
      redownload: 'Download again',
      convertingBtn: 'Converting...',
      preparing: 'Preparing download',
      preparingDetail: 'Starting to process the song',
      downloadingNow: 'Downloading now',
      percentDone: '{percent}% complete',
      convertingLabel: 'Converting to MP3',
      convertingDetail: 'Download finished, converting now',
      savedLabel: 'Saved successfully',
      savedAt: 'Saved at {time}',
      fileReady: 'The file is ready to open',
      canceledLabel: 'Canceled',
      canceledAt: 'Canceled at {time}',
      downloadStopped: 'The download was stopped',
      failedLabel: 'Failed',
      failedDetail: 'The download failed. You can try again.',
      readyLabel: 'Ready',
      alreadySaved: 'Already saved',
      untitled: 'Untitled',
      summaryActive: '{active} active downloads · {completed} files already saved',
      summaryProblems: '{problems} downloads need attention · retry with a single click',
      summaryCompleted: '{completed} recent files ready to open',
      cancel: 'Cancel',
      retry: 'Retry',
      showFile: 'Show file',
      openDir: 'Open folder',
      errDownloadFailed: 'The download failed. Try again.',
      errCanceled: 'The download was canceled',
      errAlreadyDownloading: 'This song is already being downloaded',
      errInvalidId: 'Invalid song ID',
      errStopped: 'The download was stopped ({signal})',
      errFailedCode: 'The download failed (code {code})',
      errForbidden: 'YouTube blocked the download. The download engine was updated - please try again.',
      errBotCheck: 'YouTube is asking to confirm you are not a bot. Wait a few minutes and try again.',
      errUnavailable: 'This song is not available for download (private, removed or blocked in your region).',
      errNoJsRuntime: 'A JavaScript component required for YouTube downloads is missing. Please reinstall the latest version of the app.',
      errFfmpeg: 'Converting to MP3 failed. Make sure there is free disk space and try again.',
      errEngineMissing: 'The download engine is missing. Please reinstall the app.',
      errTimeout: 'The operation took too long. Check your internet connection and try again.',
      engineUpdating: 'Updating the download engine...',
      engineUpdateFailed: 'Could not update the download engine. Check your internet connection.',
      demoResult1: 'sample result',
      demoResult2: 'live version',
      demoResult3: 'vocal performance',
      demoChannel1: 'Sample channel',
      demoChannel2: 'Another channel',
      demoChannel3: 'Sample studio',
    },
    fr: {
      brandName: 'Musique Cachère',
      brandSub: 'Écoute pure · Texte uniquement · Sans vidéo ni images',
      heroTitle: 'Quelle chanson souhaitez-vous télécharger ?',
      searchPlaceholder: 'Rechercher une chanson, un artiste ou un album...',
      searchBtn: 'Rechercher',
      downloadsTitle: 'Centre de téléchargements',
      downloadsEmptySummary: "Aucun téléchargement pour l'instant. Dès que vous commencerez, tout apparaîtra ici.",
      downloadsEmptyHint: "Quand vous lancerez un téléchargement, vous verrez ici la progression en direct, l'annulation, l'ouverture du fichier et la reprise.",
      clearHistory: "Effacer l'historique",
      folderLabel: 'Dossier de téléchargement :',
      openFolder: 'Ouvrir le dossier',
      changeFolder: 'Changer de dossier',
      searching: 'Recherche...',
      noResults: 'Aucun résultat. Essayez une autre formulation.',
      resultsReady: '{count} résultats prêts à télécharger',
      searchFailed: 'La recherche a échoué. Vérifiez votre connexion Internet et réessayez.',
      download: 'Télécharger',
      downloadAgain: 'Retélécharger',
      tryAgain: 'Réessayer',
      redownload: 'Télécharger à nouveau',
      convertingBtn: 'Conversion...',
      preparing: 'Préparation du téléchargement',
      preparingDetail: 'Traitement de la chanson en cours',
      downloadingNow: 'Téléchargement en cours',
      percentDone: '{percent}% terminé',
      convertingLabel: 'Conversion en MP3',
      convertingDetail: 'Téléchargement terminé, conversion en cours',
      savedLabel: 'Enregistré avec succès',
      savedAt: 'Enregistré à {time}',
      fileReady: 'Le fichier est prêt à être ouvert',
      canceledLabel: 'Annulé',
      canceledAt: 'Annulé à {time}',
      downloadStopped: 'Le téléchargement a été interrompu',
      failedLabel: 'Échec',
      failedDetail: 'Le téléchargement a échoué. Vous pouvez réessayer.',
      readyLabel: 'Prêt',
      alreadySaved: 'Déjà enregistré',
      untitled: 'Sans titre',
      summaryActive: '{active} téléchargements en cours · {completed} fichiers déjà enregistrés',
      summaryProblems: '{problems} téléchargements nécessitent votre attention · réessayez en un clic',
      summaryCompleted: '{completed} fichiers récents prêts à ouvrir',
      cancel: 'Annuler',
      retry: 'Réessayer',
      showFile: 'Afficher le fichier',
      openDir: 'Ouvrir le dossier',
      errDownloadFailed: 'Le téléchargement a échoué. Réessayez.',
      errCanceled: 'Le téléchargement a été annulé',
      errAlreadyDownloading: 'Cette chanson est déjà en cours de téléchargement',
      errInvalidId: 'Identifiant de chanson invalide',
      errStopped: 'Le téléchargement a été arrêté ({signal})',
      errFailedCode: 'Le téléchargement a échoué (code {code})',
      errForbidden: 'YouTube a bloqué le téléchargement. Le moteur a été mis à jour - réessayez.',
      errBotCheck: "YouTube demande de confirmer que vous n'êtes pas un robot. Attendez quelques minutes puis réessayez.",
      errUnavailable: "Cette chanson n'est pas disponible au téléchargement (privée, supprimée ou bloquée dans votre région).",
      errNoJsRuntime: "Un composant JavaScript requis pour les téléchargements YouTube est introuvable. Réinstallez la dernière version de l'application.",
      errFfmpeg: "La conversion en MP3 a échoué. Vérifiez l'espace disque disponible et réessayez.",
      errEngineMissing: "Le moteur de téléchargement est introuvable. Réinstallez l'application.",
      errTimeout: "L'opération a pris trop de temps. Vérifiez votre connexion Internet et réessayez.",
      engineUpdating: 'Mise à jour du moteur de téléchargement...',
      engineUpdateFailed: 'Impossible de mettre à jour le moteur de téléchargement. Vérifiez votre connexion Internet.',
      demoResult1: 'résultat de démonstration',
      demoResult2: 'version live',
      demoResult3: 'version vocale',
      demoChannel1: 'Chaîne de démonstration',
      demoChannel2: 'Autre chaîne',
      demoChannel3: 'Studio de démonstration',
    },
  };

  const LANGUAGES = [
    { code: 'he', label: 'עברית' },
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'Français' },
  ];

  const RTL_LANGUAGES = new Set(['he']);
  const LOCALES = { he: 'he-IL', en: 'en-US', fr: 'fr-FR' };
  const STORAGE_KEY = 'appLanguage';

  let currentLang = 'he';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && TRANSLATIONS[saved]) currentLang = saved;
  } catch {
    // localStorage לא זמין - נשארים בברירת המחדל
  }

  function applyDocumentLanguage() {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = RTL_LANGUAGES.has(currentLang) ? 'rtl' : 'ltr';
  }

  function t(key, params) {
    const table = TRANSLATIONS[currentLang] || TRANSLATIONS.he;
    let text = table[key] ?? TRANSLATIONS.he[key] ?? key;
    if (params) {
      for (const [name, value] of Object.entries(params)) {
        text = text.replaceAll(`{${name}}`, String(value));
      }
    }
    return text;
  }

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    if (!TRANSLATIONS[lang] || lang === currentLang) return;
    currentLang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // אין אחסון - השפה תישמר רק להפעלה הנוכחית
    }
    applyDocumentLanguage();
    document.dispatchEvent(new CustomEvent('app-language-changed', { detail: { lang } }));
  }

  function locale() {
    return LOCALES[currentLang] || LOCALES.he;
  }

  applyDocumentLanguage();

  window.i18n = { t, getLang, setLang, locale, languages: LANGUAGES };
})();
