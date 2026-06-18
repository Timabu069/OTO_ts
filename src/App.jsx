import React, { useState, useEffect } from 'react';
import CalcPage from './components/CalcPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';

export default function App() {
  const [page, setPage] = useState('calc');
  const [reference, setReference] = useState({ status: 'loading' });

  // Загружаем справочник один раз при старте (из /data через серверную функцию).
  useEffect(() => {
    fetch('/api/reference')
      .then((r) => r.json())
      .then((d) => {
        if (d.found && d.index && d.index.length) {
          setReference({ status: 'ok', ...d });
        } else {
          setReference({ status: 'missing', ...d });
        }
      })
      .catch((e) => setReference({ status: 'error', error: e.message }));
  }, []);

  return (
    <>
      <header className="app-header">
        <div className="brand">
          <h1>Распределение транспортных затрат</h1>
          <span className="sub">АО «Казахтелеком» · транспортный блок</span>
        </div>
        <nav className="nav">
          <button
            className={page === 'calc' ? 'active' : ''}
            onClick={() => setPage('calc')}
          >
            Расчёт
          </button>
          <button
            className={page === 'settings' ? 'active' : ''}
            onClick={() => setPage('settings')}
          >
            Настройки
          </button>
        </nav>
      </header>

      <main className="container">
        {page === 'calc' ? (
          <CalcPage reference={reference} />
        ) : (
          <SettingsPage reference={reference} />
        )}
      </main>

      <footer className="foot">
        Внутренний инструмент · расчёт выполняется детерминированно, ИИ используется только
        для распознавания текста актов и маршрутов.
      </footer>
    </>
  );
}
