// Нормализация «Справочника МВЗ».
// Шаг 5: бизнес-сфера = первый код после названия города;
// МВЗ накладных расходов — строго столбец с суффиксом «-NA»; столбец «МВП» игнорируется.

function findKeyLike(keys, candidates) {
  for (const cand of candidates) {
    const lc = cand.toLowerCase();
    const hit = keys.find((k) => k.toLowerCase().includes(lc));
    if (hit) return hit;
  }
  return null;
}

// Бизнес-сфера: код вида 561B / 562B / 563B — первый код после названия города.
function extractBusinessSphere(value) {
  if (!value) return '';
  const s = value.toString();
  const m = s.match(/\b(\d{3}[A-ZА-Я])\b/);
  return m ? m[1] : s.trim();
}

// МВЗ накладных расходов — берём только значение с суффиксом «-NA».
function extractMvzNakl(value) {
  if (!value) return '';
  const s = value.toString();
  // ищем код, заканчивающийся на -NA (возможны коды вида 56A1-BA-NA, 56BA-NA)
  const m = s.match(/\b([A-ZА-Я0-9]+(?:-[A-ZА-Я0-9]+)*-NA)\b/i);
  if (m) return m[1];
  return /-na\b/i.test(s) ? s.trim() : '';
}

// rows — массив объектов из листа справочника (после SheetJS sheet_to_json).
export function buildReferenceIndex(rows) {
  if (!rows || !rows.length) return [];
  const keys = Object.keys(rows[0]);

  const kBlock = findKeyLike(keys, ['блок', 'block', 'подразделение']);
  const kArea = findKeyLike(keys, ['область', 'город', 'area', 'регион', 'населен']);
  const kSphere = findKeyLike(keys, ['бизнес-сфер', 'бизнес сфера', 'сфера', 'businesssphere', 'бизнес']);
  // столбец накладных расходов — НЕ «МВП»
  const kNakl = keys.find((k) => /наклад/i.test(k))
    || keys.find((k) => /-na\b/i.test(k))
    || findKeyLike(keys, ['мвз накладных', 'накладные', 'overhead']);

  const index = [];
  for (const r of rows) {
    const block = kBlock ? (r[kBlock] || '').toString().trim() : '';
    const area = kArea ? (r[kArea] || '').toString().trim() : '';
    const businessSphere = kSphere ? extractBusinessSphere(r[kSphere]) : '';
    const mvzNakl = kNakl ? extractMvzNakl(r[kNakl]) : '';
    if (!block && !area) continue;
    index.push({
      block,
      area,
      blockKey: block.toLowerCase().replace(/\s+/g, ' ').trim(),
      areaKey: area.toLowerCase().trim(),
      businessSphere,
      mvzNakl,
    });
  }
  return index;
}

export const _refInternal = { extractBusinessSphere, extractMvzNakl };
