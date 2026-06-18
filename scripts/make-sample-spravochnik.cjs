// Генерация шаблона справочника МВЗ: node scripts/make-sample-spravochnik.cjs
// Создаёт data/spravochnik.template.xlsx с нужными столбцами и примерами строк.
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

const rows = [
  { 'Блок': 'ЮР', 'Область': 'Алматы', 'Бизнес-сферы': 'Алматы 561B 562B', 'МВЗ накладных расходов': '56A1-BA-NA', 'МВП': '56A1-BA-MP' },
  { 'Блок': 'ЦР', 'Область': 'Астана', 'Бизнес-сферы': 'Астана 562B', 'МВЗ накладных расходов': '56BA-NA', 'МВП': '56BA-MP' },
  { 'Блок': 'КОРПОРАТИВНЫЙ УНИВЕРСИТЕТ', 'Область': 'Астана', 'Бизнес-сферы': 'Астана 562B', 'МВЗ накладных расходов': '56KU-NA', 'МВП': '56KU-MP' },
];

const ws = XLSX.utils.json_to_sheet(rows);
ws['!cols'] = [{ wch: 32 }, { wch: 22 }, { wch: 26 }, { wch: 22 }, { wch: 18 }];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Справочник');

const out = path.join(process.cwd(), 'data', 'spravochnik.template.xlsx');
fs.mkdirSync(path.dirname(out), { recursive: true });
XLSX.writeFile(wb, out);
console.log('Шаблон создан:', out);
console.log('Заполните и сохраните как data/spravochnik.xlsx');
