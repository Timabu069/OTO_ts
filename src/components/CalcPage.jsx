import React, { useState, useRef } from 'react';
import { runPipeline } from '../lib/calc.js';
import { exportToXlsx, readSheetRows } from '../lib/xlsx.js';

const OFF_TOPIC = 'Я специализируюсь только на распределении транспортных затрат. Пожалуйста, предоставьте данные для отчёта.';

const CHECK_LABELS = {
  onlyTargets: 'В расчёт взяты только целевые ТС из актов/чата',
  onlyCompleted: 'Все заявки отфильтрованы по статусу «Завершена»',
  routesCleaned: 'Маршруты очищены, языковые варианты объединены',
  mvzFromReference: 'МВЗ накладных расходов взяты из справочника (суффикс «-NA»)',
  sumsDistributed: 'Суммы распределены, последняя строка — остаток',
  sharesSumTo100: 'Сумма долей по каждому ТС = 100 %',
};

export default function CalcPage({ reference }) {
  const [actsText, setActsText] = useState('');
  const [requestsFile, setRequestsFile] = useState(null);
  const [requestsRows, setRequestsRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const fileInput = useRef(null);

  const refReady = reference.status === 'ok';

  async function handleRequestsFile(file) {
    setError('');
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const rows = readSheetRows(buf);
      if (!rows.length) throw new Error('Файл «Заявки» пуст или не распознан.');
      setRequestsFile(file);
      setRequestsRows(rows);
    } catch (e) {
      setError(e.message || 'Не удалось прочитать файл «Заявки».');
      setRequestsFile(null);
      setRequestsRows(null);
    }
  }

  async function handleCalculate() {
    setError('');
    setResult(null);

    if (!actsText.trim()) {
      setError('Вставьте текст дефектных актов / АВР или загрузите их.');
      return;
    }
    if (!requestsRows) {
      setError('Загрузите файл «Заявки».');
      return;
    }
    if (!refReady) {
      setError('Справочник МВЗ не загружен. Проверьте раздел «Настройки».');
      return;
    }

    setBusy(true);
    try {
      // Шаг 1 — парсинг актов через серверный ИИ-прокси
      setStage('Распознавание дефектных актов…');
      const resp = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: actsText }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Ошибка распознавания актов.');
      const targets = (data.targets || []).filter((t) => t && t.plate);
      if (!targets.length) throw new Error('Из актов не удалось извлечь ни одного ТС с суммой.');

      // Шаги 2–6 — детерминированный расчёт
      setStage('Фильтрация, группировка и распределение сумм…');
      const { table, checks } = runPipeline({
        targets,
        requests: requestsRows,
        referenceIndex: reference.index,
      });

      const allOk = Object.values(checks).every(Boolean);
      setResult({ table, checks, allOk });
    } catch (e) {
      setError(e.message || 'Ошибка расчёта.');
    } finally {
      setBusy(false);
      setStage('');
    }
  }

  function handleDownload() {
    if (!result || !result.table.length) return;
    exportToXlsx(result.table, 'Распределение_затрат.xlsx');
  }

  return (
    <>
      <h2 className="page-title">Расчёт распределения</h2>
      <p className="page-desc">
        Вставьте дефектные акты, загрузите файл «Заявки» и получите готовый Excel-файл
        распределения затрат.
      </p>

      {!refReady && (
        <div className="alert info">
          Справочник МВЗ ещё не подключён. Откройте «Настройки», чтобы проверить статус.
        </div>
      )}

      <div className="card">
        <h3>Дефектные акты / АВР</h3>
        <p className="hint">
          Вставьте текст актов: гос. номер ТС, сумма без НДС и с НДС, перечень работ/материалов.
        </p>
        <textarea
          value={actsText}
          onChange={(e) => setActsText(e.target.value)}
          placeholder="Например: 123 ABC 02 — замена тормозных колодок, сумма без НДС 85 000, с НДС 95 200…"
        />
      </div>

      <div className="card">
        <h3>Файл «Заявки»</h3>
        <p className="hint">Таблица поездок (.xlsx). Должны быть столбцы ТС и «Статус_заказа».</p>
        <div
          className={'dropzone' + (requestsFile ? ' has-file' : '')}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleRequestsFile(e.dataTransfer.files?.[0]);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInput.current?.click()}
        >
          {requestsFile ? (
            <span className="file-pill">✓ {requestsFile.name} · строк: {requestsRows?.length}</span>
          ) : (
            <span>Нажмите или перетащите сюда файл «Заявки» (.xlsx)</span>
          )}
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => handleRequestsFile(e.target.files?.[0])}
          />
        </div>
      </div>

      <div className="actions">
        <button className="btn btn-primary" onClick={handleCalculate} disabled={busy}>
          {busy ? 'Обработка…' : 'Рассчитать'}
        </button>
        {busy && (
          <span className="status-line">
            <span className="spinner" /> {stage}
          </span>
        )}
      </div>

      {error && <div className="alert error">{error}</div>}

      {result && (
        <div className="card" style={{ marginTop: 18 }}>
          <h3>Результат проверок</h3>
          <ul className="checklist">
            {Object.entries(CHECK_LABELS).map(([key, label]) => (
              <li key={key}>
                <span className={'badge ' + (result.checks[key] ? 'ok' : 'no')}>
                  {result.checks[key] ? '✓' : '✕'}
                </span>
                {label}
              </li>
            ))}
          </ul>

          {result.allOk ? (
            <>
              <div className="alert success">
                Расчёт выполнен успешно. Строк в итоговой таблице: {result.table.length}.
              </div>
              <div className="actions" style={{ marginTop: 14 }}>
                <button className="btn btn-gold" onClick={handleDownload}>
                  Скачать XLSX
                </button>
              </div>
            </>
          ) : (
            <div className="alert error">
              Не все проверки пройдены — файл не сформирован. Проверьте исходные данные
              (статусы заявок, соответствие ТС, справочник).
            </div>
          )}
        </div>
      )}
    </>
  );
}
