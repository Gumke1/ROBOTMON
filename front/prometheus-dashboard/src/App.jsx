import { useState, useEffect, useRef } from 'react';
import { Responsive } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';

import { useRobotState } from './hooks/useRobotState.js';
import LidarMap from './components/LidarMap.jsx';
import Robot3D from './components/Robot3D.jsx';
import TrajectoryMap from './components/TrajectoryMap.jsx';
import { Horizon, Compass } from './components/Instruments.jsx';

// 🚀 НАШ СОБСТВЕННЫЙ ПРОВАЙДЕР ШИРИНЫ (Защита от багов Vite)
const ResponsiveGridLayout = (props) => {
  const [width, setWidth] = useState(1200);
  const gridRef = useRef(null);

  useEffect(() => {
    if (!gridRef.current) return;
    const observer = new ResizeObserver((entries) => {
      setWidth(entries[0].contentRect.width);
    });
    observer.observe(gridRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={gridRef} style={{ width: '100%', height: '100%' }}>
      <Responsive width={width} {...props} />
    </div>
  );
};

// --- Макет сетки ---
const initialLayouts = {
  lg: [
    { i: 'telemetry', x: 0, y: 0, w: 2, h: 4 },
    { i: 'battery', x: 0, y: 4, w: 2, h: 3 },
    { i: 'coords', x: 0, y: 7, w: 2, h: 2 },
    { i: 'modules', x: 2, y: 0, w: 2, h: 5 },
    { i: 'controls', x: 2, y: 5, w: 2, h: 4 },
    { i: '3d-view', x: 4, y: 0, w: 4, h: 4 },
    { i: 'lidar-map', x: 4, y: 4, w: 4, h: 5 },
    { i: 'trajectory', x: 8, y: 0, w: 4, h: 5 },
    { i: 'horizon', x: 8, y: 5, w: 2, h: 4 },
    { i: 'compass', x: 10, y: 5, w: 2, h: 4 },
    { i: 'sensors', x: 8, y: 9, w: 4, h: 2 }
  ]
};

export default function App() {
  const { state, sendCommand } = useRobotState();
  const [time, setTime] = useState('--:--:--');

  // Состояние для Светлой/Темной темы (по умолчанию светлая - false)
  const [isDark, setIsDark] = useState(false);

  // Часы
  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setTime([d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':'));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Функция переключения темы
  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    document.documentElement.setAttribute('data-theme', newTheme ? 'dark' : 'light');
  };

  // Экран загрузки
  if (!state) {
    return (
      <div style={{
        background: 'var(--bg)', color: 'var(--text)', height: '100vh',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: 'monospace', fontSize: '16px', fontWeight: 'bold'
      }}>
        СИНХРОНИЗАЦИЯ С СЕРВЕРОМ РОБОТА...
      </div>
    );
  }

  return (
    <div id="app">
      <header>
        <div className="logo">ROBOT<span>MON</span></div>
        {state.demo_mode && <div id="demo-badge" style={{ color: 'var(--warn)', fontSize: '10px', fontFamily: 'var(--mono)', border: '1px solid var(--warn)', padding: '2px 6px', borderRadius: '3px' }}>⚠ DEMO</div>}

        <div className="status-bar">
          {/* КНОПКА СМЕНЫ ТЕМЫ */}
          <button onClick={toggleTheme} className="btn-outline" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {isDark ? '☀ СВЕТЛАЯ' : '☾ ТЕМНАЯ'}
          </button>

          <div className={`status-dot ${state.connected ? 'online' : ''}`}></div>
          <div id="status-text">{state.connected ? 'ONLINE' : 'OFFLINE'}</div>
          <div className="clock">{time}</div>
        </div>
      </header>

      <div className="dashboard-container">
        <ResponsiveGridLayout
          className="layout"
          layouts={initialLayouts}
          breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
          cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
          rowHeight={60}
          margin={[6, 6]}
          draggableHandle=".drag-handle"
        >
          {/* ТЕЛЕМЕТРИЯ */}
          <div key="telemetry" className="panel">
            <div className="panel-title drag-handle">Телеметрия</div>
            <div className="panel-body">
              <div className="metric"><div className="metric-label">Скорость</div><div className="metric-value">{(state.speed ?? 0).toFixed(3)}</div><div className="metric-unit">м/с</div></div>
              <div className="metric"><div className="metric-label">Наклон</div><div className="metric-value">{(state.tilt ?? 0).toFixed(2)}</div><div className="metric-unit">°</div></div>
              <div className="metric"><div className="metric-label">Курс</div><div className="metric-value">{(state.yaw ?? 0).toFixed(2)}</div><div className="metric-unit">°</div></div>
            </div>
          </div>

          {/* АККУМУЛЯТОР */}
          <div key="battery" className="panel">
            <div className="panel-title drag-handle">Аккумулятор</div>
            <div className="panel-body">
              <div className="metric"><div className="metric-label">Заряд</div><div className="metric-value">{(state.battery ?? 100).toFixed(1)}</div><div className="metric-unit">%</div></div>
              <div className="battery-bar"><div className="battery-fill" style={{ width: `${state.battery ?? 100}%` }}></div></div>
            </div>
          </div>

          {/* КООРДИНАТЫ */}
          <div key="coords" className="panel">
            <div className="panel-title drag-handle">Координаты</div>
            <div className="panel-body coords">
              <div className="coord-box"><div className="lbl">X</div><div className="val">{(state.x ?? 0).toFixed(3)}</div></div>
              <div className="coord-box"><div className="lbl">Y</div><div className="val">{(state.y ?? 0).toFixed(3)}</div></div>
            </div>
          </div>

          {/* МОДУЛИ */}
          <div key="modules" className="panel">
            <div className="panel-title drag-handle">Модули</div>
            <div className="panel-body" style={{ overflowY: 'auto' }}>
              {Object.keys(state.modules || {}).map(mod => (
                <div className="module-row" key={mod}>
                  <span className="module-name">{mod.toUpperCase()}</span>
                  <label className="toggle">
                    <input type="checkbox" checked={!!state.modules[mod]} onChange={(e) => sendCommand(`/api/set_module?name=${mod}&val=${e.target.checked ? 1 : 0}`)} />
                    <span className="toggle-track"></span><span className="toggle-thumb"></span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* УПРАВЛЕНИЕ */}
          <div key="controls" className="panel">
            <div className="panel-title drag-handle">Управление</div>
            <div className="panel-body" style={{ gap: '10px' }}>
              {[1, 2, 3, 4].map(num => (
                <div className="control-group" key={num}>
                  <div className="control-label"><span>Set {num}</span></div>
                  <input type="range" min={num === 2 ? -500 : num === 1 ? -1000 : 0} max={num === 2 ? 500 : 1000} defaultValue={state.setters?.[`set${num}`] || 0} onMouseUp={(e) => sendCommand(`/api/set_control?num=${num}&val=${e.target.value}`)} />
                </div>
              ))}
            </div>
          </div>

          {/* ХОЛСТЫ ВИЗУАЛИЗАЦИИ */}
          <div key="3d-view" className="panel">
            <div className="panel-title drag-handle" style={{ position: 'absolute', top: 10, left: 14, zIndex: 10, border: 'none', background: 'transparent' }}>3D VIEW</div>
            <Robot3D state={state} />
          </div>

          <div key="lidar-map" className="panel">
            <div className="panel-title drag-handle" style={{ position: 'absolute', top: 10, left: 14, zIndex: 10, border: 'none', background: 'transparent' }}>LIDAR</div>
            <LidarMap state={state} />
          </div>

          <div key="trajectory" className="panel">
            <div className="panel-title drag-handle" style={{ position: 'absolute', top: 10, left: 14, zIndex: 10, border: 'none', background: 'transparent' }}>TRAJECTORY</div>
            <TrajectoryMap state={state} onClear={() => sendCommand('/api/reset_trajectory')} />
          </div>

          <div key="horizon" className="panel">
            <div className="panel-title drag-handle">Горизонт</div>
            <div className="panel-body" style={{ padding: 0 }}><Horizon tilt={state.tilt ?? 0} /></div>
          </div>

          <div key="compass" className="panel">
            <div className="panel-title drag-handle">Компас</div>
            <div className="panel-body" style={{ padding: 0 }}><Compass yaw={state.yaw ?? 0} /></div>
          </div>

          <div key="sensors" className="panel">
            <div className="panel-title drag-handle">Сенсоры</div>
            <div className="panel-body" style={{ padding: 0 }}>
              <div className="sensors-container">
                <div className="sensor-item"><div className="sensor-name">LIDAR</div><div className={`sensor-status ${state.modules?.lidar ? 'ok' : 'warn'}`}>{state.modules?.lidar ? 'OK' : 'OFF'}</div></div>
                <div className="sensor-item"><div className="sensor-name">IMU</div><div className={`sensor-status ${state.connected ? 'ok' : 'error'}`}>{state.connected ? 'OK' : 'ERR'}</div></div>
                <div className="sensor-item"><div className="sensor-name">WIFI</div><div className={`sensor-status ${state.connected ? 'ok' : 'error'}`}>{state.connected ? 'OK' : 'ERR'}</div></div>
                <div className="sensor-item"><div className="sensor-name">BATT</div><div className={`sensor-status ${state.battery > 20 ? 'ok' : 'error'}`}>{state.battery > 20 ? 'OK' : 'LOW'}</div></div>
              </div>
            </div>
          </div>
        </ResponsiveGridLayout>
      </div>
    </div>
  );
}