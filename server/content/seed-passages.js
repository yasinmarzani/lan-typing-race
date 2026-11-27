"use strict";

/*
 * Verified open-licensed passage sources and initial bilingual seed corpus.
 * Every seed passage below is original CC0 1.0 Public Domain educational/conversational prose
 * written specifically for LAN Typing Race, covering all 9 required categories in both
 * English and Persian (including authentic Persian ZWNJ half-spaces, Persian punctuation, and numerals).
 *
 * External dataset importers in server/content/importer.js also support live ingestion from:
 * - Wikimedia REST API (en.wikipedia.org / fa.wikipedia.org) under CC BY-SA 4.0
 * - Tatoeba Project sentence exports (tatoeba.org) under CC BY 2.0 FR
 */

const PASSAGE_SOURCES = [
  {
    id: "racer-cc0",
    name: "LAN Typing Race Original Bilingual Corpus",
    license: "CC0 1.0 Universal (Public Domain Dedication)",
    license_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    attribution_text: "LAN Typing Race Contributors (CC0 1.0)",
    source_url: "https://github.com/amirhjhakim/retro-lan-typing-race",
    language_coverage: "en, fa",
    notes: "Original curated passages crafted for accurate bilingual typing practice across 9 topics."
  },
  {
    id: "wikipedia-en",
    name: "Wikipedia (English Edition)",
    license: "CC BY-SA 4.0",
    license_url: "https://creativecommons.org/licenses/by-sa/4.0/",
    attribution_text: "Wikipedia contributors (CC BY-SA 4.0)",
    source_url: "https://en.wikipedia.org/",
    language_coverage: "en",
    notes: "Article lead summaries imported via the Wikimedia REST API with direct article attribution URLs."
  },
  {
    id: "wikipedia-fa",
    name: "Wikipedia (Persian Edition - ویکی‌پدیای فارسی)",
    license: "CC BY-SA 4.0",
    license_url: "https://creativecommons.org/licenses/by-sa/4.0/",
    attribution_text: "مشارکت‌کنندگان ویکی‌پدیای فارسی (CC BY-SA 4.0)",
    source_url: "https://fa.wikipedia.org/",
    language_coverage: "fa",
    notes: "Persian article lead summaries imported via Wikimedia REST API, NFC-normalized with ZWNJ preserved."
  },
  {
    id: "tatoeba",
    name: "Tatoeba Multilingual Sentence Corpus",
    license: "CC BY 2.0 FR",
    license_url: "https://creativecommons.org/licenses/by/2.0/fr/",
    attribution_text: "Tatoeba Project contributors (CC BY 2.0 FR)",
    source_url: "https://tatoeba.org/en/downloads",
    language_coverage: "en, fa",
    notes: "Community-contributed everyday sentences grouped into typing passages; requires contributor attribution."
  }
];

const SEED_PASSAGES = [
  // ===================== ENGLISH PASSAGES (18 across 9 topics) =====================
  {
    language: "en",
    topic: "science",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Light travels at nearly three hundred thousand kilometers every second in empty space. Sunlight takes about eight minutes to reach Earth, bringing warmth that drives weather, ocean currents, and plant growth across our planet."
  },
  {
    language: "en",
    topic: "science",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Photosynthesis converts solar photons into chemical energy inside microscopic chloroplasts. By combining carbon dioxide and water into glucose while releasing oxygen, photosynthetic organisms sustain nearly every food web on Earth and regulate atmospheric balance over geological timescales."
  },
  {
    language: "en",
    topic: "technology",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Local area networks connect computers inside a home, office, or school lab using Ethernet cables or wireless routers. Because packets travel only a few meters, local multiplayer games respond almost instantly with very low latency."
  },
  {
    language: "en",
    topic: "technology",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Modern microprocessors pack billions of tiny transistors onto a single silicon wafer. Careful thermal design, branch prediction, and layered memory caches allow engineers to execute millions of instructions in the blink of an eye."
  },
  {
    language: "en",
    topic: "programming",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Clean software begins with clear boundaries and simple data structures. When every function has one honest job and automated tests verify edge cases, changing code months later feels calm and predictable instead of risky."
  },
  {
    language: "en",
    topic: "programming",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "In authoritative multiplayer architecture, the server validates every state transition rather than trusting client-reported scores. Sequence numbers, deterministic clocks, and graceful reconnection tokens ensure fair rankings even when wireless connections briefly drop."
  },
  {
    language: "en",
    topic: "philosophy",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Curiosity asks why things are the way they are, while wisdom asks how they ought to be. Across centuries, thinkers have debated whether knowledge grows primarily from careful observation, logical reasoning, or lived human experience."
  },
  {
    language: "en",
    topic: "philosophy",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Socratic dialogue treats uncertainty not as a weakness, but as the starting point of genuine inquiry. By testing assumptions through patient questions and counterexamples, participants uncover contradictions and move closer to coherent principles."
  },
  {
    language: "en",
    topic: "literature",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "A great story invites the reader through an open door into another voice and another era. Even a short paragraph can carry the rhythm of rain on a quiet street or the suspense of a train leaving a foggy station."
  },
  {
    language: "en",
    topic: "literature",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Classical Persian poetry shaped world literature through intricate metaphors, musical meter, and reflections on friendship and impermanence. Translators still marvel at how a single couplet can hold both everyday warmth and timeless depth."
  },
  {
    language: "en",
    topic: "history",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Caravans crossing the Silk Road carried far more than silk, spices, and porcelain. Scholars, artisans, and travelers exchanged astronomical charts, papermaking techniques, architectural styles, and stories between East Asia, Persia, and the Mediterranean."
  },
  {
    language: "en",
    topic: "history",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "The invention of movable type in the fifteenth century dramatically lowered the cost of reproducing books. Within decades, printing workshops spread across dozens of cities, accelerating scientific correspondence, vernacular literacy, and public debate."
  },
  {
    language: "en",
    topic: "psychology",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Touch typing relies on procedural memory built through steady, accurate repetition. Focusing on precision before pushing for speed trains the fingers to move in smooth sequences, reducing hesitation and mental fatigue during long sessions."
  },
  {
    language: "en",
    topic: "psychology",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Cognitive scientists describe flow as a state of deep absorption where skill meets an engaging challenge. Immediate feedback, clear goals, and minimal distractions help people stay immersed while steadily improving complex motor and analytical abilities."
  },
  {
    language: "en",
    topic: "general",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Good habits grow from small daily choices repeated with patience. Reading twenty pages every evening, stretching between work sessions, and keeping a tidy desk add up to remarkable progress over the course of a year."
  },
  {
    language: "en",
    topic: "general",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Mountain weather can shift from bright sunshine to thick mist in less than an hour. Experienced hikers pack extra layers, check trail markers carefully, and carry enough water even when the morning sky looks completely clear."
  },
  {
    language: "en",
    topic: "conversation",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Are you ready for another round before dinner? I just plugged in my mechanical keyboard and warmed up my hands. Send me the room code as soon as everyone joins the lobby, and let us see who breaks eighty words per minute tonight."
  },
  {
    language: "en",
    topic: "conversation",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "Thanks for bringing fresh tea to the study room. That last race was so close that we finished less than half a second apart. Next time we should switch to Persian mode and test how fast we can type with half-spaces."
  },

  // ===================== PERSIAN PASSAGES (18 across 9 topics) =====================
  {
    language: "fa",
    topic: "science",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "نور در خلأ با سرعتی نزدیک به سیصد هزار کیلومتر در ثانیه حرکت می‌کند. پرتوهای خورشید حدود هشت دقیقه طول می‌کشد تا به زمین برسند و گرمای لازم برای زندگی گیاهان و جانوران را فراهم کنند."
  },
  {
    language: "fa",
    topic: "science",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "در فرآیند فتوسنتز، گیاهان با جذب انرژی نورانی، دی‌اکسید کربن و آب را به مواد قندی تبدیل می‌کنند و اکسیژن آزاد می‌سازند. این واکنش زیستی پایهٔ اصلی زنجیره‌های غذایی در خشکی و اقیانوس‌ها به شمار می‌رود."
  },
  {
    language: "fa",
    topic: "technology",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "شبکه‌های محلی به رایانه‌های داخل یک خانه، دفتر کار یا آزمایشگاه اجازه می‌دهند بدون نیاز به اینترنت با یکدیگر ارتباط برقرار کنند. به همین دلیل بازی‌های چندنفرهٔ محلی با تأخیر بسیار کم و سرعت بالا اجرا می‌شوند."
  },
  {
    language: "fa",
    topic: "technology",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "پردازنده‌های امروزی میلیاردها ترانزیستور بسیار ریز را روی یک تراشهٔ سیلیکونی جای می‌دهند. طراحی دقیق حافظه‌های نهان و مدیریت هوشمند گرما باعث می‌شود میلیون‌ها دستورالعمل در کسری از ثانیه پردازش شوند."
  },
  {
    language: "fa",
    topic: "programming",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "برنامه‌نویسی تمیز با انتخاب نام‌های روشن و ساختارهای ساده آغاز می‌شود. وقتی هر تابع وظیفهٔ مشخصی دارد و آزمون‌های خودکار حالت‌های مرزی را بررسی می‌کنند، نگهداری و توسعهٔ نرم‌افزار بسیار مطمئن‌تر می‌شود."
  },
  {
    language: "fa",
    topic: "programming",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "در معماری سرورمحور برای بازی‌های چندنفره، سرور تمام ورودی‌های بازیکنان را بررسی می‌کند و هرگز به امتیازهای ارسالی از مرورگر اعتماد نمی‌کند. استفاده از شمارهٔ توالی و توکن اتصال مجدد، رقابت عادلانه و پایداری شبکه را تضمین می‌کند."
  },
  {
    language: "fa",
    topic: "philosophy",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "کنجکاوی از ما می‌پرسد جهان چگونه کار می‌کند، و خرد از ما می‌خواهد بیندیشیم چگونه باید زیست. فیلسوفان در طول تاریخ دربارهٔ نسبت میان تجربه، استدلال منطقی و مسئولیت اخلاقی انسان گفت‌وگو کرده‌اند."
  },
  {
    language: "fa",
    topic: "philosophy",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "روش گفت‌وگوی سقراطی پرسشگری را نه نشانهٔ ناتوانی، بلکه سرآغاز شناخت عمیق می‌داند. زمانی که پیش‌فرض‌های خود را با پرسش‌های دقیق و مثال‌های نقض می‌سنجیم، به درک شفاف‌تر و منسجم‌تری از مفاهیم می‌رسیم."
  },
  {
    language: "fa",
    topic: "literature",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "ادبیات فارسی گنجینه‌ای غنی از داستان‌ها، غزل‌ها و ضرب‌المثل‌های ماندگار است. خواندن کتاب‌های خوب دایرهٔ واژگان ما را گسترده‌تر می‌کند و نگاهمان را نسبت به زندگی و احساسات دیگران عمیق‌تر می‌سازد."
  },
  {
    language: "fa",
    topic: "literature",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "شاعران بزرگ ایرانی با بهره‌گیری از استعاره‌های دقیق و آهنگ دلنشین واژه‌ها، مفاهیمی مانند دوستی، امید و گذر زمان را جاودانه کرده‌اند. هنوز هم پس از قرن‌ها، بسیاری از این بیت‌ها در گفت‌وگوهای روزمرهٔ مردم زنده هستند."
  },
  {
    language: "fa",
    topic: "history",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "کاروان‌هایی که از جادهٔ ابریشم عبور می‌کردند تنها کالاهایی مانند ابریشم و ادویه را جابه‌جا نمی‌کردند؛ بلکه دانشمندان و هنرمندان نیز نقشه‌های نجومی، فن کاغذسازی و داستان‌های سرزمین‌های دور را با یکدیگر مبادله می‌کردند."
  },
  {
    language: "fa",
    topic: "history",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "در سده‌های میانی، کتابخانه‌ها و رصدخانه‌های بزرگ در شهرهایی مانند نیشابور، ری، مراغه و اصفهان محل گردهمایی ریاضی‌دانان و پزشکان برجسته بود. ترجمه و نگارش رساله‌های علمی در این مراکز نقش مهمی در پیشرفت دانش جهانی داشت."
  },
  {
    language: "fa",
    topic: "psychology",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "تایپ ده‌انگشتی بر پایهٔ حافظهٔ حرکتی و تمرین پیوسته شکل می‌گیرد. تمرکز بر دقت در آغاز مسیر، از شکل‌گیری عادت‌های اشتباه جلوگیری می‌کند و به‌تدریج سرعت نوشتن را بدون افزایش خطا بالا می‌برد."
  },
  {
    language: "fa",
    topic: "psychology",
    difficulty: "hard",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "روان‌شناسان حالت غرقگی را تجربه‌ای می‌دانند که در آن مهارت فرد با دشواری کار هماهنگ می‌شود. وجود هدف‌های روشن، بازخورد فوری و پرهیز از عوامل حواس‌پرتی به ذهن کمک می‌کند تمرکز پایدار و عمیقی را تجربه کند."
  },
  {
    language: "fa",
    topic: "general",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "عادت‌های خوب از گام‌های کوچک و روزانه ساخته می‌شوند. مطالعهٔ بیست دقیقه در شب، نوشیدن آب کافی و استراحت کوتاه میان کارهای طولانی می‌تواند کیفیت یادگیری و آرامش روزانهٔ ما را به‌طور چشمگیری بهتر کند."
  },
  {
    language: "fa",
    topic: "general",
    difficulty: "medium",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "آب‌وهوای کوهستان می‌تواند در کمتر از یک ساعت از آفتاب درخشان به مه غلیظ تغییر کند. کوهنوردان باتجربه همیشه لباس گرم اضافه، نقشهٔ مسیر و آب کافی همراه دارند، حتی وقتی آسمان صبح کاملاً صاف به نظر می‌رسد."
  },
  {
    language: "fa",
    topic: "conversation",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "آماده‌ای قبل از شام یک دست دیگر مسابقه بدهیم؟ من همین الان صفحه‌کلیدم را وصل کردم و انگشت‌هایم گرم شده است. تا بچه‌ها وارد اتاق شدند کد اتاق را بفرست تا ببینیم امشب چه کسی رکورد جدیدی ثبت می‌کند."
  },
  {
    language: "fa",
    topic: "conversation",
    difficulty: "easy",
    source_id: "racer-cc0",
    author: "LAN Typing Race Contributors",
    attribution_url: "https://creativecommons.org/publicdomain/zero/1.0/",
    text: "ممنون که چای تازه آوردی! مسابقهٔ قبلی آن‌قدر نزدیک بود که با اختلاف کمتر از نیم ثانیه تمام شد. دور بعدی بیایید متن فارسی را امتحان کنیم و ببینیم با نیم‌فاصله‌ها چقدر دقیق می‌توانیم تایپ کنیم."
  }
];

const SEED_ACHIEVEMENTS = [
  {
    code: "first_race",
    title_en: "First Finish Line",
    title_fa: "اولین خط پایان",
    description_en: "Complete your first typing race.",
    description_fa: "اولین مسابقه تایپ خود را به پایان برسانید.",
    icon: "flag",
    xp_reward: 50
  },
  {
    code: "speed_60",
    title_en: "Highway Cruiser",
    title_fa: "سرعت بزرگراه",
    description_en: "Finish a race at 60 WPM or faster.",
    description_fa: "مسابقه‌ای را با سرعت ۶۰ کلمه در دقیقه یا بیشتر تمام کنید.",
    icon: "bolt",
    xp_reward: 100
  },
  {
    code: "speed_90",
    title_en: "Turbo Typist",
    title_fa: "تایپیست توربو",
    description_en: "Finish a race at 90 WPM or faster.",
    description_fa: "مسابقه‌ای را با سرعت ۹۰ کلمه در دقیقه یا بیشتر تمام کنید.",
    icon: "flame",
    xp_reward: 200
  },
  {
    code: "perfectionist",
    title_en: "Zero Mistakes",
    title_fa: "بی‌نقص",
    description_en: "Finish a race with 100% accuracy.",
    description_fa: "مسابقه‌ای را با دقت ۱۰۰ درصد به پایان برسانید.",
    icon: "star",
    xp_reward: 150
  },
  {
    code: "bilingual_racer",
    title_en: "Bilingual Champion",
    title_fa: "قهرمان دوزبانه",
    description_en: "Complete races in both Persian and English.",
    description_fa: "در هر دو زبان فارسی و انگلیسی مسابقه را کامل کنید.",
    icon: "globe",
    xp_reward: 120
  },
  {
    code: "multiplayer_win",
    title_en: "LAN Victor",
    title_fa: "برندهٔ شبکه",
    description_en: "Win a multiplayer race against at least one opponent.",
    description_fa: "در یک مسابقه چندنفره مقابل دست‌کم یک حریف پیروز شوید.",
    icon: "trophy",
    xp_reward: 150
  },
  {
    code: "streak_3",
    title_en: "Hot Streak",
    title_fa: "روند پیوسته",
    description_en: "Maintain a 3-day typing streak.",
    description_fa: "۳ روز پیاپی در مسابقات شرکت کنید.",
    icon: "streak",
    xp_reward: 120
  },
  {
    code: "veteran_10",
    title_en: "Keyboard Veteran",
    title_fa: "کهنه‌کار صفحه‌کلید",
    description_en: "Complete 10 typing races.",
    description_fa: "۱۰ مسابقه تایپ را به پایان برسانید.",
    icon: "medal",
    xp_reward: 200
  }
];

module.exports = {
  PASSAGE_SOURCES,
  SEED_PASSAGES,
  SEED_ACHIEVEMENTS
};
