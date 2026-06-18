// Чтение «Справочника МВЗ» из файла в директории проекта (/data/spravochnik.xlsx).
// Файл кладёт владелец сайта вручную. Пользователи ничего не загружают.
// Возвращает нормализованный индекс справочника + статус.

import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import { buildReferenceIndex } from '../src/lib/reference.js';

const CANDIDATE_PATHS = [
  path.join(process.cwd(), 'data', 'spravochnik.xlsx'),
  path.join(process.cwd(), 'public', 'data', 'spravochnik.xlsx'),
];

function locateFile() {
  for (const p of CANDIDATE_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export default async function handler(req, res) {
  const file = locateFile();
  if (!file) {
    res.status(200).json({
      found: false,
      rowsCount: 0,
      error: 'Файл справочника не найден. Поместите его по пути /data/spravochnik.xlsx в проекте.',
      index: [],
    });
    return;
  }
  try {
    const buf = fs.readFileSync(file);
    const wb = XLSX.read(buf, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    const index = buildReferenceIndex(rows);
    res.status(200).json({
      found: true,
      rowsCount: rows.length,
      indexCount: index.length,
      index,
    });
  } catch (e) {
    res.status(200).json({
      found: true,
      rowsCount: 0,
      error: 'Не удалось прочитать справочник: ' + (e.message || 'ошибка'),
      index: [],
    });
  }
}
