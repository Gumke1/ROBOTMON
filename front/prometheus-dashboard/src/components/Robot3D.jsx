import { useRef, useEffect } from 'react';

export default function Robot3D({ state }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!state || !canvasRef.current || !containerRef.current) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const W = container.offsetWidth;
    const H = container.offsetHeight;
    if (W === 0 || H === 0) return;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    const wireframeColor = isDark ? 'rgba(0, 212, 255, 0.8)' : 'rgba(2, 132, 199, 0.9)';
    const shadowColor = isDark ? '#00d4ff' : 'transparent';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.08)';
    const axisBlue = isDark ? '#3b82f6' : '#0284c7';
    const axisGreen = isDark ? '#10b981' : '#16a34a';

    ctx.clearRect(0, 0, W, H);

    const yaw = ((state.yaw || 0)) * Math.PI / 180;
    const tilt = ((state.tilt || 0)) * Math.PI / 180;
    const pitchCam = 0.5;
    const baseScale = Math.min(W, H) / 250;

    function project3D(x, y, z) {
      let x1 = x * Math.cos(yaw) - z * Math.sin(yaw);
      let z1 = x * Math.sin(yaw) + z * Math.cos(yaw);

      let y1 = y * Math.cos(tilt) - z1 * Math.sin(tilt);
      let z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);

      let y2 = y1 * Math.cos(pitchCam) - (z2 + 250) * Math.sin(pitchCam);
      let z3 = y1 * Math.sin(pitchCam) + (z2 + 250) * Math.cos(pitchCam);

      let zoom = (300 / (z3 + 300)) * baseScale;

      // ИДЕАЛЬНАЯ ЦЕНТРОВКА: компенсируем смещение от наклона камеры
      let cameraOffsetY = 250 * Math.sin(pitchCam) * zoom;

      return [W / 2 + x1 * zoom, H / 2 + y2 * zoom + cameraOffsetY];
    }

    function drawArrow(fromX, fromY, toX, toY, color) {
      const headlen = 10;
      const angle = Math.atan2(toY - fromY, toX - fromX);
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(toX, toY);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(toX, toY);
      ctx.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
      ctx.lineTo(toX, toY);
      ctx.fillStyle = color;
      ctx.fill();
    }

    // 1. НАПОЛЬНАЯ СЕТКА
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    const gridSize = 150;
    const step = 30;
    const groundY = 15;

    for (let i = -gridSize; i <= gridSize; i += step) {
      let p1 = project3D(i, groundY, -gridSize);
      let p2 = project3D(i, groundY, gridSize);
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();

      let p3 = project3D(-gridSize, groundY, i);
      let p4 = project3D(gridSize, groundY, i);
      ctx.beginPath(); ctx.moveTo(p3[0], p3[1]); ctx.lineTo(p4[0], p4[1]); ctx.stroke();
    }

    // 2. КРУГ И ОСИ
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2; a += 0.1) {
      let p = project3D(Math.cos(a) * 80, groundY, Math.sin(a) * 80);
      if (a === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.strokeStyle = axisBlue;
    ctx.lineWidth = 2;
    ctx.stroke();

    const origin = project3D(0, groundY, 0);
    const axisX = project3D(120, groundY, 0);
    const axisZ = project3D(0, groundY, 120);

    drawArrow(origin[0], origin[1], axisX[0], axisX[1], axisBlue);
    drawArrow(origin[0], origin[1], axisZ[0], axisZ[1], axisGreen);

    // 3. КАРКАС РОБОТА
    const vertices = [
      [-60, -15, -40], [60, -15, -40], [60, -15, 40], [-60, -15, 40],
      [-60, 15, -40], [60, 15, -40], [60, 15, 40], [-60, 15, 40],
      [-20, 30, -20], [20, 30, -20], [20, 30, 20], [-20, 30, 20]
    ];

    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7],
      [8, 9], [9, 10], [10, 11], [11, 8], [4, 8], [5, 9], [6, 10], [7, 11]
    ];

    const projected = vertices.map(v => project3D(v[0], v[1], v[2]));

    ctx.strokeStyle = wireframeColor;
    ctx.lineWidth = 2;
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = isDark ? 6 : 0;

    for (let e of edges) {
      ctx.beginPath();
      ctx.moveTo(projected[e[0]][0], projected[e[0]][1]);
      ctx.lineTo(projected[e[1]][0], projected[e[1]][1]);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;

  }, [state]);

  return (
    <div ref={containerRef} className="canvas-wrapper">
      <canvas ref={canvasRef} className="main" />
    </div>
  );
}