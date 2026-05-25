import { useRef, useEffect } from 'react';

export function Horizon({ tilt = 0 }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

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

    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    const tiltRad = tilt * Math.PI / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);

    const diag = Math.sqrt(W * W + H * H);
    ctx.fillStyle = 'rgba(0,40,70,0.8)';
    ctx.fillRect(-diag, -diag, diag * 2, diag);
    ctx.fillStyle = 'rgba(30,60,0,0.5)';
    ctx.fillRect(-diag, 0, diag * 2, diag);

    ctx.strokeStyle = 'rgba(0,212,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-diag, 0); ctx.lineTo(diag, 0);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#00ff9d';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 8, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 20, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6); ctx.stroke();

    ctx.fillStyle = 'rgba(74,112,144,0.9)';
    ctx.font = '12px Share Tech Mono';
    ctx.fillText(tilt.toFixed(1) + '°', 10, 20);
  }, [tilt]);

  return <div ref={containerRef} className="canvas-wrapper"><canvas ref={canvasRef} className="main"/></div>;
}

export function Compass({ yaw = 0 }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const W = container.offsetWidth;
    const H = container.offsetHeight;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) / 2 - 20;

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#1a3450';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let i = 0; i < 36; i++) {
      const a = (i * 10 - 90) * Math.PI / 180;
      const inner = i % 9 === 0 ? R - 14 : i % 3 === 0 ? R - 8 : R - 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * (R - 1), cy + Math.sin(a) * (R - 1));
      ctx.strokeStyle = i % 9 === 0 ? '#00d4ff' : '#1a3450';
      ctx.lineWidth = i % 9 === 0 ? 2 : 1;
      ctx.stroke();
    }

    const dirs = ['N', 'E', 'S', 'W'];
    ctx.font = 'bold 12px Rajdhani';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      const a = (i * 90 - yaw - 90) * Math.PI / 180;
      const r2 = R - 20;
      ctx.fillStyle = dirs[i] === 'N' ? '#ff3d3d' : '#4a7090';
      ctx.fillText(dirs[i], cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    }

    const nRad = (yaw - 90) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(-nRad - Math.PI / 2) * (R - 22), cy + Math.sin(-nRad - Math.PI / 2) * (R - 22));
    ctx.strokeStyle = '#ff3d3d';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(nRad - Math.PI / 2) * (R - 22), cy + Math.sin(nRad - Math.PI / 2) * (R - 22));
    ctx.strokeStyle = '#00ff9d';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#00ff9d'; ctx.fill();

    ctx.fillStyle = '#00d4ff';
    ctx.font = 'bold 14px Share Tech Mono';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(yaw) + '°', cx, cy + R + 15);
  }, [yaw]);

  return <div ref={containerRef} className="canvas-wrapper"><canvas ref={canvasRef} className="main"/></div>;
}