// Экспорт итоговой таблицы в .xlsx (Шаг экспорта).
import * as XLSX from 'xlsx';

const COLUMNS = [
  '№',
  'Транспортное_средство',
  'Блок',
  'Маршрут точка А',
  'Количество заявок',
  'Доля по ТС',
  'Бизнес-сферы',
  'МВЗ накладных расходов',
  'Сумма без НДС',
  'Сумма с НДС',
  'Примечания (виды работ/материалы)',
];

export function exportToXlsx(table, fileName = 'Распределение_затрат.xlsx') {
  const ws = XLSX.utils.json_to_sheet(table, { header: COLUMNS });

  // ширины колонок
  ws['!cols'] = [
    { wch: 5 },   // №
    { wch: 18 },  // ТС
    { wch: 32 },  // Блок
    { wch: 18 },  // Маршрут
    { wch: 16 },  // Кол-во
    { wch: 12 },  // Доля
    { wch: 14 },  // Бизнес-сферы
    { wch: 22 },  // МВЗ
    { wch: 16 },  // Сумма без НДС
    { wch: 16 },  // Сумма с НДС
    { wch: 40 },  // Примечания
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Распределение');
  XLSX.writeFile(wb, fileName);
}

// Чтение листа из ArrayBuffer (для файла «Заявки» на клиенте).
export function readSheetRows(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const first = wb.SheetNames[0];
  const ws = wb.Sheets[first];
  return XLSX.utils.sheet_to_json(ws, { defval: '' });
}
