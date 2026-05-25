import { useRef, useEffect, useState } from 'react';

export default function TrajectoryMap({ state, onClear }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [zoom, setZoom] = useState(10);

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

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? 'rgba(26,52,80,0.5)' : 'rgba(186, 230, 253, 0.8)';
    const traceColor = isDark ? 'rgba(0,212,255,0.6)' : 'rgba(2, 132, 199, 0.8)';
    const robotColor = isDark ? '#00ff9d' : '#16a34a';

    ctx.clearRect(0, 0, W, H);

    const traj = state?.trajectory || [];
    const currX = state?.x || 0;
    const currY = state?.y || 0;
    const rangeMeters = zoom;
    const dynScale = Math.min(W, H) / (rangeMeters * 2);
    const cx = W / 2;
    const cy = H / 2;

    // Сетка
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;

    const startX = Math.floor(currX - rangeMeters - 2);
    const endX = Math.ceil(currX + rangeMeters + 2);
    for (let x = startX; x <= endX; x++) {
       const px = cx + (x - currX) * dynScale;
       ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke();
    }

    const startY = Math.floor(currY - rangeMeters - 2);
    const endY = Math.ceil(currY + rangeMeters + 2);
    for (let y = startY; y <= endY; y++) {
       const py = cy - (y - currY) * dynScale;
       ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
    }

    // Траектория
    if (traj.length > 1) {
      ctx.beginPath();
      for (let i = 0; i < traj.length; i++) {
        const [tx, ty] = traj[i];
        const px = cx + (tx - currX) * dynScale;
        const py = cy - (ty - currY) * dynScale;

        // ВОТ ЗДЕСЬ ИСПРАВЛЕНА ОШИБКА (было ty, стало py)
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = traceColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Робот
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = robotColor;
    ctx.shadowColor = robotColor;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;

    const yrad = ((state?.yaw || 0) - 90) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(yrad) * 18, cy + Math.sin(yrad) * 18);
    ctx.strokeStyle = robotColor;
    ctx.lineWidth = 2;
    ctx.stroke();

  }, [state, zoom]);

  const btnStyle = {
    background: 'var(--bg3)', color: 'var(--accent)', border: '1px solid var(--border)', borderRadius: '3px',
    width: '20px', height: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center',
    cursor: 'pointer', fontFamily: 'var(--mono)', fontSize: '14px', fontWeight: 'bold'
  };

  return (
    <div ref={containerRef} className="canvas-wrapper">
      <div style={{ position: 'absolute', top: 5, left: 14, zIndex: 20, display: 'flex', gap: '6px', alignItems: 'center' }}>
        <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontFamily: 'var(--mono)', letterSpacing: '1px' }}>ZOOM:</span>
        <button style={btnStyle} onClick={() => setZoom(z => Math.max(1, z - 1))}>-</button>
        <span style={{ fontSize: '12px', color: 'var(--accent)', fontFamily: 'var(--mono)', minWidth: '32px', textAlign: 'center' }}>±{zoom}m</span>
        <button style={btnStyle} onClick={() => setZoom(z => z + 1)}>+</button>
      </div>
      <canvas ref={canvasRef} className="main" />
      <button className="btn-clear" onClick={onClear}>ОЧИСТИТЬ</button>
    </div>
  );
}