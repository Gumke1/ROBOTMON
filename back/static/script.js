// ── Инициализация Дашборда (GridStack) ─────────────────────
let grid;
document.addEventListener('DOMContentLoaded', function() {
  grid = GridStack.init({
    cellHeight: 60,
    margin: 6,
    handle: '.drag-handle',
    animate: true
  });

  const savedLayout = localStorage.getItem('robotDashboardLayout');
  if (savedLayout) {
    // ВАЖНО: Мы очищаем текущий grid перед загрузкой, чтобы избежать дубликатов
    grid.removeAll();
    grid.load(JSON.parse(savedLayout));
  }

  grid.on('change', function() {
    const layout = grid.save();
    localStorage.setItem('robotDashboardLayout', JSON.stringify(layout));
  });
});

function resetLayout() {
  localStorage.removeItem('robotDashboardLayout');
  location.reload();
}

// ── Остальной код ─────────────────────────────────────────
let lastState = null;

function updateClock() {
  const n = new Date();
  document.getElementById('clock').textContent =
    [n.getHours(),n.getMinutes(),n.getSeconds()].map(x=>String(x).padStart(2,'0')).join(':');
}

function toggleModule(name, val) { fetch(`/api/set_module?name=${name}&val=${val?1:0}`); }
function setControl(num, val) { fetch(`/api/set_control?num=${num}&val=${val}`); }

async function poll() {
  try {
    const r = await fetch('/api/state');
    lastState = await r.json();
    updateDOM(lastState);
  } catch(e) {}
  setTimeout(poll, 150);
}

function renderLoop() {
  if (lastState) {
    drawLidar(lastState);
    drawMap(lastState);
    drawHorizon(lastState.tilt);
    drawCompass(lastState.yaw);
    draw3DRobot(lastState.yaw, lastState.tilt);
  }
  requestAnimationFrame(renderLoop);
}

function updateDOM(d) {
  const dot = document.getElementById('status-dot');
  dot.className = 'status-dot' + (d.connected ? ' online' : '');
  document.getElementById('status-text').textContent = d.connected ? 'ONLINE' : 'OFFLINE';

  document.getElementById('m-speed').textContent = d.speed.toFixed(3);
  document.getElementById('m-tilt').textContent  = d.tilt.toFixed(2);
  document.getElementById('m-yaw').textContent   = d.yaw.toFixed(2);
  document.getElementById('m-x').textContent     = d.x.toFixed(3);
  document.getElementById('m-y').textContent     = d.y.toFixed(3);

  const bat = d.battery;
  document.getElementById('m-battery').textContent = bat.toFixed(1);
  document.getElementById('m-battery').className = 'metric-value' + (bat < 15 ? ' danger' : bat < 30 ? ' warn' : '');
  const fill = document.getElementById('battery-fill');
  fill.style.width = bat + '%';
  fill.className = 'battery-fill' + (bat < 15 ? ' danger' : bat < 30 ? ' warn' : '');

  badge('s-lidar', d.modules.lidar && d.lidar_points.length > 0 ? 'ok' : 'warn');
  badge('s-imu',   d.connected ? 'ok' : 'error');
  badge('s-wifi',  d.connected ? 'ok' : 'error');
  badge('s-batt',  bat > 30 ? 'ok' : bat > 15 ? 'warn' : 'error');
}

function badge(id, status) {
  const el = document.getElementById(id);
  if (el) {
    el.className = 'sensor-status ' + status;
    el.textContent = status === 'ok' ? 'OK' : status === 'warn' ? 'WARN' : 'ERR';
  }
}

// ── ДИНАМИЧЕСКИЙ РЕСАЙЗ CANVAS И ЦЕНТРИРОВАНИЕ ────────────

function draw3DRobot(yawDeg, tiltDeg) {
  const canvas = document.getElementById('robot3d-canvas');
  if(!canvas) return;
  const W = canvas.parentElement.offsetWidth;
  const H = canvas.parentElement.offsetHeight;
  if(W === 0 || H === 0) return;

  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#080c10';
  ctx.fillRect(0, 0, W, H);

  let vertices = [
    [-60, -15, -40], [60, -15, -40], [60, -15, 40], [-60, -15, 40],
    [-60,  15, -40], [60,  15, -40], [60,  15, 40], [-60,  15, 40],
    [-20,  30, -20], [20,  30, -20], [20,  30, 20], [-20,  30, 20]
  ];

  const edges = [
    [0,1], [1,2], [2,3], [3,0], [4,5], [5,6], [6,7], [7,4], [0,4], [1,5], [2,6], [3,7],
    [8,9], [9,10], [10,11], [11,8], [4,8], [5,9], [6,10], [7,11]
  ];

  const yaw = (yawDeg) * Math.PI / 180;
  const tilt = (tiltDeg) * Math.PI / 180;
  const pitchCam = 0.5;

  // Динамический масштаб модели (зависит от размера окна)
  let baseScale = Math.min(W, H) / 250;
  let projected = [];

  for (let v of vertices) {
    let x1 = v[0] * Math.cos(yaw) - v[2] * Math.sin(yaw);
    let z1 = v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw);
    let y1 = v[1] * Math.cos(tilt) - z1 * Math.sin(tilt);
    let z2 = v[1] * Math.sin(tilt) + z1 * Math.cos(tilt);

    let y2 = y1 * Math.cos(pitchCam) - (z2 + 250) * Math.sin(pitchCam);
    let z3 = y1 * Math.sin(pitchCam) + (z2 + 250) * Math.cos(pitchCam);

    let zoom = (300 / (z3 + 300)) * baseScale;
    let screenX = W / 2 + x1 * zoom;
    let screenY = H / 2 - y2 * zoom;
    projected.push([screenX, screenY]);
  }

  ctx.strokeStyle = 'rgba(0, 212, 255, 0.7)';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#00d4ff';
  ctx.shadowBlur = 4;

  for (let e of edges) {
    ctx.beginPath();
    ctx.moveTo(projected[e[0]][0], projected[e[0]][1]);
    ctx.lineTo(projected[e[1]][0], projected[e[1]][1]);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  ctx.strokeStyle = '#00ff9d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(projected[1][0], projected[1][1]);
  ctx.lineTo(projected[1][0] + (projected[1][0]-projected[0][0])*0.3, projected[1][1]);
  ctx.stroke();
}

function drawLidar(d) {
  const canvas = document.getElementById('lidar-canvas');
  if(!canvas) return;
  const W = canvas.parentElement.offsetWidth;
  const H = canvas.parentElement.offsetHeight;
  if(W === 0 || H === 0) return;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#080c10';
  ctx.fillRect(0, 0, W, H);

  const cx = W/2, cy = H/2;
  const R = Math.min(W, H) * 0.45;
  const pts = d.lidar_points;

  // --- ДИНАМИЧЕСКИЙ МАСШТАБ ---
  let maxDist = 2000; // Минимальный масштаб - 2 метра
  for (const [ang, dist] of pts) {
    if (dist > maxDist) maxDist = dist;
  }
  // Округляем до целых метров для красивых колец сетки
  maxDist = Math.ceil(maxDist / 1000) * 1000;

  // Отрисовка сетки и подписей
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * i/4, 0, Math.PI*2);
    ctx.strokeStyle = 'rgba(26,52,80,0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(74,112,144,0.5)';
    ctx.font = '9px Share Tech Mono';

    // Подписываем метры динамически
    const ringDistMeters = (maxDist * i/4) / 1000;
    ctx.fillText(ringDistMeters.toFixed(1) + 'm', cx + R*i/4 + 3, cy - 3);
  }

  ctx.strokeStyle = 'rgba(26,52,80,0.5)';
  ctx.lineWidth = 1;
  for (let a = 0; a < 360; a += 45) {
    const rad = (a - 90) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rad)*R, cy + Math.sin(rad)*R);
    ctx.stroke();
  }

  document.getElementById('lidar-pts').textContent = pts.length + ' pts';
  if (pts.length > 0) {

    // Заливка области видимости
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
    ctx.fillStyle = 'rgba(0,212,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,212,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Отрисовка точек-препятствий
    for (const [ang, dist] of pts) {
      const r = (dist / maxDist) * R;
      const rad = (ang - 90) * Math.PI / 180;
      const px = cx + Math.cos(rad) * r;
      const py = cy + Math.sin(rad) * r;
      const intensity = Math.max(0, 1 - dist/maxDist);

      ctx.beginPath();
      ctx.arc(px, py, 1.5, 0, Math.PI*2);
      ctx.fillStyle = `rgba(0,${Math.round(212 + 43*intensity)},255,${0.5 + 0.5*intensity})`;
      ctx.fill();
    }
  }

  // Центральный маркер робота
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI*2);
  ctx.fillStyle = '#00ff9d';
  ctx.shadowColor = '#00ff9d';
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.shadowBlur = 0;

  const yrad = (d.yaw - 90) * Math.PI / 180;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(yrad)*22, cy + Math.sin(yrad)*22);
  ctx.strokeStyle = '#00ff9d';
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ── MAP / Trajectory canvas (АДАПТИВНЫЙ МАСШТАБ) ───────────────
function drawMap(d) {
  const canvas = document.getElementById('map-canvas');
  if(!canvas) return;
  const W = canvas.parentElement.offsetWidth;
  const H = canvas.parentElement.offsetHeight;
  if(W === 0 || H === 0) return;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#080c10';
  ctx.fillRect(0, 0, W, H);

  const traj = d.trajectory;

  // 1. ВЫЧИСЛЯЕМ АДАПТИВНЫЙ МАСШТАБ
  // Ищем границы траектории, чтобы вписать их в экран
  let minX = d.x, maxX = d.x, minY = d.y, maxY = d.y;
  for (let [tx, ty] of traj) {
    minX = Math.min(minX, tx); maxX = Math.max(maxX, tx);
    minY = Math.min(minY, ty); maxY = Math.max(maxY, ty);
  }

  // Добавляем отступы (padding) по 0.5 метра со всех сторон
  const rangeX = Math.max(maxX - minX, 2);
  const rangeY = Math.max(maxY - minY, 2);

  // Масштаб: ширина экрана / (диапазон + отступы)
  const dynScale = Math.min(W / (rangeX + 1), H / (rangeY + 1));

  // Центр всех точек
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const cx = W / 2;
  const cy = H / 2;

  // 2. РИСУЕМ СЕТКУ (относительно центра экрана)
  ctx.strokeStyle = 'rgba(26,52,80,0.5)';
  ctx.lineWidth = 1;

  // Рисуем сетку с шагом в 1 метр
  for (let i = -10; i <= 10; i++) {
    let x = cx + (i - midX) * dynScale;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    let y = cy + (i - midY) * dynScale;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  // 3. РИСУЕМ ТРАЕКТОРИЮ
  if (traj.length > 1) {
    ctx.beginPath();
    for (let i = 0; i < traj.length; i++) {
      const [tx, ty] = traj[i];
      const px = cx + (tx - midX) * dynScale;
      const py = cy - (ty - midY) * dynScale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(0,212,255,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // 4. РОБОТ
  const rx = cx + (d.x - midX) * dynScale;
  const ry = cy - (d.y - midY) * dynScale;

  ctx.beginPath();
  ctx.arc(rx, ry, 6, 0, Math.PI*2);
  ctx.fillStyle = '#00ff9d';
  ctx.shadowColor = '#00ff9d';
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Направление
  const yrad = (d.yaw - 90) * Math.PI / 180;
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + Math.cos(yrad)*18, ry + Math.sin(yrad)*18);
  ctx.strokeStyle = '#00ff9d';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHorizon(tiltDeg) {
  const canvas = document.getElementById('horizon-canvas');
  if(!canvas) return;
  const W = canvas.parentElement.offsetWidth;
  const H = canvas.parentElement.offsetHeight;
  if(W === 0 || H === 0) return;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,W,H);

  const cx = W/2, cy = H/2;
  const tiltRad = tiltDeg * Math.PI / 180;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tiltRad);

  const diag = Math.sqrt(W*W + H*H);
  ctx.fillStyle = 'rgba(0,40,70,0.8)';
  ctx.fillRect(-diag, -diag, diag*2, diag);
  ctx.fillStyle = 'rgba(30,60,0,0.5)';
  ctx.fillRect(-diag, 0, diag*2, diag);

  ctx.strokeStyle = 'rgba(0,212,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-diag, 0); ctx.lineTo(diag, 0);
  ctx.stroke();

  ctx.restore();

  ctx.strokeStyle = '#00ff9d';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx-20, cy); ctx.lineTo(cx-8, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx+8, cy);  ctx.lineTo(cx+20, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy-6);  ctx.lineTo(cx, cy+6); ctx.stroke();

  ctx.fillStyle = 'rgba(74,112,144,0.9)';
  ctx.font = '12px Share Tech Mono';
  ctx.fillText(tiltDeg.toFixed(1) + '°', 10, 20);
}

function drawCompass(yawDeg) {
  const canvas = document.getElementById('compass-canvas');
  if(!canvas) return;
  const W = canvas.parentElement.offsetWidth;
  const H = canvas.parentElement.offsetHeight;
  if(W === 0 || H === 0) return;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const cx = W/2, cy = H/2;
  const R = Math.min(W, H) / 2 - 20;

  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI*2);
  ctx.strokeStyle = '#1a3450';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let i = 0; i < 36; i++) {
    const a = (i * 10 - 90) * Math.PI / 180;
    const inner = i % 9 === 0 ? R - 14 : i % 3 === 0 ? R - 8 : R - 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a)*inner, cy + Math.sin(a)*inner);
    ctx.lineTo(cx + Math.cos(a)*(R-1), cy + Math.sin(a)*(R-1));
    ctx.strokeStyle = i % 9 === 0 ? '#00d4ff' : '#1a3450';
    ctx.lineWidth = i % 9 === 0 ? 2 : 1;
    ctx.stroke();
  }

  const dirs = ['N','E','S','W'];
  ctx.font = 'bold 12px Rajdhani';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    const a = (i*90 - yawDeg - 90) * Math.PI / 180;
    const r2 = R - 20;
    const px = cx + Math.cos(a) * r2;
    const py = cy + Math.sin(a) * r2;
    ctx.fillStyle = dirs[i] === 'N' ? '#ff3d3d' : '#4a7090';
    ctx.fillText(dirs[i], px, py);
  }

  const nRad = (yawDeg - 90) * Math.PI / 180;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(-nRad - Math.PI/2)*(R-22), cy + Math.sin(-nRad - Math.PI/2)*(R-22));
  ctx.strokeStyle = '#ff3d3d';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(nRad - Math.PI/2)*(R-22), cy + Math.sin(nRad - Math.PI/2)*(R-22));
  ctx.strokeStyle = '#00ff9d';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI*2);
  ctx.fillStyle = '#00ff9d';
  ctx.fill();

  ctx.fillStyle = '#00d4ff';
  ctx.font = 'bold 14px Share Tech Mono';
  ctx.textAlign = 'center';
  ctx.fillText(Math.round(yawDeg) + '°', cx, cy + R + 15);
}

setInterval(updateClock, 1000);
updateClock();

fetch('/api/config').then(r=>r.json()).then(cfg => {
  if (cfg.demo_mode) document.getElementById('demo-badge').style.display = '';
});

poll();
requestAnimationFrame(renderLoop);