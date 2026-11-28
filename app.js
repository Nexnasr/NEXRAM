/* ==========================================================================
   NEXRAM — private rooms for friends
   Vanilla ES2020. Supabase: Postgres, Realtime (postgres_changes + Presence +
   Broadcast) and Storage. No build step.
   --------------------------------------------------------------------------
   1.  Config & constants          8.  Presence & read receipts
   2.  i18n                        9.  Sending, images, compression
   3.  State & storage             10. Rendering the feed
   4.  DOM helpers                 11. Modals, search, invite
   5.  Theme / language            12. Boot
   6.  Onboarding / identity
   7.  Rooms & Realtime channels
   ========================================================================== */

/* --------------------------------------------------- 1. Config -------- */
const CFG = window.CHAT_CONFIG || {};
const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
const BUCKET = String(CFG.STORAGE_BUCKET || 'chat-images');
const MAX_IMAGE_DIM = Number(CFG.MAX_IMAGE_DIMENSION) || 1280;
const IMAGE_QUALITY = Number(CFG.IMAGE_QUALITY) || 0.8;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const HISTORY_LIMIT = 200;
const CACHE_LIMIT = 120;
const GROUP_WINDOW_MS = 5 * 60 * 1000;
const ROOM_CODE_RE = /^[a-z0-9_-]{3,40}$/;

const IS_CONFIGURED =
  /^https?:\/\/\S+$/i.test(SUPABASE_URL) &&
  !/YOUR[-_]/i.test(SUPABASE_URL) &&
  SUPABASE_ANON_KEY.length > 30 &&
  !/YOUR[-_]/i.test(SUPABASE_ANON_KEY);

const AVATAR_COLORS = [
  '#e17076', '#eda86c', '#a695e7', '#7bc862',
  '#6ec9cb', '#65aadd', '#ee7aae', '#faa774',
  '#5fb3b3', '#b08ee0'
];

const EMOJIS = [
  '😀', '😁', '😂', '🤣', '😊', '😍', '🥰', '😘',
  '😎', '🤔', '😅', '🙃', '😉', '😇', '🥳', '😭',
  '😤', '😱', '🤯', '😴', '🤗', '🤩', '😬', '🙄',
  '😏', '😌', '🤝', '👍', '👎', '👏', '🙏', '🙌',
  '💪', '✌️', '🤞', '👋', '❤️', '🧡', '💛', '💚',
  '💙', '💜', '🖤', '💔', '💯', '🔥', '✨', '🎉',
  '🌹', '☀️', '🌙', '⭐', '☕', '🍕', '🍔', '🍰',
  '🎁', '⚽', '🎮', '🎧', '📷', '✅', '❌', '🚀',
  '💬', '👀', '🍿', '💤'
];

const LS = {
  identity: 'nexram.identity.v1',
  rooms: 'nexram.rooms.v1',
  prefs: 'nexram.prefs.v1',
  reads: 'nexram.reads.v1',
  messages: (code) => `nexram.messages.v1.${code}`
};

const STRINGS = {
  en: {
    appName: 'NEXRAM',
    tagline: 'Private rooms for friends',
    searchPlaceholder: 'Search rooms and messages',
    clear: 'Clear',
    newRoom: 'Join / Create Room',
    sidebarHint: 'Rooms are private. Share an invite link to bring friends in.',
    noRoomsTitle: 'No rooms yet',
    noRoomsHint: 'Join a room with a code from a friend, or create your own.',
    noResults: 'Nothing matches that search.',
    pickRoom: 'Pick a room to start',
    pickRoomHint: 'Your chats stay inside the room code you joined. Invite a friend with the link.',
    back: 'Back to rooms',
    messagePlaceholder: 'Message',
    photo: 'Photo',
    openImage: 'Open photo',
    dropToSend: 'Drop the photo to send',
    welcomeTitle: 'Welcome to NEXRAM',
    welcomeSub: 'No phone number, no password. Pick a name and a room code and you are in.',
    nameLabel: 'Display name',
    namePlaceholder: 'e.g. Layla',
    colorLabel: 'Avatar color',
    roomLabel: 'Room code',
    roomHint: 'Use the code your friends shared. A new code creates a new room.',
    startChatting: 'Start chatting',
    roomNameLabel: 'Room name',
    optional: '(optional)',
    joinRoom: 'Join room',
    roomInfo: 'Room info',
    inviteLink: 'Invite link',
    copy: 'Copy',
    copied: 'Copied',
    inviteHint: 'Anyone with this link can join the room. Keep it between friends.',
    onlineMembers: 'Online now',
    leaveRoom: 'Leave room',
    leaveConfirm: 'Leave “{room}”? You can come back with the code.',
    leftRoom: 'You left the room',
    openOriginal: 'Open original',
    setupTitle: 'Connect your Supabase project',
    setupBody: 'NEXRAM stores rooms, messages and photos in your own Supabase project. Add two values to config.js to switch it on.',
    setupStep1: 'Create a free project at supabase.com.',
    setupStep2: 'Run supabase-setup.sql in the SQL Editor.',
    setupStep3: 'Copy the Project URL and anon key into config.js, then reload.',
    setupGuide: 'Open the setup guide',
    setupNote: 'The anon key is designed to be public. Never use your service_role key in this file.',
    sdkMissing: 'The Supabase library could not load. Check your connection, then reload.',
    today: 'Today',
    yesterday: 'Yesterday',
    you: 'You',
    online: '{n} online',
    joinedRoom: 'Joined “{room}”',
    sending: 'Sending…',
    sent: 'Sent',
    read: 'Read',
    retry: 'Tap to retry',
    sendFailed: 'Message not sent. Tap the red badge to retry.',
    imageTooLarge: 'That image is too large. Pick one under 25 MB.',
    imageError: 'Could not read that image. Try another file.',
    pickRoomFirst: 'Open a room first.',
    searchMatches: '{n} matching messages for “{q}”',
    searchNoMatches: 'No messages match “{q}”',
    reply: 'Reply',
    replyingTo: 'Replying to {name}',
    cancelReply: 'Cancel reply',
    jumpToMessage: 'Go to message',
    originalMissing: 'The original message is not loaded here.',
    invalidCode: 'Use 3–40 letters, numbers, dashes or underscores.',
    nameRequired: 'Add a display name first.',
    dbNotReady: 'The database is not set up yet. Run supabase-setup.sql in Supabase.',
    permissionDenied: 'Supabase refused that request. Check the policies from supabase-setup.sql.',
    bucketMissing: 'The chat-images bucket is missing. Run supabase-setup.sql.',
    offline: 'You are offline. Showing saved messages.',
    offlineSend: 'No connection. The message is marked failed — tap it to retry.',
    genericError: 'Something went wrong. Please try again.',
    roomMissing: 'That room is not in your list anymore.',
    inviteCopied: 'Invite link copied',
    enterCode: 'Enter a room code to continue.',
    linkNotConfigured: 'Add your Supabase URL and anon key to config.js first.',
    emptyChat: 'No messages yet',
    emptyChatHint: 'Say hi — nothing here leaves this room.',
    noMessages: 'No messages yet'
  },
  ar: {
    appName: 'NEXRAM',
    tagline: 'غرف خاصة للأصدقاء',
    searchPlaceholder: 'ابحث في الغرف والرسائل',
    clear: 'مسح',
    newRoom: 'انضم / أنشئ غرفة',
    sidebarHint: 'الغرف خاصة. شارك رابط الدعوة ليصل أصدقاؤك.',
    noRoomsTitle: 'لا توجد غرف بعد',
    noRoomsHint: 'انضم إلى غرفة برمز من صديق، أو أنشئ غرفتك.',
    noResults: 'لا نتائج مطابقة.',
    pickRoom: 'اختر غرفة للبدء',
    pickRoomHint: 'تبقى محادثاتك داخل رمز الغرفة الذي انضممت إليه. ادعُ صديقك بالرابط.',
    back: 'رجوع إلى الغرف',
    messagePlaceholder: 'رسالة',
    photo: 'صورة',
    openImage: 'فتح الصورة',
    dropToSend: 'أفلت الصورة لإرسالها',
    welcomeTitle: 'أهلاً بك في NEXRAM',
    welcomeSub: 'بدون رقم هاتف أو كلمة مرور. اختر اسمًا ورمز غرفة وستكون بالداخل.',
    nameLabel: 'الاسم الظاهر',
    namePlaceholder: 'مثال: ليلى',
    colorLabel: 'لون الصورة الرمزية',
    roomLabel: 'رمز الغرفة',
    roomHint: 'استخدم الرمز الذي شاركه أصدقاؤك. الرمز الجديد ينشئ غرفة جديدة.',
    startChatting: 'ابدأ المحادثة',
    roomNameLabel: 'اسم الغرفة',
    optional: '(اختياري)',
    joinRoom: 'انضم إلى الغرفة',
    roomInfo: 'معلومات الغرفة',
    inviteLink: 'رابط الدعوة',
    copy: 'نسخ',
    copied: 'تم النسخ',
    inviteHint: 'أي شخص لديه هذا الرابط يمكنه الانضمام. احتفظ به بين أصدقائك.',
    onlineMembers: 'متصل الآن',
    leaveRoom: 'مغادرة الغرفة',
    leaveConfirm: 'مغادرة «{room}»؟ يمكنك العودة بالرمز.',
    leftRoom: 'غادرت الغرفة',
    openOriginal: 'فتح الأصل',
    setupTitle: 'اربط مشروع Supabase',
    setupBody: 'يخزّن NEXRAM الغرف والرسائل والصور في مشروع Supabase الخاص بك. أضف قيمتين إلى config.js لتشغيل التطبيق.',
    setupStep1: 'أنشئ مشروعًا مجانيًا على supabase.com.',
    setupStep2: 'شغّل supabase-setup.sql في محرر SQL.',
    setupStep3: 'انسخ Project URL ومفتاح anon إلى config.js ثم أعد التحميل.',
    setupGuide: 'افتح دليل الإعداد',
    setupNote: 'مفتاح anon مخصص للاستخدام العام. لا تضع مفتاح service_role هنا أبدًا.',
    sdkMissing: 'تعذّر تحميل مكتبة Supabase. تحقق من اتصالك ثم أعد التحميل.',
    today: 'اليوم',
    yesterday: 'أمس',
    you: 'أنت',
    online: '{n} متصل الآن',
    joinedRoom: 'انضممت إلى «{room}»',
    sending: 'جارٍ الإرسال…',
    sent: 'أُرسلت',
    read: 'تمت القراءة',
    retry: 'اضغط لإعادة المحاولة',
    sendFailed: 'لم تُرسل الرسالة. اضغط الشارة الحمراء لإعادة المحاولة.',
    imageTooLarge: 'الصورة كبيرة جدًا. اختر صورة أقل من 25 ميجابايت.',
    imageError: 'تعذّر قراءة الصورة. جرّب ملفًا آخر.',
    pickRoomFirst: 'افتح غرفة أولًا.',
    searchMatches: '{n} رسالة مطابقة لـ «{q}»',
    searchNoMatches: 'لا توجد رسائل مطابقة لـ «{q}»',
    reply: 'رد',
    replyingTo: 'الرد على {name}',
    cancelReply: 'إلغاء الرد',
    jumpToMessage: 'الانتقال إلى الرسالة',
    originalMissing: 'الرسالة الأصلية غير محمّلة هنا.',
    invalidCode: 'استخدم 3–40 حرفًا أو رقمًا أو شرطة.',
    nameRequired: 'أضف اسمًا ظاهرًا أولًا.',
    dbNotReady: 'قاعدة البيانات غير مهيّأة. شغّل supabase-setup.sql في Supabase.',
    permissionDenied: 'رفض Supabase الطلب. تحقق من السياسات في supabase-setup.sql.',
    bucketMissing: 'حزمة chat-images غير موجودة. شغّل supabase-setup.sql.',
    offline: 'أنت غير متصل. تُعرض الرسائل المحفوظة.',
    offlineSend: 'لا يوجد اتصال. حُفظت الرسالة كفاشلة — اضغط لإعادة المحاولة.',
    genericError: 'حدث خطأ. حاول مرة أخرى.',
    roomMissing: 'هذه الغرفة لم تعد في قائمتك.',
    inviteCopied: 'تم نسخ رابط الدعوة',
    enterCode: 'أدخل رمز غرفة للمتابعة.',
    linkNotConfigured: 'أضف رابط Supabase ومفتاح anon إلى config.js أولًا.',
    emptyChat: 'لا رسائل بعد',
    emptyChatHint: 'قل مرحبًا — لا شيء هنا يخرج من هذه الغرفة.',
    noMessages: 'لا رسائل بعد'
  }
};

/* ------------------------------------------------------- 3. State ----- */
const state = {
  me: null,
  rooms: [],
  messages: [],
  activeCode: null,
  presence: new Map(),
  peerRead: new Map(),
  channels: new Map(),
  replyTo: null,
  pendingImage: null,
  search: '',
  theme: 'dark',
  lang: 'en',
  prefs: {},
  draftColor: AVATAR_COLORS[0]
};

let client = null;
let readTimer = null;
let toastTimer = null;
const els = {};

/* --------------------------------------------------- 4. Helpers ------- */
const $ = (selector, root = document) => root.querySelector(selector);

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style') Object.assign(node.style, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function iconUse(id, className = 'ico') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', id);
  svg.append(use);
  return svg;
}

function t(key, vars) {
  const table = STRINGS[state.lang] || STRINGS.en;
  let value = table[key];
  if (value === undefined) value = STRINGS.en[key];
  if (value === undefined) return key;
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (_, name) => (vars[name] === undefined ? '' : String(vars[name])));
}

function lsGet(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('localStorage write failed', error);
    return false;
  }
}

function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function truncate(text, max) {
  const value = String(text || '');
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function trash(value) {
  return String(value == null ? '' : value);
}

function initials(name) {
  const words = trash(name).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return [...words[0]].slice(0, 1).join('');
  return ([...words[0]].slice(0, 1).join('') + [...words[words.length - 1]].slice(0, 1).join(''));
}

function charHash(text) {
  let hash = 0;
  const value = trash(text);
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash;
}

function colorFor(name) {
  return AVATAR_COLORS[charHash(name) % AVATAR_COLORS.length];
}

function safeColor(color, name) {
  return /^#[0-9a-f]{6}$/i.test(trash(color)) ? color : colorFor(name);
}

function avatarNode(name, color, extraClass = '', isRoom = false) {
  return el('span', {
    class: `avatar${isRoom ? ' avatar--room' : ''}${extraClass ? ` ${extraClass}` : ''}`,
    style: { background: safeColor(color, name) },
    text: initials(name),
    'aria-hidden': 'true'
  });
}

function normalizeCode(raw) {
  return trash(raw)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 40);
}

function prettifyCode(code) {
  return trash(code)
    .replace(/[-_]+/g, ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .trim() || 'Room';
}

function randomCode() {
  const first = ['sunny', 'quiet', 'lucky', 'brave', 'cosy', 'amber', 'mint', 'river', 'maple', 'neon'];
  const second = ['otter', 'falcon', 'cactus', 'panda', 'tiger', 'comet', 'koala', 'lynx', 'heron', 'yeti'];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  return `${pick(first)}-${pick(second)}-${Math.floor(10 + Math.random() * 90)}`;
}

function isMobile() {
  return window.matchMedia('(max-width: 767px)').matches;
}

function locale() {
  return state.lang === 'ar' ? 'ar' : 'en-GB';
}

function formatTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(date);
}

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function dayKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function formatDay(value) {
  const date = value instanceof Date ? value : new Date(value);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (diff === 0) return t('today');
  if (diff === 1) return t('yesterday');
  if (diff > 1 && diff < 7) return new Intl.DateTimeFormat(locale(), { weekday: 'long' }).format(date);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(locale(), {
    day: 'numeric',
    month: 'long',
    year: sameYear ? undefined : 'numeric'
  }).format(date);
}

function formatListTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (diff === 0) return formatTime(date);
  if (diff === 1) return t('yesterday');
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }).format(date);
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function renderText(text) {
  const fragment = document.createDocumentFragment();
  const re = /(https?:\/\/[^\s<>"']+)/gi;
  const value = trash(text);
  let lastIndex = 0;
  let match;
  while ((match = re.exec(value))) {
    if (match.index > lastIndex) fragment.append(value.slice(lastIndex, match.index));
    const raw = match[0];
    const url = raw.replace(/[.,;:!?)\]]+$/, '');
    fragment.append(
      el('a', { href: url, target: '_blank', rel: 'noopener noreferrer nofollow', text: url })
    );
    if (url.length < raw.length) fragment.append(raw.slice(url.length));
    lastIndex = match.index + raw.length;
  }
  if (lastIndex < value.length) fragment.append(value.slice(lastIndex));
  return fragment;
}

function friendlyError(error) {
  const message = trash(error && error.message ? error.message : error);
  const code = trash(error && error.code);
  if (code === '42P01' || /relation .* does not exist/i.test(message)) return t('dbNotReady');
  if (code === '42501' || /row-level security/i.test(message)) return t('permissionDenied');
  if (/bucket.*not found|bucket not found|The resource was not found/i.test(message)) return t('bucketMissing');
  if (/Failed to fetch|NetworkError|Load failed|network request failed/i.test(message)) {
    return navigator.onLine ? t('genericError') : t('offlineSend');
  }
  if (/Invalid API key|JWT/i.test(message)) return t('linkNotConfigured');
  return message || t('genericError');
}

function toast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3400);
}

/* ------------------------------------------- 5. Theme / language ------ */
function loadPrefs() {
  const stored = lsGet(LS.prefs, {}) || {};
  // NEXRAM ships dark-first: the neon theme is the default whatever the OS says.
  state.prefs = {
    theme: stored.theme === 'light' || stored.theme === 'dark' ? stored.theme : 'dark',
    lang: stored.lang === 'ar' || stored.lang === 'en' ? stored.lang : (navigator.language || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en',
    lastRoom: stored.lastRoom || null
  };
  state.theme = state.prefs.theme;
  state.lang = state.prefs.lang;
}

function savePrefs(patch = {}) {
  state.prefs = { ...state.prefs, ...patch };
  lsSet(LS.prefs, state.prefs);
}

function applyTheme(theme, persist = true) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.theme;
  const meta = els.themeColorMeta || $('#themeColorMeta');
  if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#0f1015' : '#f4f2fb');
  if (els.themeIconSun) els.themeIconSun.hidden = state.theme !== 'dark';
  if (els.themeIconMoon) els.themeIconMoon.hidden = state.theme === 'dark';
  if (persist) savePrefs({ theme: state.theme });
}

function applyLang(lang, persist = true) {
  state.lang = lang === 'ar' ? 'ar' : 'en';
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  if (els.langLabel) els.langLabel.textContent = state.lang === 'ar' ? 'EN' : 'ع';
  document.title = state.lang === 'ar' ? 'NEXRAM — غرف خاصة للأصدقاء' : 'NEXRAM — Private rooms for friends';
  if (persist) savePrefs({ lang: state.lang });
  renderI18n();
  if (state.me) {
    renderSidebar();
    renderHeader();
    renderMessages({ keepScroll: true });
    renderReplyBanner();
    updateSearchBanner();
  }
}

function renderI18n() {
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.getAttribute('data-i18n'));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
    node.setAttribute('placeholder', t(node.getAttribute('data-i18n-placeholder')));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((node) => {
    node.setAttribute('title', t(node.getAttribute('data-i18n-title')));
  });
  const composer = els.input || $('#input');
  if (composer) composer.setAttribute('aria-label', t('messagePlaceholder'));
}

/* ------------------------------------------------- 6. Identity ------- */
function loadIdentity() {
  const stored = lsGet(LS.identity, null);
  if (!stored || typeof stored !== 'object') return null;
  const userId = trash(stored.user_id);
  const name = trash(stored.display_name).trim();
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !name) return null;
  return {
    user_id: userId,
    display_name: name.slice(0, 40),
    avatar_color: safeColor(stored.avatar_color, name),
    created_at: stored.created_at || new Date().toISOString()
  };
}

function saveIdentity(identity) {
  lsSet(LS.identity, identity);
}

function loadRooms(ownerId) {
  const stored = lsGet(LS.rooms, null);
  if (!stored || !Array.isArray(stored.rooms)) return [];
  if (stored.owner && ownerId && stored.owner !== ownerId) return [];
  const seen = new Set();
  return stored.rooms
    .filter((room) => room && ROOM_CODE_RE.test(trash(room.code)) && !seen.has(room.code) && seen.add(room.code))
    .slice(0, 40)
    .map((room) => ({
      code: room.code,
      name: trash(room.name).slice(0, 60) || prettifyCode(room.code),
      last: room.last && room.last.created_at ? room.last : null,
      unread: Number(room.unread) > 0 ? Number(room.unread) : 0,
      joined_at: room.joined_at || Date.now()
    }));
}

function saveRooms() {
  if (!state.me) return;
  lsSet(LS.rooms, { owner: state.me.user_id, rooms: state.rooms });
}

function loadReads() {
  const stored = lsGet(LS.reads, {});
  return stored && typeof stored === 'object' ? stored : {};
}

function saveReads() {
  const payload = {};
  state.peerRead.forEach((value, key) => {
    payload[key] = value;
  });
  lsSet(LS.reads, payload);
}

function loadCache(code) {
  const cached = lsGet(LS.messages(code), []);
  return Array.isArray(cached) ? cached.filter((m) => m && m.id && m.created_at) : [];
}

function saveCache() {
  const code = state.activeCode;
  if (!code) return;
  const keep = state.messages
    .filter((m) => !m.pending && !m.failed && m.created_at)
    .slice(-CACHE_LIMIT)
    .map((m) => ({
      id: m.id,
      client_id: m.client_id || null,
      room_code: m.room_code,
      user_id: m.user_id,
      display_name: m.display_name,
      avatar_color: m.avatar_color,
      body: m.body || null,
      image_url: m.image_url || null,
      image_width: m.image_width || null,
      image_height: m.image_height || null,
      reply_to: m.reply_to || null,
      reply_preview: m.reply_preview || null,
      created_at: m.created_at
    }));
  lsSet(LS.messages(code), keep);
}

function activeRoom() {
  return state.rooms.find((room) => room.code === state.activeCode) || null;
}

function getInviteParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    if (!raw) return '';
    const code = normalizeCode(raw);
    return ROOM_CODE_RE.test(code) ? code : '';
  } catch (error) {
    return '';
  }
}

function inviteUrl(code) {
  return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
}

/* -------------------------------------------------- 7. Rooms --------- */
async function ensureRoom(code, name) {
  const { data, error } = await client.from('rooms').select('code,name').eq('code', code).maybeSingle();
  if (error) throw error;
  if (data) return data;

  const desired = trash(name).trim().slice(0, 60) || prettifyCode(code);
  const { error: insertError } = await client
    .from('rooms')
    .insert({ code, name: desired, created_by: state.me.user_id });

  if (!insertError) return { code, name: desired };
  if (insertError.code === '23505') {
    const retry = await client.from('rooms').select('code,name').eq('code', code).maybeSingle();
    if (retry.data) return retry.data;
  }
  throw insertError;
}

async function joinRoom(rawCode, options = {}) {
  const code = normalizeCode(rawCode);
  if (!ROOM_CODE_RE.test(code)) throw new Error(t('invalidCode'));

  const room = await ensureRoom(code, options.name);
  let entry = state.rooms.find((item) => item.code === code);
  const isNew = !entry;

  if (!entry) {
    entry = { code, name: room.name, last: null, unread: 0, joined_at: Date.now() };
    state.rooms.unshift(entry);
  } else {
    entry.name = room.name;
  }

  saveRooms();
  renderSidebar();
  ensureChannel(entry);
  refreshPreview(entry);

  if (options.open !== false) await openRoom(code, { quiet: options.quiet });
  if (isNew) toast(t('joinedRoom', { room: room.name }));
  return entry;
}

function previewOf(row) {
  return {
    body: row.body || '',
    hasImage: Boolean(row.image_url),
    display_name: row.display_name || '',
    user_id: row.user_id,
    created_at: row.created_at
  };
}

async function refreshPreview(room) {
  if (!room || !client) return;
  try {
    const { data, error } = await client
      .from('messages')
      .select('body,image_url,user_id,display_name,created_at')
      .eq('room_code', room.code)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !data || !data.length) return;
    const newest = data[0];
    if (!room.last || Date.parse(newest.created_at) > Date.parse(room.last.created_at)) {
      room.last = previewOf(newest);
      saveRooms();
      renderSidebar();
    }
  } catch (error) {
    /* previews are best-effort */
  }
}

function refreshAllPreviews() {
  state.rooms.forEach((room) => refreshPreview(room));
}

function setView(view) {
  els.app.dataset.view = view === 'chat' ? 'chat' : 'list';
}

function setChatVisible(visible) {
  els.chatHeader.hidden = !visible;
  els.feed.hidden = !visible;
  els.composer.hidden = !visible;
  els.chatPlaceholder.hidden = visible;
  if (!visible) closeEmoji();
}

async function openRoom(code, options = {}) {
  if (!state.me) return;
  const room = state.rooms.find((item) => item.code === code);
  if (!room) {
    toast(t('roomMissing'));
    return;
  }

  state.activeCode = code;
  state.replyTo = null;
  clearPendingImage();
  state.search = '';
  els.searchInput.value = '';
  els.searchClear.hidden = true;
  els.input.value = '';
  autoResize();
  closeEmoji();
  state.messages = loadCache(code);
  savePrefs({ lastRoom: code });

  setView('chat');
  setChatVisible(true);
  renderReplyBanner();
  renderAttachPreview();
  renderSidebar();
  renderHeader();
  renderMessages({ forceBottom: true, instant: true });
  updateSendEnabled();

  ensureChannel(room);

  await loadMessages(code);
  markUnread(code, 0);

  if (!options.quiet && !isMobile()) {
    els.input.focus({ preventScroll: true });
  }
  sendRead(true);
}

async function loadMessages(code) {
  try {
    const { data, error } = await client
      .from('messages')
      .select('*')
      .eq('room_code', code)
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT);

    if (error) throw error;
    if (code !== state.activeCode) return;

    const fetched = (data || []).slice().reverse();
    const pending = state.messages.filter((m) => m.pending || m.failed);
    const serverClients = new Set(fetched.map((m) => m.client_id).filter(Boolean));
    state.messages = fetched.concat(pending.filter((m) => !serverClients.has(m.client_id)));
    sortMessages();
    saveCache();

    const near = isNearBottom();
    renderMessages({ forceBottom: near });

    const newest = fetched[fetched.length - 1];
    if (newest) {
      const room = state.rooms.find((item) => item.code === code);
      if (room && (!room.last || Date.parse(newest.created_at) > Date.parse(room.last.created_at))) {
        room.last = previewOf(newest);
        saveRooms();
        renderSidebar();
      }
    }
  } catch (error) {
    console.error('loadMessages', error);
    if (!state.messages.length) toast(friendlyError(error));
    renderMessages({ forceBottom: true });
  }
}

function markUnread(code, count) {
  const room = state.rooms.find((item) => item.code === code);
  if (!room) return;
  room.unread = Math.max(0, count | 0);
  saveRooms();
  renderSidebar();
}

/* ------------------------------------- 8. Channels / presence -------- */
function ensureChannel(room) {
  if (!client || !state.me || state.channels.has(room.code)) return state.channels.get(room.code);

  const channel = client.channel(`room:${room.code}`, {
    config: {
      presence: { key: state.me.user_id },
      broadcast: { self: false }
    }
  });

  channel
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `room_code=eq.${room.code}` },
      (payload) => {
        if (payload && payload.new) handleIncoming(room.code, payload.new);
      }
    )
    .on('presence', { event: 'sync' }, () => syncPresence(room.code, channel))
    .on('broadcast', { event: 'read' }, (message) => handleReadReceipt(room.code, message && message.payload))
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        try {
          Promise.resolve(
            channel.track({
              user_id: state.me.user_id,
              display_name: state.me.display_name,
              avatar_color: state.me.avatar_color
            })
          ).catch(() => {});
        } catch (error) {
          /* channel not ready yet */
        }
        if (room.code === state.activeCode) sendRead(true);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('Realtime channel issue for room', room.code, status);
      }
    });

  state.channels.set(room.code, channel);
  return channel;
}

function syncPresence(code, channel) {
  const raw = channel.presenceState() || {};
  const members = new Map();
  Object.values(raw).forEach((metas) => {
    (metas || []).forEach((meta) => {
      if (meta && meta.user_id) members.set(meta.user_id, meta);
    });
  });
  state.presence.set(code, members);
  if (code === state.activeCode) {
    renderHeader();
    if (!els.infoModal.hidden) renderMembers();
  }
  renderSidebar();
}

function removeChannel(code) {
  const channel = state.channels.get(code);
  if (channel) {
    try {
      channel.untrack();
    } catch (error) {
      /* ignore */
    }
    try {
      client.removeChannel(channel);
    } catch (error) {
      /* ignore */
    }
    state.channels.delete(code);
  }
  state.presence.delete(code);
}

function handleIncoming(roomCode, row) {
  if (!row || !row.id) return;
  const room = state.rooms.find((item) => item.code === roomCode);

  if (room) {
    if (!room.last || Date.parse(row.created_at) >= Date.parse(room.last.created_at)) {
      room.last = previewOf(row);
    }
    if (roomCode !== state.activeCode && row.user_id !== (state.me && state.me.user_id)) {
      room.unread = (room.unread || 0) + 1;
    }
    saveRooms();
  }

  if (roomCode !== state.activeCode) {
    renderSidebar();
    return;
  }

  const index = state.messages.findIndex(
    (m) => m.id === row.id || (m.client_id && m.client_id === row.client_id)
  );
  if (index >= 0) {
    state.messages[index] = { ...state.messages[index], ...row, pending: false, failed: false };
  } else {
    state.messages.push(row);
  }

  sortMessages();
  saveCache();
  renderMessages({ forceBottom: Boolean(state.me && row.user_id === state.me.user_id) });
  renderSidebar();

  if (row.user_id !== (state.me && state.me.user_id)) {
    markUnread(roomCode, 0);
    sendRead();
  }
}

function sendRead(immediate = false) {
  if (!state.activeCode || !state.me) return;
  const channel = state.channels.get(state.activeCode);
  if (!channel) return;

  clearTimeout(readTimer);
  readTimer = setTimeout(() => {
    const last = state.messages.filter((m) => m.id && !m.pending && !m.failed).slice(-1)[0];
    const at = last ? last.created_at : new Date().toISOString();
    try {
      const sent = channel.send({
        type: 'broadcast',
        event: 'read',
        payload: { user_id: state.me.user_id, at }
      });
      if (sent && typeof sent.catch === 'function') sent.catch(() => {});
    } catch (error) {
      /* channel not subscribed yet */
    }
  }, immediate ? 0 : 600);
}

function handleReadReceipt(code, payload) {
  if (!payload || !payload.at) return;
  if (state.me && payload.user_id === state.me.user_id) return;
  const previous = state.peerRead.get(code);
  if (previous && Date.parse(previous) >= Date.parse(payload.at)) return;
  state.peerRead.set(code, payload.at);
  saveReads();
  if (code === state.activeCode) renderMessages({ keepScroll: true });
}

function isMessageRead(message) {
  const peer = state.peerRead.get(state.activeCode || message.room_code);
  if (!peer) return false;
  return Date.parse(peer) >= Date.parse(message.created_at) - 1000;
}

/* ------------------------------------------ 9. Sending / images ------ */
function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => loadViaImage(file));
  }
  return loadViaImage(file);
}

function loadViaImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image decode failed'));
    };
    image.src = url;
  });
}

async function compressImage(file) {
  const bitmap = await loadBitmap(file);
  const sourceWidth = bitmap.width || bitmap.naturalWidth;
  const sourceHeight = bitmap.height || bitmap.naturalHeight;
  const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas unavailable');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  // Flatten transparency so JPEG fallbacks never show black.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);

  const supportsWebP = (() => {
    try {
      return canvas.toDataURL('image/webp').startsWith('data:image/webp');
    } catch (error) {
      return false;
    }
  })();

  const blob = await new Promise((resolve) => {
    canvas.toBlob(resolve, supportsWebP ? 'image/webp' : 'image/jpeg', IMAGE_QUALITY);
  });
  if (!blob) throw new Error('canvas encode failed');

  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  return { blob, width, height, ext };
}

async function handleFiles(fileList) {
  if (!state.activeCode) {
    toast(t('pickRoomFirst'));
    return;
  }
  const file = Array.from(fileList || []).find((item) => item.type.startsWith('image/'));
  if (!file) {
    toast(t('imageError'));
    return;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    toast(t('imageTooLarge'));
    return;
  }

  els.sendBtn.classList.add('is-busy');
  try {
    const compressed = await compressImage(file);
    clearPendingImage();
    state.pendingImage = {
      ...compressed,
      previewUrl: URL.createObjectURL(compressed.blob)
    };
    renderAttachPreview();
    updateSendEnabled();
    els.input.focus({ preventScroll: true });
  } catch (error) {
    console.error('compress', error);
    toast(t('imageError'));
  } finally {
    els.sendBtn.classList.remove('is-busy');
  }
}

function clearPendingImage() {
  if (state.pendingImage && state.pendingImage.previewUrl) {
    URL.revokeObjectURL(state.pendingImage.previewUrl);
  }
  state.pendingImage = null;
}

async function uploadImage(shot, roomCode) {
  const folder = roomCode || state.activeCode;
  const path = `${folder}/${state.me.user_id}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${shot.ext || 'jpg'}`;

  const { error } = await client.storage.from(BUCKET).upload(path, shot.blob, {
    contentType: shot.blob.type || 'image/jpeg',
    cacheControl: '31536000',
    upsert: false
  });
  if (error) throw error;

  const { data } = client.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, width: shot.width, height: shot.height };
}

async function sendMessage() {
  if (!state.activeCode || !state.me) return;
  const body = els.input.value.trim();
  const shot = state.pendingImage;
  if (!body && !shot) return;

  const room = activeRoom();
  const clientId = uuid();
  const reply = state.replyTo;

  const message = {
    id: `local-${clientId}`,
    client_id: clientId,
    room_code: state.activeCode,
    user_id: state.me.user_id,
    display_name: state.me.display_name,
    avatar_color: state.me.avatar_color,
    body: body || null,
    image_url: shot ? shot.previewUrl : null,
    image_width: shot ? shot.width : null,
    image_height: shot ? shot.height : null,
    reply_to: reply && !String(reply.id).startsWith('local-') ? reply.id : null,
    reply_preview: reply
      ? {
          display_name: reply.display_name,
          body: reply.body ? truncate(reply.body, 200) : null,
          has_image: Boolean(reply.has_image),
          user_id: reply.user_id
        }
      : null,
    created_at: new Date().toISOString(),
    pending: true,
    failed: false,
    _shot: shot || null,
    _pendingUrl: shot ? shot.previewUrl : null
  };

  state.messages.push(message);
  els.input.value = '';
  autoResize();
  state.replyTo = null;
  state.pendingImage = null;
  renderReplyBanner();
  renderAttachPreview();
  updateSendEnabled();
  renderMessages({ forceBottom: true, instant: true });
  closeEmoji();

  if (room && (!room.last || Date.parse(message.created_at) > Date.parse(room.last.created_at))) {
    room.last = previewOf(message);
    saveRooms();
    renderSidebar();
  }

  await deliver(message);
}

async function deliver(message) {
  message.pending = true;
  message.failed = false;
  els.sendBtn.classList.add('is-busy');
  renderMessages({ keepScroll: true });

  try {
    let imageUrl = message.image_url;
    let width = message.image_width;
    let height = message.image_height;

    if (message._shot) {
      const uploaded = await uploadImage(message._shot, message.room_code);
      imageUrl = uploaded.url;
      width = uploaded.width;
      height = uploaded.height;
      message._shot = null;
    }

    const payload = {
      room_code: message.room_code,
      user_id: message.user_id,
      client_id: message.client_id,
      display_name: message.display_name,
      avatar_color: message.avatar_color,
      body: message.body,
      image_url: imageUrl && !String(imageUrl).startsWith('blob:') ? imageUrl : null,
      image_width: width,
      image_height: height,
      reply_to: message.reply_to,
      reply_preview: message.reply_preview
    };

    const { error } = await client.from('messages').insert(payload).select('id').single();
    if (error) throw error;

    message.pending = false;
    message.failed = false;
    if (payload.image_url) {
      message.image_url = payload.image_url;
      message.image_width = width;
      message.image_height = height;
    }
    if (message._pendingUrl) {
      URL.revokeObjectURL(message._pendingUrl);
      message._pendingUrl = null;
    }
    saveCache();
  } catch (error) {
    console.error('send failed', error);
    message.pending = false;
    message.failed = true;
    message.error = friendlyError(error);
    toast(message.error);
  } finally {
    els.sendBtn.classList.remove('is-busy');
    renderMessages({ keepScroll: true });
    renderSidebar();
  }
}

/* ------------------------------------------- 10. Feed rendering ----- */
function sortMessages() {
  state.messages.sort((a, b) => {
    const diff = Date.parse(a.created_at) - Date.parse(b.created_at);
    return diff !== 0 ? diff : String(a.id).localeCompare(String(b.id));
  });
}

function filteredMessages() {
  const query = state.search.trim().toLowerCase();
  if (!query) return state.messages;
  return state.messages.filter((message) => {
    const body = trash(message.body).toLowerCase();
    const name = trash(message.display_name).toLowerCase();
    return body.includes(query) || name.includes(query);
  });
}

function isNearBottom() {
  if (!els.feed || els.feed.hidden) return true;
  return els.feed.scrollHeight - els.feed.scrollTop - els.feed.clientHeight < 140;
}

function scrollToBottom(smooth = true) {
  if (!els.feed) return;
  requestAnimationFrame(() => {
    els.feed.scrollTo({ top: els.feed.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  });
}

function updateJumpButton() {
  if (!els.jumpBtn) return;
  els.jumpBtn.hidden = isNearBottom() || !state.activeCode;
}

function updateSearchBanner() {
  if (!els.searchBanner) return;
  const query = state.search.trim();
  if (!state.activeCode || !query) {
    els.searchBanner.hidden = true;
    return;
  }
  const count = filteredMessages().length;
  els.searchBanner.hidden = false;
  els.searchBannerText.textContent = count
    ? t('searchMatches', { n: count, q: query })
    : t('searchNoMatches', { q: query });
}

function renderMessages(options = {}) {
  if (!els.messages || !els.feed) return;
  const nearBottom = isNearBottom();
  const previousTop = els.feed.scrollTop;
  els.messages.textContent = '';

  const list = filteredMessages();

  if (!list.length) {
    const query = state.search.trim();
    const empty = el('div', { class: 'feed__empty' });
    empty.append(
      iconUse('#i-smile', 'ico ico--lg'),
      el('strong', { text: query ? t('noResults') : t('emptyChat') }),
      el('p', { text: query ? t('searchNoMatches', { q: query }) : t('emptyChatHint') })
    );
    els.messages.append(empty);
  } else {
    let lastDay = '';
    list.forEach((message, index) => {
      const date = new Date(message.created_at);
      const key = dayKey(date);
      if (key !== lastDay) {
        const divider = el('div', { class: 'date-divider' }, el('span', { text: formatDay(date) }));
        els.messages.append(divider);
        lastDay = key;
      }

      const outgoing = Boolean(state.me && message.user_id === state.me.user_id);
      const previous = list[index - 1];
      const next = list[index + 1];
      const previousDate = previous ? new Date(previous.created_at) : null;
      const nextDate = next ? new Date(next.created_at) : null;

      const grouped =
        Boolean(previous) &&
        previous.user_id === message.user_id &&
        date - previousDate < GROUP_WINDOW_MS &&
        dayKey(previousDate) === key;

      const tail =
        !next ||
        next.user_id !== message.user_id ||
        nextDate - date > GROUP_WINDOW_MS ||
        dayKey(nextDate) !== key;

      els.messages.append(messageNode(message, { outgoing, grouped, tail }));
    });
  }

  updateSearchBanner();

  if (options.forceBottom || nearBottom) {
    scrollToBottom(!options.instant);
  } else if (options.keepScroll) {
    els.feed.scrollTop = previousTop;
  }
  updateJumpButton();
}

function messageNode(message, { outgoing, grouped, tail }) {
  const wrapper = el('div', {
    class: [
      'msg',
      outgoing ? 'msg--out' : 'msg--in',
      grouped ? 'msg--grouped' : '',
      message.failed ? 'msg--failed' : ''
    ]
      .filter(Boolean)
      .join(' ')
  });
  if (message.id) wrapper.dataset.id = message.id;

  if (!outgoing) {
    wrapper.append(
      grouped
        ? el('span', { class: 'avatar-spacer' })
        : avatarNode(message.display_name, message.avatar_color, 'avatar--sm')
    );
  }

  const bubble = el('div', {
    class: ['bubble', message.image_url ? 'bubble--media' : '', tail ? 'msg--tail' : '']
      .filter(Boolean)
      .join(' ')
  });

  if (!outgoing && !grouped) {
    bubble.append(
      el('div', {
        class: 'bubble__name',
        style: { color: safeColor(message.avatar_color, message.display_name) },
        text: message.display_name,
        dir: 'auto'
      })
    );
  }

  if (message.reply_preview) bubble.append(quoteNode(message));
  if (message.image_url) bubble.append(mediaNode(message));

  if (message.body) {
    const text = el('div', { class: 'bubble__text', dir: 'auto' });
    text.append(renderText(message.body));
    bubble.append(text);
  }

  bubble.append(metaNode(message, outgoing));
  wrapper.append(bubble);
  return wrapper;
}

function quoteNode(message) {
  const preview = message.reply_preview || {};
  const quote = el('button', { class: 'bubble__quote', type: 'button', title: t('jumpToMessage') });
  quote.append(el('strong', { text: preview.display_name || t('reply'), dir: 'auto' }));
  const snippet = preview.body
    ? truncate(preview.body, 140)
    : preview.has_image
      ? `📷 ${t('photo')}`
      : '';
  quote.append(el('span', { text: snippet, dir: 'auto' }));
  quote.addEventListener('click', () => jumpToMessage(message.reply_to));
  return quote;
}

function mediaNode(message) {
  const button = el('button', {
    class: 'bubble__media',
    type: 'button',
    'aria-label': t('openImage')
  });
  const image = el('img', {
    src: message.image_url,
    alt: t('photo'),
    loading: 'lazy',
    decoding: 'async'
  });
  if (message.image_width && message.image_height) {
    image.style.aspectRatio = `${message.image_width} / ${message.image_height}`;
    image.setAttribute('width', String(message.image_width));
    image.setAttribute('height', String(message.image_height));
  }
  button.append(image);
  button.addEventListener('click', () => openLightbox(message.image_url, image.alt));
  return button;
}

function metaNode(message, outgoing) {
  const row = el('div', { class: 'bubble__meta' });

  const replyButton = el('button', {
    class: 'bubble__reply-btn',
    type: 'button',
    'aria-label': t('reply'),
    title: t('reply')
  });
  replyButton.append(iconUse('#i-reply'));
  replyButton.addEventListener('click', () => startReply(message));
  row.append(replyButton);

  row.append(el('span', { class: 'bubble__time', text: formatTime(message.created_at) }));

  if (outgoing) {
    if (message.pending) {
      row.append(el('span', { class: 'ticks ticks--pending', text: '◷', title: t('sending') }));
    } else if (message.failed) {
      const retry = el('button', {
        class: 'ticks ticks--failed',
        type: 'button',
        text: '!',
        title: t('retry'),
        'aria-label': t('retry')
      });
      retry.addEventListener('click', () => deliver(message));
      row.append(retry);
    } else if (isMessageRead(message)) {
      row.append(el('span', { class: 'ticks ticks--read', text: '✓✓', title: t('read') }));
    } else {
      row.append(el('span', { class: 'ticks', text: '✓', title: t('sent') }));
    }
  }

  return row;
}

function jumpToMessage(id) {
  if (!id) return;
  let node = null;
  try {
    node = els.messages.querySelector(`[data-id="${CSS.escape(String(id))}"]`);
  } catch (error) {
    node = null;
  }
  if (!node) {
    toast(t('originalMissing'));
    return;
  }
  node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const bubble = node.querySelector('.bubble');
  if (bubble) {
    bubble.classList.remove('bubble__flash');
    void bubble.offsetWidth;
    bubble.classList.add('bubble__flash');
  }
}

/* ---------------------------------------- 11. Composer & reply ----- */
function autoResize() {
  if (!els.input) return;
  els.input.style.height = 'auto';
  els.input.style.height = `${Math.min(els.input.scrollHeight, 168)}px`;
}

function updateSendEnabled() {
  if (!els.sendBtn) return;
  const hasContent = Boolean(els.input.value.trim() || state.pendingImage);
  els.sendBtn.disabled = !state.activeCode || !hasContent;
}

function startReply(message) {
  if (message.pending || message.failed) return;
  state.replyTo = {
    id: message.id,
    display_name: message.display_name,
    body: message.body || null,
    has_image: Boolean(message.image_url),
    user_id: message.user_id
  };
  renderReplyBanner();
  els.input.focus({ preventScroll: true });
  if (isMobile()) els.feed.scrollTo({ top: els.feed.scrollHeight, behavior: 'smooth' });
}

function renderReplyBanner() {
  if (!els.replyBanner) return;
  const reply = state.replyTo;
  els.replyBanner.hidden = !reply;
  if (!reply) return;
  els.replyName.textContent = reply.display_name || '';
  els.replyText.textContent = reply.body ? truncate(reply.body, 140) : `📷 ${t('photo')}`;
}

function renderAttachPreview() {
  if (!els.attachPreview) return;
  const shot = state.pendingImage;
  els.attachPreview.hidden = !shot;
  if (!shot) {
    els.attachThumb.removeAttribute('src');
    els.attachMeta.textContent = '';
    return;
  }
  els.attachThumb.src = shot.previewUrl;
  els.attachMeta.textContent = `${formatBytes(shot.blob.size)} · ${shot.width}×${shot.height}`;
}

function insertEmoji(emoji) {
  const input = els.input;
  const start = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
  const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : input.value.length;
  input.value = input.value.slice(0, start) + emoji + input.value.slice(end);
  input.focus();
  input.setSelectionRange(start + emoji.length, start + emoji.length);
  autoResize();
  updateSendEnabled();
}

function buildEmojiPicker() {
  els.emojiPicker.textContent = '';
  EMOJIS.forEach((emoji) => {
    const button = el('button', { type: 'button', text: emoji, 'aria-label': emoji });
    button.addEventListener('click', () => insertEmoji(emoji));
    els.emojiPicker.append(button);
  });
}

function openEmoji() {
  els.emojiPicker.hidden = false;
  els.emojiBtn.setAttribute('aria-expanded', 'true');
}

function closeEmoji() {
  if (!els.emojiPicker) return;
  els.emojiPicker.hidden = true;
  els.emojiBtn.setAttribute('aria-expanded', 'false');
}

function toggleEmoji() {
  if (els.emojiPicker.hidden) openEmoji();
  else closeEmoji();
}

/* --------------------------------------------- 12. Views render ----- */
function renderSidebar() {
  if (!els.roomList) return;
  const query = state.search.trim().toLowerCase();
  els.roomList.textContent = '';

  const rooms = state.rooms.filter((room) => {
    if (!query) return true;
    const haystack = `${room.name} ${room.code} ${room.last ? room.last.body : ''}`.toLowerCase();
    return haystack.includes(query);
  });

  if (!state.rooms.length) {
    const empty = el('div', { class: 'rooms__empty' });
    empty.append(
      iconUse('#i-users', 'ico'),
      el('strong', { text: t('noRoomsTitle') }),
      el('p', { text: t('noRoomsHint') })
    );
    els.roomList.append(empty);
    return;
  }

  if (!rooms.length) {
    const empty = el('div', { class: 'rooms__empty' });
    empty.append(el('strong', { text: t('noResults') }), el('p', { text: t('searchPlaceholder') }));
    els.roomList.append(empty);
    return;
  }

  rooms.forEach((room) => {
    const active = room.code === state.activeCode;
    const members = state.presence.get(room.code);
    const online = members ? members.size : 0;

    const avatarWrap = el('span', { class: 'room__avatar' }, [
      avatarNode(room.name, colorFor(room.code), '', true)
    ]);
    if (online > 0) {
      avatarWrap.append(el('span', { class: 'room__presence', text: String(online), title: t('online', { n: online }) }));
    }

    const titleRow = el('div', { class: 'room__title' }, [
      el('span', { class: 'room__name', text: room.name, dir: 'auto' }),
      room.last ? el('span', { class: 'room__time', text: formatListTime(room.last.created_at) }) : null
    ]);

    let previewText = t('noMessages');
    if (room.last) {
      const own = state.me && room.last.user_id === state.me.user_id;
      const body = trash(room.last.body);
      previewText = `${own ? `${t('you')}: ` : ''}${body || `📷 ${t('photo')}`}`;
    } else {
      previewText = room.code;
    }

    const previewRow = el('div', { class: 'room__preview' }, [
      room.last && room.last.hasImage ? iconUse('#i-image', 'room__preview-ico') : null,
      el('span', { class: 'room__preview-text', text: previewText, dir: 'auto' })
    ]);

    const body = el('div', { class: 'room__body' }, [titleRow, previewRow]);

    const button = el('button', {
      class: 'room',
      type: 'button',
      'aria-current': active ? 'true' : 'false'
    });
    button.append(avatarWrap, body);
    if (room.unread > 0 && !active) {
      button.append(el('span', { class: 'room__badge', text: room.unread > 99 ? '99+' : String(room.unread) }));
    }
    button.addEventListener('click', () => openRoom(room.code));
    button.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      copyText(inviteUrl(room.code)).then((ok) => {
        if (ok) toast(t('inviteCopied'));
      });
    });

    els.roomList.append(button);
  });
}

function renderHeader() {
  const room = activeRoom();
  if (!room) {
    els.chatHeader.hidden = true;
    return;
  }
  els.chatHeader.hidden = false;
  els.chatTitle.textContent = room.name;
  els.chatTitle.dir = 'auto';

  const members = state.presence.get(room.code);
  const online = members ? members.size : 0;
  els.chatSubtitle.textContent = '';

  if (online > 0) {
    els.chatSubtitle.append(el('span', { class: 'online', text: t('online', { n: online }) }));
    els.chatSubtitle.append(el('span', { class: 'dot', text: '·' }));
  }
  els.chatSubtitle.append(document.createTextNode(`#${room.code}`));

  els.chatAvatar.textContent = initials(room.name);
  els.chatAvatar.style.background = colorFor(room.code);
}

function renderMembers() {
  if (!els.memberList) return;
  const members = state.presence.get(state.activeCode) || new Map();
  const list = [...members.values()].sort((a, b) => {
    const aSelf = state.me && a.user_id === state.me.user_id;
    const bSelf = state.me && b.user_id === state.me.user_id;
    if (aSelf === bSelf) return trash(a.display_name).localeCompare(trash(b.display_name));
    return aSelf ? -1 : 1;
  });

  els.onlineCount.textContent = String(list.length);
  els.memberList.textContent = '';

  list.forEach((member) => {
    const isSelf = state.me && member.user_id === state.me.user_id;
    const item = el('li');
    item.append(avatarNode(member.display_name, member.avatar_color));
    item.append(el('span', { text: member.display_name || '—', dir: 'auto' }));
    if (isSelf) item.append(el('span', { class: 'you', text: `(${t('you')})` }));
    item.append(el('span', { class: 'dot' }));
    els.memberList.append(item);
  });
}

/* --------------------------------------------- 13. Modals etc. ------ */
function showModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.hidden = false;
  const focusable = modal.querySelector('input:not([type="hidden"]), button');
  if (focusable) setTimeout(() => focusable.focus({ preventScroll: true }), 60);
}

function hideModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.hidden = true;
}

function closeTopLayer() {
  if (!els.lightbox.hidden) {
    closeLightbox();
    return true;
  }
  if (!els.emojiPicker.hidden) {
    closeEmoji();
    return true;
  }
  const openModal = [...document.querySelectorAll('.modal')].find(
    (modal) => !modal.hidden && modal.id !== 'onboardingModal'
  );
  if (openModal) {
    hideModal(openModal.id);
    return true;
  }
  return false;
}

function openLightbox(src, alt) {
  if (!src) return;
  els.lightboxImg.src = src;
  els.lightboxImg.alt = alt || t('photo');
  els.lightboxOpen.href = src;
  els.lightbox.hidden = false;
}

function closeLightbox() {
  els.lightbox.hidden = true;
  els.lightboxImg.removeAttribute('src');
}

function showFormError(node, message) {
  node.textContent = message;
  node.hidden = false;
}

function clearFormError(node) {
  node.textContent = '';
  node.hidden = true;
}

function openOnboarding(prefillCode) {
  state.draftColor = colorFor(uuid());
  els.roomCodeInput.value = prefillCode || '';
  renderSwatches();
  updateOnboardAvatar();
  clearFormError(els.onboardError);
  showModal('onboardingModal');
  setTimeout(() => els.nameInput.focus({ preventScroll: true }), 120);
}

function renderSwatches() {
  els.colorList.textContent = '';
  AVATAR_COLORS.forEach((color) => {
    const button = el('button', {
      class: 'swatch',
      type: 'button',
      role: 'radio',
      style: { background: color },
      'aria-checked': color === state.draftColor ? 'true' : 'false',
      'aria-label': color,
      title: color
    });
    button.addEventListener('click', () => {
      state.draftColor = color;
      renderSwatches();
      updateOnboardAvatar();
    });
    els.colorList.append(button);
  });
}

function updateOnboardAvatar() {
  const name = els.nameInput.value.trim();
  els.onboardAvatar.textContent = initials(name || '?');
  els.onboardAvatar.style.background = state.draftColor;
}

async function submitOnboarding(event) {
  event.preventDefault();
  const name = els.nameInput.value.trim().replace(/\s+/g, ' ');
  const code = normalizeCode(els.roomCodeInput.value);

  if (!name) {
    showFormError(els.onboardError, t('nameRequired'));
    els.nameInput.focus();
    return;
  }
  if (!ROOM_CODE_RE.test(code)) {
    showFormError(els.onboardError, t('invalidCode'));
    els.roomCodeInput.focus();
    return;
  }

  clearFormError(els.onboardError);
  els.onboardSubmit.disabled = true;

  state.me = {
    user_id: uuid(),
    display_name: name.slice(0, 40),
    avatar_color: state.draftColor,
    created_at: new Date().toISOString()
  };
  saveIdentity(state.me);
  state.rooms = [];
  saveRooms();
  hideModal('onboardingModal');

  try {
    await joinRoom(code, { open: true });
  } catch (error) {
    console.error(error);
    toast(friendlyError(error));
  } finally {
    els.onboardSubmit.disabled = false;
  }
}

function openRoomModal(prefill = '') {
  els.roomForm.reset();
  els.newCodeInput.value = prefill || '';
  els.newNameInput.value = '';
  clearFormError(els.roomError);
  showModal('roomModal');
  setTimeout(() => {
    (prefill ? els.newNameInput : els.newCodeInput).focus({ preventScroll: true });
  }, 80);
}

async function submitRoomForm(event) {
  event.preventDefault();
  const code = normalizeCode(els.newCodeInput.value);
  const name = els.newNameInput.value.trim();

  if (!ROOM_CODE_RE.test(code)) {
    showFormError(els.roomError, t('invalidCode'));
    els.newCodeInput.focus();
    return;
  }

  clearFormError(els.roomError);
  els.roomSubmit.disabled = true;
  try {
    await joinRoom(code, { name, open: true });
    hideModal('roomModal');
  } catch (error) {
    console.error(error);
    showFormError(els.roomError, friendlyError(error));
  } finally {
    els.roomSubmit.disabled = false;
  }
}

function openInfo() {
  const room = activeRoom();
  if (!room) return;
  els.infoName.textContent = room.name;
  els.infoCode.textContent = `#${room.code}`;
  els.infoAvatar.textContent = initials(room.name);
  els.infoAvatar.style.background = colorFor(room.code);
  els.inviteInput.value = inviteUrl(room.code);
  renderMembers();
  showModal('infoModal');
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (error) {
    /* fall through */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (error) {
    return false;
  }
}

async function copyInvite(code) {
  const ok = await copyText(inviteUrl(code));
  toast(ok ? t('inviteCopied') : inviteUrl(code));
  return ok;
}

async function leaveActiveRoom() {
  const room = activeRoom();
  if (!room) return;
  if (!window.confirm(t('leaveConfirm', { room: room.name }))) return;

  removeChannel(room.code);
  state.rooms = state.rooms.filter((item) => item.code !== room.code);
  saveRooms();
  try {
    localStorage.removeItem(LS.messages(room.code));
  } catch (error) {
    /* ignore */
  }
  state.messages = [];
  state.activeCode = null;
  state.replyTo = null;
  hideModal('infoModal');
  setChatVisible(false);
  renderSidebar();
  renderHeader();
  setView('list');
  toast(t('leftRoom'));
}

/* --------------------------------------------------- 14. Events ----- */
function cacheDom() {
  const ids = [
    'app', 'sidebar', 'themeColorMeta', 'langBtn', 'langLabel', 'themeBtn', 'themeIconMoon',
    'themeIconSun', 'searchInput', 'searchClear', 'roomList', 'newRoomBtn', 'chatMain',
    'chatHeader', 'backBtn', 'chatAvatar', 'chatTitle', 'chatSubtitle', 'inviteBtn', 'infoBtn',
    'chatPlaceholder', 'feed', 'searchBanner', 'searchBannerText', 'searchBannerClear',
    'messages', 'jumpBtn', 'composer', 'replyBanner', 'replyName', 'replyText', 'replyCancel',
    'attachPreview', 'attachThumb', 'attachMeta', 'attachRemove', 'emojiBtn', 'input',
    'attachBtn', 'sendBtn', 'fileInput', 'emojiPicker', 'dropOverlay', 'onboardingModal',
    'onboardingForm', 'onboardAvatar', 'nameInput', 'colorList', 'roomCodeInput', 'onboardError',
    'onboardSubmit', 'roomModal', 'roomForm', 'newCodeInput', 'newNameInput', 'roomError',
    'roomSubmit', 'generateCodeBtn', 'infoModal', 'infoAvatar', 'infoName', 'infoCode',
    'inviteInput', 'copyInviteBtn', 'onlineCount', 'memberList', 'leaveBtn', 'lightbox',
    'lightboxImg', 'lightboxClose', 'lightboxOpen', 'setupScreen', 'setupNote', 'toast'
  ];
  ids.forEach((id) => {
    els[id] = document.getElementById(id);
  });
}

function bindEvents() {
  els.themeBtn.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  els.langBtn.addEventListener('click', () => {
    applyLang(state.lang === 'ar' ? 'en' : 'ar');
  });

  els.searchInput.addEventListener('input', () => {
    state.search = els.searchInput.value;
    els.searchClear.hidden = !state.search;
    renderSidebar();
    if (state.activeCode) renderMessages({ keepScroll: true });
  });

  els.searchClear.addEventListener('click', () => {
    els.searchInput.value = '';
    state.search = '';
    els.searchClear.hidden = true;
    renderSidebar();
    if (state.activeCode) renderMessages({ keepScroll: true });
    els.searchInput.focus();
  });

  els.searchBannerClear.addEventListener('click', () => els.searchClear.click());

  els.newRoomBtn.addEventListener('click', () => openRoomModal(''));

  els.backBtn.addEventListener('click', () => {
    setView('list');
    els.input.blur();
  });

  els.inviteBtn.addEventListener('click', () => {
    if (state.activeCode) copyInvite(state.activeCode);
  });

  els.infoBtn.addEventListener('click', openInfo);

  els.composer.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
  });

  els.input.addEventListener('input', () => {
    autoResize();
    updateSendEnabled();
  });

  els.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendMessage();
    }
    if (event.key === 'Escape' && state.replyTo) {
      event.preventDefault();
      state.replyTo = null;
      renderReplyBanner();
    }
  });

  els.replyCancel.addEventListener('click', () => {
    state.replyTo = null;
    renderReplyBanner();
    els.input.focus({ preventScroll: true });
  });

  els.attachRemove.addEventListener('click', () => {
    clearPendingImage();
    renderAttachPreview();
    updateSendEnabled();
  });

  els.emojiBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleEmoji();
  });

  document.addEventListener('click', (event) => {
    if (els.emojiPicker.hidden) return;
    if (els.emojiPicker.contains(event.target) || els.emojiBtn.contains(event.target)) return;
    closeEmoji();
  });

  els.attachBtn.addEventListener('click', () => els.fileInput.click());

  els.fileInput.addEventListener('change', () => {
    if (els.fileInput.files && els.fileInput.files.length) handleFiles(els.fileInput.files);
    els.fileInput.value = '';
  });

  document.addEventListener('paste', (event) => {
    if (!state.activeCode || els.composer.hidden) return;
    const items = (event.clipboardData && event.clipboardData.items) || [];
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          handleFiles([file]);
          return;
        }
      }
    }
  });

  let dragDepth = 0;
  const hasFiles = (event) =>
    Boolean(event.dataTransfer) && Array.from(event.dataTransfer.types || []).includes('Files');

  els.chatMain.addEventListener('dragenter', (event) => {
    if (!hasFiles(event) || !state.activeCode) return;
    event.preventDefault();
    dragDepth += 1;
    els.dropOverlay.hidden = false;
  });

  els.chatMain.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });

  els.chatMain.addEventListener('dragleave', (event) => {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropOverlay.hidden = true;
  });

  els.chatMain.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    els.dropOverlay.hidden = true;
    if (!state.activeCode) {
      toast(t('pickRoomFirst'));
      return;
    }
    if (event.dataTransfer.files && event.dataTransfer.files.length) handleFiles(event.dataTransfer.files);
  });

  els.jumpBtn.addEventListener('click', () => scrollToBottom(true));

  els.feed.addEventListener('scroll', updateJumpButton, { passive: true });

  els.onboardingForm.addEventListener('submit', submitOnboarding);
  els.nameInput.addEventListener('input', updateOnboardAvatar);
  els.roomForm.addEventListener('submit', submitRoomForm);
  els.generateCodeBtn.addEventListener('click', () => {
    els.newCodeInput.value = randomCode();
    els.newNameInput.focus();
  });
  els.copyInviteBtn.addEventListener('click', async () => {
    const ok = await copyText(els.inviteInput.value);
    const label = ok ? t('copied') : t('copy');
    els.copyInviteBtn.textContent = label;
    setTimeout(() => {
      els.copyInviteBtn.textContent = t('copy');
    }, 1600);
  });
  els.leaveBtn.addEventListener('click', leaveActiveRoom);
  els.lightboxClose.addEventListener('click', closeLightbox);
  els.lightbox.addEventListener('click', (event) => {
    if (event.target === els.lightbox) closeLightbox();
  });

  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => hideModal(button.dataset.close));
  });

  document.querySelectorAll('.modal').forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal && modal.id !== 'onboardingModal') hideModal(modal.id);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeTopLayer();
    if (event.key === '/' && document.activeElement !== els.input && document.activeElement !== els.searchInput) {
      if (state.activeCode && !els.composer.hidden) {
        event.preventDefault();
        els.input.focus();
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sendRead(true);
  });
  window.addEventListener('focus', () => sendRead(true));

  window.addEventListener('offline', () => toast(t('offline')));
  window.addEventListener('online', () => sendRead(true));
}

/* ------------------------------------------------------ 15. Boot ---- */
function showSetup(reason) {
  els.setupScreen.hidden = false;
  if (reason === 'sdk') {
    const note = els.setupNote;
    note.removeAttribute('data-i18n');
    note.textContent = t('sdkMissing');
  }
  if (els.onboardingModal) els.onboardingModal.hidden = true;
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol === 'file:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./service-worker.js', { scope: './' })
      .catch((error) => console.warn('Service worker registration failed', error));
  });
}

async function startSession(invite) {
  renderSidebar();

  if (invite && !state.rooms.some((room) => room.code === invite)) {
    try {
      await joinRoom(invite, { open: true, quiet: true });
    } catch (error) {
      console.error(error);
      toast(friendlyError(error));
    }
    return;
  }

  state.rooms.forEach((room) => ensureChannel(room));
  refreshAllPreviews();

  if (invite) {
    await openRoom(invite, { quiet: true });
    return;
  }

  const lastCode = state.prefs.lastRoom;
  const last = state.rooms.find((room) => room.code === lastCode) || state.rooms[0];

  if (last && !isMobile()) {
    await openRoom(last.code, { quiet: true });
  } else if (!state.rooms.length) {
    renderHeader();
    setChatVisible(false);
    openRoomModal();
  } else {
    renderHeader();
    setChatVisible(false);
  }
}

function boot() {
  cacheDom();
  loadPrefs();
  applyTheme(state.theme, false);
  applyLang(state.lang, false);
  bindEvents();
  buildEmojiPicker();
  updateOnboardAvatar();
  registerServiceWorker();

  if (!IS_CONFIGURED) {
    showSetup('config');
    return;
  }

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    showSetup('sdk');
    return;
  }

  client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 10 } }
  });

  state.me = loadIdentity();
  state.rooms = state.me ? loadRooms(state.me.user_id) : [];
  state.peerRead = new Map(Object.entries(loadReads()));

  const invite = getInviteParam();

  if (!state.me) {
    renderSidebar();
    setChatVisible(false);
    openOnboarding(invite);
    return;
  }

  startSession(invite);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
