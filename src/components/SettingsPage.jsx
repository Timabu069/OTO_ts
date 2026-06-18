import React, { useState } from 'react';

export default function SettingsPage({ reference }) {
  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState(null);

  async function checkConnection() {
    setPinging(true);
    setPingResult(null);
    try {
      const resp = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'ping' }),
      });
      const data = await resp.json();
      if (resp.ok && data.ok) {
        setPingResult({ ok: true, msg: 'Соединение с ИИ-провайдером установлено.' });
      } else {
        setPingResult({ ok: false, msg: data.error || 'Не удалось подключиться.' });
      }
    } catch (e) {
      setPingResult({ ok: false, msg: e.message || 'Ошибка соединения.' });
    } finally {
      setPinging(false);
    }
  }

  const ref = reference || {};
  const refDot =
    ref.status === 'ok' ? 'ok' : ref.status === 'loading' ? 'idle' : 'no';

  return (
    <>
      <h2 className="page-title">Настройки</h2>
      <p className="page-desc">Состояние справочника и подключения к ИИ-провайдеру.</p>

      <div className="card">
        <h3>Справочник МВЗ</h3>
        <p className="hint">
          Справочник не загружается через интерфейс. Файл лежит в проекте по пути{' '}
          <code>/data/spravochnik.xlsx</code> и читается автоматически при запуске.
          Чтобы обновить его — замените файл в репозитории и переразверните сайт.
        </p>

        <div className="status-line" style={{ marginBottom: 10 }}>
          <span className={'dot ' + refDot} />
          {ref.status === 'loading' && 'Проверка справочника…'}
          {ref.status === 'ok' && 'Справочник найден и прочитан.'}
          {ref.status === 'missing' && 'Файл справочника не найден.'}
          {ref.status === 'error' && 'Ошибка чтения справочника.'}
        </div>

        {ref.status === 'ok' && (
          <div className="kv">
            <span className="k">Путь</span>
            <span>/data/spravochnik.xlsx</span>
            <span className="k">Строк прочитано</span>
            <span>{ref.rowsCount}</span>
            <span className="k">Записей в индексе</span>
            <span>{ref.indexCount}</span>
          </div>
        )}

        {(ref.status === 'missing' || ref.status === 'error') && ref.error && (
          <div className="alert error">{ref.error}</div>
        )}
      </div>

      <div className="card">
        <h3>ИИ-провайдер</h3>
        <p className="hint">
          Ключ доступа хранится только на сервере (переменные окружения{' '}
          <code>AI_API_BASE_URL</code>, <code>AI_API_KEY</code>, <code>AI_MODEL</code>) и не
          передаётся в браузер. Здесь можно проверить соединение.
        </p>
        <div className="actions">
          <button className="btn btn-ghost" onClick={checkConnection} disabled={pinging}>
            {pinging ? 'Проверка…' : 'Проверить соединение'}
          </button>
          {pinging && <span className="spinner" />}
        </div>
        {pingResult && (
          <div className={'alert ' + (pingResult.ok ? 'success' : 'error')}>
            {pingResult.msg}
          </div>
        )}
      </div>
    </>
  );
}
