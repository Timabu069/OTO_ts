import { test } from 'node:test';
import assert from 'node:assert';
import { runPipeline, distributeSums } from '../src/lib/calc.js';
import { resolveRoute, extractCity } from '../src/lib/routeCleaner.js';
import { buildReferenceIndex, _refInternal } from '../src/lib/reference.js';

test('распределение сумм: последняя строка = остаток, итог точный', () => {
  const groups = [
    { share: 33.333 },
    { share: 33.333 },
    { share: 33.334 },
  ];
  const out = distributeSums(groups, 100, 112);
  const sumNo = out.reduce((a, g) => a + g.sumNoVat, 0);
  const sumVat = out.reduce((a, g) => a + g.sumVat, 0);
  assert.strictEqual(Math.round(sumNo * 100) / 100, 100);
  assert.strictEqual(Math.round(sumVat * 100) / 100, 112);
});

test('очистка маршрута: латиница и казахский -> единое русское название', () => {
  assert.strictEqual(extractCity('Kokshetau'), 'Кокшетау');
  assert.strictEqual(extractCity('Көкшетау'), 'Кокшетау');
});

test('извлечение города перед «облысы»', () => {
  const c = extractCity('Ақмола облысы');
  assert.ok(c);
});

test('центральный блок: ВКО -> Астана, прочее -> Алматы', () => {
  const r1 = resolveRoute('Восточно-Казахстанская область — ул. Абая 10', 'КОРПОРАТИВНЫЙ УНИВЕРСИТЕТ');
  assert.strictEqual(r1, 'Астана');
  const r2 = resolveRoute('Алматинская область — мкр Самал', 'КОРПОРАТИВНЫЙ УНИВЕРСИТЕТ');
  assert.strictEqual(r2, 'Алматы');
});

test('бизнес-сфера = первый код после города', () => {
  assert.strictEqual(_refInternal.extractBusinessSphere('Астана 561B 562B'), '561B');
});

test('МВЗ накладных: только суффикс -NA', () => {
  assert.strictEqual(_refInternal.extractMvzNakl('56A1-BA-NA'), '56A1-BA-NA');
  assert.strictEqual(_refInternal.extractMvzNakl('56A1-BA'), '');
});

test('полный конвейер на синтетических данных', () => {
  const targets = [
    { plate: '111AAA02', sumNoVat: 100, sumVat: 112, works: 'тормоза' },
  ];
  const requests = [
    { 'Транспортное_средство': '111 AAA 02', 'Статус_заказа': 'Завершена', 'Маршрут': 'Алматы — ул. Абая', 'Блок': 'ЮР' },
    { 'Транспортное_средство': '111 AAA 02', 'Статус_заказа': 'Завершена', 'Маршрут': 'Алматы — пр. Достык', 'Блок': 'ЮР' },
    { 'Транспортное_средство': '111 AAA 02', 'Статус_заказа': 'Завершена', 'Маршрут': 'Астана — ул. Кенесары', 'Блок': 'ЦР' },
    { 'Транспортное_средство': '111 AAA 02', 'Статус_заказа': 'В работе', 'Маршрут': 'Тараз', 'Блок': 'ЮР' },
    { 'Транспортное_средство': '999 ZZZ 99', 'Статус_заказа': 'Завершена', 'Маршрут': 'Шымкент', 'Блок': 'ЮР' },
  ];
  const referenceIndex = buildReferenceIndex([
    { 'Блок': 'ЮР', 'Область': 'Алматы', 'Бизнес-сфера': '561B', 'МВЗ накладных расходов': '56A1-BA-NA', 'МВП': 'XXX' },
    { 'Блок': 'ЦР', 'Область': 'Астана', 'Бизнес-сфера': '562B', 'МВЗ накладных расходов': '56BA-NA', 'МВП': 'YYY' },
  ]);

  const { table, checks } = runPipeline({ targets, requests, referenceIndex });

  // игнорируется чужое ТС и незавершённые заявки -> 3 завершённые поездки целевого ТС
  const totalCount = table.reduce((a, r) => a + r['Количество заявок'], 0);
  assert.strictEqual(totalCount, 3);

  // суммы точные
  const sumNo = table.reduce((a, r) => a + r['Сумма без НДС'], 0);
  assert.strictEqual(Math.round(sumNo * 100) / 100, 100);

  // доли = 100
  assert.ok(checks.sharesSumTo100);

  // МВЗ только -NA
  assert.ok(table.every((r) => !r['МВЗ накладных расходов'] || /-NA$/i.test(r['МВЗ накладных расходов'])));

  // МВП нигде не просочился
  assert.ok(!JSON.stringify(table).includes('XXX'));
  assert.ok(!JSON.stringify(table).includes('YYY'));
});
