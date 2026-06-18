// Ядро расчёта распределения транспортных затрат.
// Полностью детерминированный код — без ИИ. Реализует Шаги 1, 2, 4, 5, 6 алгоритма.

import { resolveRoute } from './routeCleaner.js';

// --- Утилиты ---

// Нормализация гос. номера для сопоставления (убираем пробелы/регистр).
export function normPlate(p) {
  return (p || '').toString().toUpperCase().replace(/\s+/g, '').trim();
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

// Гибкий поиск имени колонки по списку синонимов.
function findKey(row, candidates) {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const lc = cand.toLowerCase();
    const hit = keys.find((k) => k.toLowerCase().replace(/\s+/g, '_') === lc.replace(/\s+/g, '_'));
    if (hit) return hit;
  }
  // частичное совпадение
  for (const cand of candidates) {
    const lc = cand.toLowerCase();
    const hit = keys.find((k) => k.toLowerCase().includes(lc));
    if (hit) return hit;
  }
  return null;
}

const COL = {
  plate: ['Транспортное_средство', 'ТС', 'Гос_номер', 'Госномер', 'Гос. номер', 'Номер'],
  status: ['Статус_заказа', 'Статус', 'Status'],
  route: ['Маршрут', 'Точка_А', 'Маршрут точка А', 'Route'],
  block: ['Блок', 'Block', 'Подразделение'],
  date: ['Дата', 'Дата_завершения', 'Дата завершения', 'Date'],
};

const COMPLETED = 'завершена';

// --- Шаг 2: фильтрация заявок ---

export function filterRequests(requests, targetPlates) {
  if (!requests || !requests.length) return { rows: [], colMap: {} };
  const sample = requests[0];
  const colMap = {
    plate: findKey(sample, COL.plate),
    status: findKey(sample, COL.status),
    route: findKey(sample, COL.route),
    block: findKey(sample, COL.block),
    date: findKey(sample, COL.date),
  };
  if (!colMap.plate) throw new Error('В файле «Заявки» не найден столбец с транспортным средством.');
  if (!colMap.status) throw new Error('В файле «Заявки» не найден столбец «Статус_заказа».');

  const targetSet = new Set(targetPlates.map(normPlate));

  const rows = requests.filter((r) => {
    const plate = normPlate(r[colMap.plate]);
    const status = (r[colMap.status] || '').toString().trim().toLowerCase();
    return targetSet.has(plate) && status === COMPLETED;
  });

  return { rows, colMap };
}

// Ограничение: последние 100 завершённых поездок по каждому ТС (Шаг 2).
export function limitLast100(rows, colMap) {
  const byPlate = new Map();
  for (const r of rows) {
    const plate = normPlate(r[colMap.plate]);
    if (!byPlate.has(plate)) byPlate.set(plate, []);
    byPlate.get(plate).push(r);
  }
  const result = [];
  for (const [, list] of byPlate) {
    let arr = list;
    if (colMap.date) {
      arr = [...list].sort((a, b) => {
        const da = new Date(a[colMap.date]).getTime() || 0;
        const db = new Date(b[colMap.date]).getTime() || 0;
        return da - db;
      });
    }
    if (arr.length > 100) arr = arr.slice(arr.length - 100);
    result.push(...arr);
  }
  return result;
}

// --- Шаг 4: группировка и подсчёт долей ---

export function groupAndCount(rows, colMap) {
  // ключ группы: plate||block||route
  const groups = new Map();
  const totalByPlate = new Map();

  for (const r of rows) {
    const plate = normPlate(r[colMap.plate]);
    const block = colMap.block ? (r[colMap.block] || '').toString().trim() : '';
    const route = resolveRoute(colMap.route ? r[colMap.route] : '', block);
    const key = `${plate}||${block}||${route}`;

    if (!groups.has(key)) {
      groups.set(key, { plate, block, route, count: 0 });
    }
    groups.get(key).count += 1;
    totalByPlate.set(plate, (totalByPlate.get(plate) || 0) + 1);
  }

  const result = [];
  for (const g of groups.values()) {
    const total = totalByPlate.get(g.plate) || 1;
    result.push({ ...g, totalForPlate: total, share: (g.count / total) * 100 });
  }
  // упорядочим по ТС, затем по убыванию количества
  result.sort((a, b) => (a.plate < b.plate ? -1 : a.plate > b.plate ? 1 : b.count - a.count));
  return { groups: result, totalByPlate };
}

// --- Шаг 5: сопоставление со справочником МВЗ ---

// Справочник нормализуется в массив записей { block, area, businessSphere, mvzNakl }.
// Поиск по блоку + области/городу.
export function matchReference(group, referenceIndex) {
  const blockKey = (group.block || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const areaKey = (group.route || '').toLowerCase().trim();

  // точное совпадение блок+область
  let hit = referenceIndex.find(
    (e) => e.blockKey === blockKey && e.areaKey === areaKey
  );
  // только по области
  if (!hit) hit = referenceIndex.find((e) => e.areaKey === areaKey);
  // частичное по области
  if (!hit) hit = referenceIndex.find((e) => areaKey && e.areaKey.includes(areaKey));

  return {
    businessSphere: hit ? hit.businessSphere : '',
    mvzNakl: hit ? hit.mvzNakl : '',
  };
}

// --- Шаг 6: распределение сумм с корректировкой остатка ---

export function distributeSums(groupsForPlate, sumNoVat, sumVat) {
  // groupsForPlate — массив групп одного ТС (в порядке вывода)
  const n = groupsForPlate.length;
  const out = [];
  let accNo = 0;
  let accVat = 0;
  for (let i = 0; i < n; i++) {
    const g = groupsForPlate[i];
    let valNo, valVat;
    if (i === n - 1) {
      // последняя строка — остаток
      valNo = round2(sumNoVat - accNo);
      valVat = round2(sumVat - accVat);
    } else {
      valNo = round2((sumNoVat * g.share) / 100);
      valVat = round2((sumVat * g.share) / 100);
      accNo = round2(accNo + valNo);
      accVat = round2(accVat + valVat);
    }
    out.push({ ...g, sumNoVat: valNo, sumVat: valVat });
  }
  return out;
}

// --- Главный конвейер ---

// targets: [{ plate, sumNoVat, sumVat, works }]
// requests: массив строк файла «Заявки»
// referenceIndex: нормализованный справочник
export function runPipeline({ targets, requests, referenceIndex }) {
  const checks = {
    onlyTargets: false,
    onlyCompleted: false,
    routesCleaned: false,
    mvzFromReference: false,
    sumsDistributed: false,
    sharesSumTo100: false,
  };

  if (!targets || !targets.length) {
    throw new Error('Не определены целевые ТС из дефектных актов/АВР.');
  }
  const targetPlates = targets.map((t) => t.plate);

  // Шаг 2
  const { rows: filtered, colMap } = filterRequests(requests, targetPlates);
  checks.onlyTargets = true;
  checks.onlyCompleted = true;
  if (!filtered.length) {
    throw new Error('После фильтрации (целевые ТС + статус «Завершена») не осталось заявок.');
  }
  const limited = limitLast100(filtered, colMap);

  // Шаг 4
  const { groups } = groupAndCount(limited, colMap);
  checks.routesCleaned = true;

  // Шаг 5
  let anyMvz = false;
  const enriched = groups.map((g) => {
    const ref = matchReference(g, referenceIndex);
    if (ref.mvzNakl) anyMvz = true;
    return { ...g, ...ref };
  });
  checks.mvzFromReference = anyMvz;

  // Шаг 6 — по каждому ТС отдельно
  const targetByPlate = new Map(targets.map((t) => [normPlate(t.plate), t]));
  const finalRows = [];
  const platesOrder = [...new Set(enriched.map((g) => g.plate))];

  for (const plate of platesOrder) {
    const t = targetByPlate.get(plate) || { sumNoVat: 0, sumVat: 0, works: '' };
    const groupsForPlate = enriched.filter((g) => g.plate === plate);
    const distributed = distributeSums(groupsForPlate, Number(t.sumNoVat) || 0, Number(t.sumVat) || 0);
    for (const d of distributed) {
      finalRows.push({ ...d, works: t.works || '' });
    }
  }
  checks.sumsDistributed = true;

  // проверка суммы долей = 100% по каждому ТС
  checks.sharesSumTo100 = platesOrder.every((plate) => {
    const sum = enriched
      .filter((g) => g.plate === plate)
      .reduce((acc, g) => acc + g.share, 0);
    return Math.abs(sum - 100) < 0.01;
  });

  // финальная таблица со столбцами по ТЗ
  const table = finalRows.map((r, idx) => ({
    '№': idx + 1,
    'Транспортное_средство': r.plate,
    'Блок': r.block,
    'Маршрут точка А': r.route,
    'Количество заявок': r.count,
    'Доля по ТС': round2(r.share),
    'Бизнес-сферы': r.businessSphere || '',
    'МВЗ накладных расходов': r.mvzNakl || '',
    'Сумма без НДС': r.sumNoVat,
    'Сумма с НДС': r.sumVat,
    'Примечания (виды работ/материалы)': r.works || '',
  }));

  return { table, checks };
}
