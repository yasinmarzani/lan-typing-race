/*
 * I18n: Complete bilingual UI localization (English LTR & Persian RTL).
 * Interface language is independent of the selected race passage language.
 */
(function (root) {
  "use strict";

  const DICT = {
    en: {
      appTitle: "LAN Typing Race",
      appSubtitle: "Bilingual Multiplayer Typing Competition",
      menuRace: "Race",
      menuRoom: "Room",
      menuCompete: "Compete",
      menuOptions: "Options",
      menuHelp: "Help",
      mSolo: "Solo Practice",
      mTimeTrial: "Time Trial (15/30/60/120s)",
      mDaily: "Daily Challenge",
      mQuickMatch: "Quick Public Match",
      mCustom: "Custom Passage",
      mRematch: "Rematch",
      mHistory: "Race History",
      mCreateRoom: "Create Room",
      mJoinRoom: "Join Room by Code",
      mBrowseRooms: "Browse Public Rooms",
      mCopyInvite: "Copy Invite Link",
      mRoomInfo: "Room Information & LAN IP",
      mLeaveRoom: "Leave Room",
      mLeaderboards: "Leaderboards",
      mProfile: "Player Profile & Achievements",
      mH2H: "Head-to-Head Challenge",
      mPlayerName: "Change Player Name",
      mUiLang: "Interface Language: فارسی",
      mThemeToggle: "Toggle Dark Retro Theme",
      mSoundToggle: "Sound Effects",
      mPreferences: "Typing Preferences",
      mHowToPlay: "How to Play",
      mPersianGuide: "Persian Typing & Half-Space Guide",
      mLanGuide: "LAN Multiplayer Setup",
      mLicenses: "Dataset Licenses & Attribution",
      mAbout: "About",

      // Lobby & Modes
      lobbyTitle: "Race Center — Lobby & Modes",
      playerNameLabel: "Racer Name",
      playerLevel: "Lvl",
      modeMultiplayer: "Multiplayer Room",
      modeQuickMatch: "Public Matchmaking",
      modeSolo: "Solo Practice",
      modeTimeTrial: "Time Trial",
      modeDaily: "Daily Challenge",
      modeCustom: "Custom Passage",
      modeH2H: "Head-to-Head (1v1)",

      // Room settings
      roomNameLabel: "Room Name (optional)",
      roomVisibility: "Visibility",
      visPublic: "Public (Listed)",
      visPrivate: "Private (Invite Only)",
      raceLanguage: "Race Text Language",
      langEn: "English (LTR)",
      langFa: "فارسی/Persian (RTL)",
      topicLabel: "Topic",
      difficultyLabel: "Difficulty",
      lengthLabel: "Passage Length",
      durationLabel: "Duration",
      maxPlayersLabel: "Max Players",
      allowSpectatorsLabel: "Allow Spectators",
      caseSensitiveLabel: "Case Sensitive (EN)",
      normalizeNumeralsLabel: "Accept Persian & ASCII Digits",
      customTextLabel: "Custom Passage Text (min 15 chars)",
      customTextPlaceholder: "Paste or type any English or Persian text here...",

      // Topics & Difficulties
      topic_any: "Any Topic",
      topic_science: "Science",
      topic_technology: "Technology",
      topic_programming: "Programming",
      topic_philosophy: "Philosophy",
      topic_literature: "Literature",
      topic_history: "History",
      topic_psychology: "Psychology",
      topic_general: "General Knowledge",
      topic_conversation: "Everyday Conversation",
      topic_custom: "Custom",

      diff_any: "Any Difficulty",
      diff_easy: "Easy",
      diff_medium: "Medium",
      diff_hard: "Hard",

      len_any: "Any Length",
      len_short: "Short",
      len_medium: "Medium",
      len_long: "Long",

      dur_0: "Full Passage",
      dur_15: "15 seconds",
      dur_30: "30 seconds",
      dur_60: "60 seconds",
      dur_120: "120 seconds",

      // Buttons
      btnCreateAndEnter: "Create Room",
      btnStartSolo: "Start Solo Race",
      btnStartTimeTrial: "Start Time Trial",
      btnStartDaily: "Play Daily Challenge",
      btnStartCustom: "Start Custom Race",
      btnFindMatch: "Find Public Match",
      btnCreateH2H: "Create 1v1 Challenge",
      btnJoinCode: "Join",
      btnSpectate: "Watch",
      btnBrowseRooms: "Public Rooms",
      btnLeaderboards: "Leaderboards",
      btnProfile: "Profile",
      btnLanInfo: "LAN Info",
      btnReady: "Ready",
      btnNotReady: "Not Ready",
      btnStartRace: "Start Race",
      btnRematch: "Rematch",
      btnCopyInvite: "Copy Invite",
      btnLeaveRoom: "Leave Room",
      btnClose: "Close",
      btnSave: "Save",

      // Join panel
      joinByCodeTitle: "Join Friend's Room",
      roomCodePlaceholder: "6-char code",

      // Race HUD
      timeStartsIn: "Race starts in",
      timeElapsed: "Elapsed time",
      timeLeft: "Time left",
      labelSpeed: "Speed",
      labelRawSpeed: "Raw / CPM",
      labelAccuracy: "Accuracy",
      labelRacers: "Race Track",
      labelTypeBelow: "Type the text below",
      hintWaitingHost: "Press Ready, then Start Race when everyone is ready.",
      hintWaitingGuest: "Press Ready and wait for the host to start.",
      hintCountdown: "Hands on keyboard — get ready...",
      hintRacingEn: "Type accurately. Backspace or Ctrl+Backspace fixes mistakes.",
      hintRacingFa: "Type accurately. Press Shift+Space for Persian half-space (ZWNJ).",
      bestWpmShort: "Best",
      hintSpectating: "Spectator mode — watching live race progress.",
      hintFinished: "Race complete! Review results or start a rematch.",
      statusConnected: "Connected",
      statusDisconnected: "Reconnecting...",
      statusPlayers: "players",
      statusSpectators: "watching",
      copiedInvite: "Invite link copied to clipboard!",
      hostTag: "Host",
      youTag: "You",
      readyTag: "Ready",
      offlineTag: "Reconnecting",
      finishedTag: "Finished",
      zwnjTip: "Half-space (Shift+Space)",

      // Results
      resultsTitle: "Race Results",
      colRank: "#",
      colPlayer: "Racer",
      colWpm: "WPM",
      colRawWpm: "Raw",
      colCpm: "CPM",
      colAccuracy: "Acc",
      colErrors: "Errors",
      colConsistency: "Consist.",
      colTime: "Time",
      colRewards: "XP / Elo",
      attributionLabel: "Source & License:",
      newAchievementsTitle: "Achievements Unlocked!",

      // Modals
      roomsBrowserTitle: "Public Rooms",
      noPublicRooms: "No public rooms open right now. Create one or click Public Matchmaking!",
      leaderboardsTitle: "Leaderboards",
      scopeGlobal: "All-Time",
      scopeDaily: "Daily",
      scopeWeekly: "Weekly",
      filterAllLangs: "All Languages",
      noLeaderboardData: "No finished races recorded yet for this filter. Complete a race to claim #1!",
      profileTitle: "Racer Profile & Statistics",
      statRaces: "Races",
      statWins: "Wins",
      statBestWpm: "Best WPM",
      statAvgAcc: "Avg Accuracy",
      statElo: "Elo Rating",
      statStreak: "Day Streak",
      maxLabel: "Max",
      winShort: "W",
      lossShort: "L",
      filterAllModes: "All Modes",
      statXp: "XP / Level",
      achievementsHeading: "Achievements",
      recentRacesHeading: "Recent Races",
      h2hHeading: "Head-to-Head Record",
      noHistory: "No races completed yet.",
      lanModalTitle: "LAN & Network Connection Info",
      lanModalDesc: "Share one of these local network addresses with friends connected to the same Wi-Fi or Ethernet router:",
      lanNoteInternet: "For players outside your local network, deploy this Node.js server to a public host with WebSocket support."
    },
    fa: {
      appTitle: "مسابقه تایپ شبکه محلی",
      appSubtitle: "پلتفرم دوزبانه رقابت تایپ چندنفره",
      menuRace: "مسابقه",
      menuRoom: "اتاق",
      menuCompete: "رقابت",
      menuOptions: "تنظیمات",
      menuHelp: "راهنما",
      mSolo: "تمرین انفرادی",
      mTimeTrial: "مسابقه زمان‌دار (۱۵/۳۰/۶۰/۱۲۰ ثانیه)",
      mDaily: "چالش روزانه",
      mQuickMatch: "مسابقه عمومی سریع",
      mCustom: "متن دلخواه",
      mRematch: "مسابقه مجدد",
      mHistory: "تاریخچه مسابقات",
      mCreateRoom: "ساخت اتاق جدید",
      mJoinRoom: "ورود با کد اتاق",
      mBrowseRooms: "مرور اتاق‌های عمومی",
      mCopyInvite: "کپی لینک دعوت",
      mRoomInfo: "اطلاعات اتاق و آی‌پی شبکه",
      mLeaveRoom: "خروج از اتاق",
      mLeaderboards: "جدول رده‌بندی",
      mProfile: "پروفایل و دستاوردها",
      mH2H: "دوئل دونفره (۱ به ۱)",
      mPlayerName: "تغییر نام بازیکن",
      mUiLang: "Interface Language: English",
      mThemeToggle: "تغییر پوسته تیره/کلاسیک",
      mSoundToggle: "صدای کلیدها",
      mPreferences: "تنظیمات تایپ",
      mHowToPlay: "آموزش بازی",
      mPersianGuide: "راهنمای تایپ فارسی و نیم‌فاصله",
      mLanGuide: "راه‌اندازی بازی در شبکه محلی (LAN)",
      mLicenses: "منابع متن و مجوزها",
      mAbout: "درباره برنامه",

      // Lobby & Modes
      lobbyTitle: "مرکز مسابقه — لابی و حالت‌های بازی",
      playerNameLabel: "نام بازیکن",
      playerLevel: "سطح",
      modeMultiplayer: "اتاق چندنفره",
      modeQuickMatch: "مسابقه عمومی سریع",
      modeSolo: "تمرین انفرادی",
      modeTimeTrial: "زمان‌دار",
      modeDaily: "چالش روزانه",
      modeCustom: "متن دلخواه",
      modeH2H: "دوئل ۱ به ۱",

      // Room settings
      roomNameLabel: "نام اتاق (اختیاری)",
      roomVisibility: "نوع اتاق",
      visPublic: "عمومی (قابل مشاهده)",
      visPrivate: "خصوصی (فقط با کد دعوت)",
      raceLanguage: "زبان متن مسابقه",
      langEn: "انگلیسی (English - LTR)",
      langFa: "فارسی (Persian - RTL)",
      topicLabel: "موضوع",
      difficultyLabel: "سختی",
      lengthLabel: "طول متن",
      durationLabel: "مدت زمان",
      maxPlayersLabel: "ظرفیت بازیکنان",
      allowSpectatorsLabel: "اجازه ورود تماشاگران",
      caseSensitiveLabel: "حساسیت به حروف بزرگ (EN)",
      normalizeNumeralsLabel: "پذیرش اعداد فارسی و انگلیسی",
      customTextLabel: "متن دلخواه مسابقه (حداقل ۱۵ نویسه)",
      customTextPlaceholder: "متن فارسی یا انگلیسی دلخواه خود را اینجا وارد کنید...",

      // Topics & Difficulties
      topic_any: "همه موضوعات",
      topic_science: "علوم پایه",
      topic_technology: "فناوری",
      topic_programming: "برنامه‌نویسی",
      topic_philosophy: "فلسفه",
      topic_literature: "ادبیات",
      topic_history: "تاریخ",
      topic_psychology: "روان‌شناسی",
      topic_general: "دانش عمومی",
      topic_conversation: "گفت‌وگوی روزمره",
      topic_custom: "دلخواه",

      diff_any: "همه سطوح",
      diff_easy: "آسان",
      diff_medium: "متوسط",
      diff_hard: "سخت",

      len_any: "هر اندازه",
      len_short: "کوتاه",
      len_medium: "متوسط",
      len_long: "بلند",

      dur_0: "متن کامل",
      dur_15: "۱۵ ثانیه",
      dur_30: "۳۰ ثانیه",
      dur_60: "۶۰ ثانیه",
      dur_120: "۱۲۰ ثانیه",

      // Buttons
      btnCreateAndEnter: "ساخت اتاق",
      btnStartSolo: "شروع تمرین انفرادی",
      btnStartTimeTrial: "شروع مسابقه زمان‌دار",
      btnStartDaily: "شروع چالش روزانه",
      btnStartCustom: "شروع با متن دلخواه",
      btnFindMatch: "یافتن مسابقه عمومی",
      btnCreateH2H: "ساخت دوئل ۱ به ۱",
      btnJoinCode: "ورود",
      btnSpectate: "تماشا",
      btnBrowseRooms: "اتاق‌های عمومی",
      btnLeaderboards: "رده‌بندی",
      btnProfile: "پروفایل",
      btnLanInfo: "شبکه محلی",
      btnReady: "آماده‌ام",
      btnNotReady: "لغو آمادگی",
      btnStartRace: "شروع مسابقه",
      btnRematch: "دور مجدد",
      btnCopyInvite: "کپی دعوت‌نامه",
      btnLeaveRoom: "خروج از اتاق",
      btnClose: "بستن",
      btnSave: "ذخیره",

      // Join panel
      joinByCodeTitle: "ورود به اتاق دوستان",
      roomCodePlaceholder: "کد ۶ رقمی اتاق",

      // Race HUD
      timeStartsIn: "شروع مسابقه در",
      timeElapsed: "زمان سپری‌شده",
      timeLeft: "زمان باقی‌مانده",
      labelSpeed: "سرعت",
      labelRawSpeed: "سرعت خام / CPM",
      labelAccuracy: "دقت",
      labelRacers: "پیست مسابقه",
      labelTypeBelow: "متن زیر را تایپ کنید",
      hintWaitingHost: "دکمه «آماده‌ام» را بزنید و پس از آماده شدن همه، مسابقه را شروع کنید.",
      hintWaitingGuest: "دکمه «آماده‌ام» را بزنید و منتظر شروع میزبان بمانید.",
      hintCountdown: "دست‌ها روی صفحه‌کلید — آماده باشید...",
      hintRacingEn: "دقیق تایپ کنید. کلید Backspace و Ctrl+Backspace خطا را اصلاح می‌کند.",
      hintRacingFa: "دقیق تایپ کنید. برای نیم‌فاصله (ZWNJ) از کلید Shift+Space استفاده کنید.",
      bestWpmShort: "رکورد",
      hintSpectating: "حالت تماشاگر — در حال مشاهدهٔ زندهٔ مسابقه.",
      hintFinished: "مسابقه پایان یافت! نتایج را بررسی کنید یا دور جدیدی شروع کنید.",
      statusConnected: "متصل",
      statusDisconnected: "در حال اتصال مجدد...",
      statusPlayers: "بازیکن",
      statusSpectators: "تماشاگر",
      copiedInvite: "لینک دعوت در کلیپ‌بورد کپی شد!",
      hostTag: "میزبان",
      youTag: "شما",
      readyTag: "آماده",
      offlineTag: "قطع موقت",
      finishedTag: "پایان",
      zwnjTip: "نیم‌فاصله (Shift+Space)",

      // Results
      resultsTitle: "نتایج مسابقه",
      colRank: "رتبه",
      colPlayer: "بازیکن",
      colWpm: "WPM",
      colRawWpm: "خام",
      colCpm: "CPM",
      colAccuracy: "دقت",
      colErrors: "خطا",
      colConsistency: "ثبات",
      colTime: "زمان",
      colRewards: "امتیاز / Elo",
      attributionLabel: "منبع و مجوز متن:",
      newAchievementsTitle: "دستاورد جدید باز شد!",

      // Modals
      roomsBrowserTitle: "اتاق‌های عمومی فعال",
      noPublicRooms: "در حال حاضر اتاق عمومی فعالی وجود ندارد. یک اتاق بسازید یا مسابقه عمومی سریع را بزنید!",
      leaderboardsTitle: "جدول رده‌بندی",
      scopeGlobal: "کل زمان‌ها",
      scopeDaily: "امروز",
      scopeWeekly: "هفته اخیر",
      filterAllLangs: "همه زبان‌ها",
      noLeaderboardData: "هنوز مسابقه‌ای برای این فیلتر ثبت نشده است. اولین رکورد را ثبت کنید!",
      profileTitle: "پروفایل و آمار بازیکن",
      statRaces: "مسابقات",
      statWins: "پیروزی‌ها",
      statBestWpm: "بهترین WPM",
      statAvgAcc: "میانگین دقت",
      statElo: "رتبه Elo",
      statStreak: "روزهای پیاپی",
      maxLabel: "حداکثر",
      winShort: "برد",
      lossShort: "باخت",
      filterAllModes: "همه حالت‌ها",
      statXp: "امتیاز / سطح",
      achievementsHeading: "دستاوردها",
      recentRacesHeading: "مسابقات اخیر",
      h2hHeading: "آمار رو‌در‌رو",
      noHistory: "هنوز مسابقه‌ای کامل نشده است.",
      lanModalTitle: "اطلاعات اتصال شبکه محلی (LAN)",
      lanModalDesc: "یکی از آدرس‌های زیر را برای دوستانتان در همان شبکه Wi-Fi یا LAN بفرستید:",
      lanNoteInternet: "برای بازی از طریق اینترنت عمومی، سرور را روی یک هاست با پشتیبانی WebSocket اجرا کنید."
    }
  };

  let currentLang = "en";
  const listeners = [];

  function t(key) {
    const table = DICT[currentLang] || DICT.en;
    return table[key] !== undefined ? table[key] : (DICT.en[key] || key);
  }

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    currentLang = lang === "fa" ? "fa" : "en";
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "fa" ? "rtl" : "ltr";
    document.body.dataset.uiLang = currentLang;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (k) el.textContent = t(k);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const k = el.getAttribute("data-i18n-placeholder");
      if (k) el.placeholder = t(k);
    });

    listeners.forEach((fn) => fn(currentLang));
  }

  function onChange(fn) {
    listeners.push(fn);
  }

  root.I18n = { t, getLang, setLang, onChange, DICT };
})(window);
