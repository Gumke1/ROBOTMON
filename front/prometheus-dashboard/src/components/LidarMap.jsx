import { useRef, useEffect, useState } from 'react';

export default function LidarMap({ state }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  // Состояние радиуса (в метрах). По умолчанию 5. Минимально 1 метр.
  const [range, setRange] = useState(5);

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    const W = container.offsetWidth;
    const H = container.offsetHeight;
    if (W === 0 || H === 0) return;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    const ctx = canvas.getContext('2d');

    // Проверяем текущую тему (отталкиваясь от атрибута в html)
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    // Задаем палитру в зависимости от темы
    const gridColor = isDark ? 'rgba(26,52,80,0.8)' : 'rgba(186, 230, 253, 0.8)';
    const textColor = isDark ? 'rgba(74,112,144,0.6)' : '#64748b';
    const robotColor = isDark ? '#00ff9d' : '#16a34a';
    const accentRGB = isDark ? '0,212,255' : '2,132,199'; // Для формирования rgba

    // Очищаем холст (фон будет прозрачным, просвечивая цвет панели из CSS)
    ctx.clearRect(0, 0, W, H);

    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.45;
    const pts = state?.lidar_points || [];

    // Читаем выбранный масштаб и переводим в миллиметры
    const maxDist = range * 1000;

    // Рисуем круговую сетку
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * i / 4, 0, Math.PI * 2);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Подписи метража
      ctx.fillStyle = textColor;
      ctx.font = '9px Share Tech Mono';
      const ringDistMeters = (maxDist * i / 4) / 1000;
      ctx.fillText(ringDistMeters.toFixed(1) + 'm', cx + R * i / 4 + 3, cy - 3);
    }

    // Рисуем оси
    ctx.strokeStyle = isDark ? 'rgba(26,52,80,0.5)' : 'rgba(186, 230, 253, 0.5)';
    ctx.lineWidth = 1;
    for (let a = 0; a < 360; a += 45) {
      const rad = (a - 90) * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rad) * R, cy + Math.sin(rad) * R);
      ctx.stroke();
    }

    // Рисуем точки лидара
    if (pts.length > 0) {
      ctx.beginPath();
      let first = true;
      for (const [ang, dist] of pts) {
        const r = (dist / maxDist) * R;
        const rad = (ang - 90) * Math.PI / 180;
        const px = cx + Math.cos(rad) * r;
        const py = cy + Math.sin(rad) * r;
        if (first) { ctx.moveTo(px, py); first = false; }
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(${accentRGB}, 0.05)`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${accentRGB}, 0.4)`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      for (const [ang, dist] of pts) {
        // Не рисуем точки, которые улетают слишком далеко за экран
        if (dist > maxDist * 1.5) continue;

        const r = (dist / maxDist) * R;
        const rad = (ang - 90) * Math.PI / 180;
        const px = cx + Math.cos(rad) * r;
        const py = cy + Math.sin(rad) * r;
        const intensity = Math.max(0, 1 - dist / maxDist);

        ctx.fillStyle = `rgba(${accentRGB}, ${0.4 + 0.6 * intensity})`;
        ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
      }
    }

    // Робот в центре
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = robotColor;
    ctx.shadowColor = robotColor;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Направление
    const yrad = ((state?.yaw || 0) - 90) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(yrad) * 22, cy + Math.sin(yrad) * 22);
    ctx.strokeStyle = robotColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [state, range]);

  // Стили для кнопок управления
  const btnStyle = {
    background: 'var(--bg3)', color: 'var(--accent)', border: '1px solid var(--border)', borderRadius: '3px',
    width: '20px', height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center',
    cursor: 'pointer', fontFamily: 'var(--mono)', fontSize: '14px', fontWeight: 'bold', transition: '0.2s'
  };

  return (
    <div ref={containerRef} className="canvas-wrapper">

      {/* ПАНЕЛЬ ВЫБОРА МАСШТАБА (+ / -) */}
      <div style={{ position: 'absolute', top: 5, right: 14, zIndex: 20, display: 'flex', gap: '6px', alignItems: 'center' }}>
        <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontFamily: 'var(--mono)', letterSpacing: '1px' }}>RANGE:</span>
        <button
          style={btnStyle}
          onClick={() => setRange(r => Math.max(1, r - 1))} // Меньше метров = ближе зум
          title="Приблизить"
        >-</button>
        <span style={{ fontSize: '12px', color: 'var(--accent)', fontFamily: 'var(--mono)', minWidth: '24px', textAlign: 'center' }}>
          {range}m
        </span>
        <button
          style={btnStyle}
          onClick={() => setRange(r => r + 1)} // Больше метров = дальше зум
          title="Отдалить"
        >+</button>
      </div>

      <canvas ref={canvasRef} className="main" />

      <div className="canvas-info" style={{ zIndex: 10 }}>
        {state?.lidar_points?.length || 0} pts
      </div>
    </div>
  );
}