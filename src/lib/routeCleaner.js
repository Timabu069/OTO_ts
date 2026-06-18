// Очистка маршрутов и нормализация населённых пунктов (Шаг 3 алгоритма).
// Чистый детерминированный код. ИИ здесь не используется.

// Латиница -> единое русское название. Расширяемая таблица.
const TRANSLIT_MAP = {
  astana: 'Астана',
  'nur-sultan': 'Астана',
  nursultan: 'Астана',
  almaty: 'Алматы',
  shymkent: 'Шымкент',
  kokshetau: 'Кокшетау',
  karaganda: 'Караганда',
  karagandy: 'Караганда',
  pavlodar: 'Павлодар',
  semey: 'Семей',
  oskemen: 'Усть-Каменогорск',
  'ust-kamenogorsk': 'Усть-Каменогорск',
  taraz: 'Тараз',
  aktobe: 'Актобе',
  atyrau: 'Атырау',
  aktau: 'Актау',
  oral: 'Уральск',
  uralsk: 'Уральск',
  kostanay: 'Костанай',
  kostanai: 'Костанай',
  kyzylorda: 'Кызылорда',
  petropavl: 'Петропавловск',
  petropavlovsk: 'Петропавловск',
  taldykorgan: 'Талдыкорган',
  turkestan: 'Туркестан',
  ekibastuz: 'Экибастуз',
  temirtau: 'Темиртау',
  zhezkazgan: 'Жезказган',
};

// Казахские варианты/падежи -> единое русское название.
const KZ_RU_MAP = {
  'нұр-сұлтан': 'Астана',
  астана: 'Астана',
  алматы: 'Алматы',
  шымкент: 'Шымкент',
  көкшетау: 'Кокшетау',
  кокшетау: 'Кокшетау',
  қарағанды: 'Караганда',
  караганда: 'Караганда',
  павлодар: 'Павлодар',
  семей: 'Семей',
  өскемен: 'Усть-Каменогорск',
  'усть-каменогорск': 'Усть-Каменогорск',
  тараз: 'Тараз',
  ақтөбе: 'Актобе',
  актобе: 'Актобе',
  атырау: 'Атырау',
  ақтау: 'Актау',
  актау: 'Актау',
  орал: 'Уральск',
  уральск: 'Уральск',
  қостанай: 'Костанай',
  костанай: 'Костанай',
  қызылорда: 'Кызылорда',
  кызылорда: 'Кызылорда',
  петропавл: 'Петропавловск',
  петропавловск: 'Петропавловск',
  талдықорған: 'Талдыкорган',
  талдыкорган: 'Талдыкорган',
  түркістан: 'Туркестан',
  туркестан: 'Туркестан',
};

// Район -> административный центр (Шаг 3, п.3). Расширяется по мере необходимости.
const RAYON_TO_CENTER = {
  'талгарский': 'Талгар',
  'талғар': 'Талгар',
  'илийский': 'Отеген батыр',
  'карасайский': 'Каскелен',
  'қарасай': 'Каскелен',
};

// Области, которые для центральных блоков уходят в «Астана» (Шаг 3).
const ASTANA_OBLAST_KEYS = [
  'вко', 'восточно-казахстан', 'шығыс қазақстан',
  'акмолин', 'ақмола',
  'караганд', 'қараганд', 'қарағанд',
  'жетису', 'жетісу',
  'ско', 'северо-казахстан', 'солтүстік қазақстан',
  'костанай', 'қостанай',
];

const CENTRAL_BLOCKS = [
  'ДИРЕКЦИЯ "ТЕЛЕКОМ КОМПЛЕКТ"',
  'ДИРЕКЦИЯ «ТЕЛЕКОМ КОМПЛЕКТ»',
  'КОРПОРАТИВНЫЙ УНИВЕРСИТЕТ',
  'ЦЕНТРАЛЬНЫЙ АППАРАТ АО "КАЗАХТЕЛЕКОМ"',
  'ЦЕНТРАЛЬНЫЙ АППАРАТ АО «КАЗАХТЕЛЕКОМ»',
  'ДИРЕКЦИЯ УПРАВЛЕНИЯ ПРОЕКТАМИ',
];

function normalizeBlock(s) {
  return (s || '').toString().trim().toUpperCase().replace(/\s+/g, ' ');
}

export function isCentralBlock(block) {
  const b = normalizeBlock(block);
  return CENTRAL_BLOCKS.some((cb) => normalizeBlock(cb) === b);
}

// Берём первую точку маршрута: текст до «—» или до перевода строки.
export function firstRoutePoint(raw) {
  if (raw == null) return '';
  let s = raw.toString();
  const dashIdx = s.indexOf('—');
  const nlIdx = s.search(/\r?\n/);
  let cut = s.length;
  if (dashIdx !== -1) cut = Math.min(cut, dashIdx);
  if (nlIdx !== -1) cut = Math.min(cut, nlIdx);
  return s.slice(0, cut).trim();
}

// Нормализация одного названия населённого пункта к единому русскому виду.
function normalizeCityToken(token) {
  if (!token) return '';
  const t = token.trim().toLowerCase().replace(/["'«».,]/g, '').trim();
  if (!t) return '';
  if (KZ_RU_MAP[t]) return KZ_RU_MAP[t];
  if (TRANSLIT_MAP[t]) return TRANSLIT_MAP[t];
  // Заглавная первая буква как запасной вариант
  return token.trim().replace(/["'«».,]/g, '').replace(/\s+/g, ' ').trim();
}

// Извлечение города по приоритетам Шага 3.
export function extractCity(routePoint) {
  if (!routePoint) return '';
  let s = routePoint.toString().trim();
  const low = s.toLowerCase();

  // 1) перед маркерами города областного значения: «Қ.Ә.» / «Г.А.»
  let m = s.match(/^(.*?)\s*(?:қ\.ә\.|г\.а\.)/i);
  if (m && m[1].trim()) {
    return normalizeCityToken(lastWord(m[1]));
  }

  // 2) перед «облысы» / «область»
  m = low.match(/(.*?)\s*(?:облысы|область)/i);
  if (m && m[1].trim()) {
    // район внутри области имеет приоритет п.3
    const rc = rayonCenter(s);
    if (rc) return rc;
    return normalizeCityToken(lastWord(m[1]));
  }

  // 3) район -> административный центр
  const rc = rayonCenter(s);
  if (rc) return rc;

  // Иначе: убрать улицы/дома/микрорайоны и взять первый осмысленный токен
  const cleaned = stripAddressNoise(s);
  const firstTok = cleaned.split(/[,\s]+/).filter(Boolean)[0] || cleaned;
  return normalizeCityToken(firstTok);
}

function rayonCenter(s) {
  const low = s.toLowerCase();
  if (!/(ауданы|район)/i.test(low)) return '';
  const m = low.match(/([\wа-яёқғүұһәіөң\-]+)\s*(?:ауданы|район)/i);
  if (m && m[1]) {
    const key = m[1].replace(/[«».,"']/g, '').trim();
    for (const [rk, center] of Object.entries(RAYON_TO_CENTER)) {
      if (key.startsWith(rk)) return center;
    }
  }
  return '';
}

function stripAddressNoise(s) {
  return s
    .replace(/\b(ул\.|улица|пр\.|проспект|д\.|дом|кв\.|мкр\.?|микрорайон|шоссе|переулок|пер\.)\b/gi, ' ')
    .replace(/\d+/g, ' ')
    .replace(/[«».,"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function lastWord(s) {
  const parts = s.replace(/[«».,"']/g, ' ').trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : s.trim();
}

// Является ли «город» одной из областей, уходящих в Астану для центральных блоков.
function isAstanaOblast(routePoint) {
  const low = (routePoint || '').toString().toLowerCase();
  return ASTANA_OBLAST_KEYS.some((k) => low.includes(k));
}

// Итоговая маршрутизация с учётом центральных блоков.
export function resolveRoute(rawRoute, block) {
  const point = firstRoutePoint(rawRoute);
  if (isCentralBlock(block)) {
    // принудительная маршрутизация центральных блоков
    if (isAstanaOblast(point)) return 'Астана';
    return 'Алматы';
  }
  const city = extractCity(point);
  return city || point;
}

export const _internal = {
  TRANSLIT_MAP, KZ_RU_MAP, RAYON_TO_CENTER, ASTANA_OBLAST_KEYS, CENTRAL_BLOCKS,
  normalizeCityToken, stripAddressNoise,
};
