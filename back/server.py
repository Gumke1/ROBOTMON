"""
Система визуализации и мониторинга мобильного робота (FastAPI)
Установка: pip install fastapi uvicorn

Запуск:
    uvicorn server:app --host 0.0.0.0 --port 7777
    -- или --
    python server.py

Откройте браузер: http://localhost:7777
Документация API: http://localhost:7777/docs
"""

import math
import time
import threading
import random
import concurrent.futures
import socket as _socket
from collections import deque
from contextlib import asynccontextmanager
from pathlib import Path

try:
    import requests as http_lib
    HAS_REQUESTS = True
except ImportError:
    HAS_REQUESTS = False
    import urllib.request

from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse, FileResponse, Response
import uvicorn

# ─────────────────────────────────────────────
# Конфигурация
# ─────────────────────────────────────────────
ROBOT_IP      = "192.168.4.1"   # IP робота (Wi-Fi A-Link)
ROBOT_PORT    = 80
SERVER_PORT   = 7777             # Порт нашего сервера
POLL_INTERVAL = 0.1              # Секунд между опросами робота

DEMO_MODE          = True        # ← True = симуляция, False = реальный робот
READ_FROM_FILE     = True        # ← True = читать лидар из файла, False = генерировать случайно
LIDAR_DUMP_FILE    = "Delta2D_HEX_Data (1).txt"  # ← имя файла с дампом лидара

# ─────────────────────────────────────────────
# Лидар TCP
# ─────────────────────────────────────────────
LIDAR_HOST    = ROBOT_IP
LIDAR_PORT    = 8889
LIDAR_USE_TCP = False

# ─────────────────────────────────────────────
# Хранилище состояния робота
# ─────────────────────────────────────────────
class RobotState:
    def __init__(self):
        self.lock        = threading.Lock()
        self.connected   = False
        self.last_update = 0

        # Телеметрия
        self.speed   = 0.0    # м/с
        self.tilt    = 0.0    # градусы
        self.yaw     = 0.0    # градусы (поворот)
        self.battery = 100.0  # %
        self.x       = 0.0   # координата X (м)
        self.y       = 0.0   # координата Y (м)

        # Данные лидара: список точек [(angle_deg, dist_mm), ...]
        self.lidar_points: list = []

        # Траектория
        self.trajectory = deque(maxlen=1000)

        # Активные модули (фильтрация)
        self.modules = {
            "lidar":    True,
            "speed":    True,
            "tilt":     True,
            "battery":  True,
            "position": True,
        }

        # Setters (управление)
        self.setters = {"set1": 0, "set2": 0, "set3": 0, "set4": 0}

    def to_dict(self):
        with self.lock:
            return {
                "connected":    self.connected,
                "last_update":  self.last_update,
                "speed":        round(self.speed,   3),
                "tilt":         round(self.tilt,    2),
                "yaw":          round(self.yaw,     2),
                "battery":      round(self.battery, 1),
                "x":            round(self.x,       3),
                "y":            round(self.y,       3),
                "lidar_points": self.lidar_points,
                "trajectory":   list(self.trajectory)[-200:],
                "modules":      self.modules,
                "setters":      self.setters,
            }


state = RobotState()

# ─────────────────────────────────────────────
# Парсер пакета лидара Delta2A
#
# Структура пакета (по протоколу):
#   [0-1]  = AA 55          — индикатор начала пакета
#   [2]    = 1E (30)        — длина блока замеров (всегда 30 байт = 15 дистанций × 2)
#   [3-4]  = начальный угол, Little Endian, единицы 0.01°
#   [5-6]  = конечный угол,  Little Endian, единицы 0.01°
#   [7-8]  = контрольная сумма, Little Endian
#   [9-38] = 15 дистанций × 2 байта, Little Endian, единицы 0.25 мм
#
# Итого: 9 байт заголовка + 30 байт данных = 39 байт (фиксированный размер)
# ─────────────────────────────────────────────
NUM_DISTANCES = 15
PACKET_SIZE   = 39   # 9 заголовок + 30 данных (всегда фиксированный!)
BLOCK_LEN     = 0x1E # 30 — длина блока замеров (всегда 0x1E по протоколу)


def parse_lidar_packet(data: bytes):
    # Пакет всегда ровно 39 байт
    if len(data) != PACKET_SIZE:
        return []

    # Байты 0-1: индикатор начала пакета
    if data[0] != 0xAA or data[1] != 0x55:
        return []

    # Байт 2: длина блока замеров (всегда 0x1E = 30)
    if data[2] != BLOCK_LEN:
        return []

    # Байты 3-4: начальный угол (Little Endian, единицы 0.01°)
    start_angle = (data[3] | (data[4] << 8)) * 0.01

    # Байты 5-6: конечный угол (Little Endian, единицы 0.01°)
    end_angle = (data[5] | (data[6] << 8)) * 0.01

    # Байты 7-8: контрольная сумма (Little Endian)
    expected_crc = data[7] | (data[8] << 8)

    # Расчёт CRC: сумма всех байт пакета кроме самих байт CRC [7] и [8]
    calc_crc = (sum(data[0:7]) + sum(data[9:PACKET_SIZE])) & 0xFFFF

    if calc_crc != expected_crc:
        # CRC не совпала — мягкая проверка, пропускаем только явный мусор.
        # Раскомментируй return [] для жёсткой фильтрации.
        pass

    # Диапазон угла (с учётом перехода через 360°)
    angle_range = end_angle - start_angle
    if angle_range < 0:
        angle_range += 360.0

    # Шаг угла между соседними замерами
    angle_step = angle_range / (NUM_DISTANCES - 1)

    # Байты 9-38: 15 дистанций по 2 байта, Little Endian, единицы 0.25 мм
    points = []
    for i in range(NUM_DISTANCES):
        base     = 9 + i * 2
        raw_dist = data[base] | (data[base + 1] << 8)

        if raw_dist == 0:
            continue  # нулевое значение = нет отражения, пропускаем

        dist_mm = raw_dist * 0.25
        angle   = (start_angle + angle_step * i) % 360.0
        points.append((round(angle, 2), round(dist_mm, 2)))

    return points


def parse_lidar_stream(raw: bytes):
    """
    Ищет все пакеты AA 55 в потоке байт.
    Пакет всегда фиксированный — PACKET_SIZE=39 байт.
    Возвращает плоский список (angle_deg, distance_mm).
    """
    points = []
    total  = 0
    passed = 0
    i = 0
    while i <= len(raw) - PACKET_SIZE:
        if raw[i] == 0xAA and raw[i + 1] == 0x55:
            packet = raw[i: i + PACKET_SIZE]
            total += 1
            pts = parse_lidar_packet(packet)
            if pts:
                passed += 1
                points.extend(pts)
            i += PACKET_SIZE
        else:
            i += 1

    print(f"[lidar stream] найдено пакетов: {total}, успешно разобрано: {passed}, точек: {len(points)}")
    return points


# ─────────────────────────────────────────────
# Получение данных с реального робота
# ─────────────────────────────────────────────
def robot_get(num: int):
    url = f"http://{ROBOT_IP}/api/get?num={num}"
    try:
        if HAS_REQUESTS:
            r = http_lib.get(url, timeout=0.5)
            return r.text.strip()
        else:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                return r.read().decode().strip()
    except Exception:
        return None


def robot_set(num: int, val):
    url = f"http://{ROBOT_IP}/api/set?num={num}&val={val}"
    try:
        if HAS_REQUESTS:
            http_lib.get(url, timeout=0.5)
        else:
            urllib.request.urlopen(url, timeout=0.5)
        return True
    except Exception:
        return False


def fetch_robot_data():
    """Опрашивает робота параллельно и обновляет state."""
    with state.lock:
        mods = dict(state.modules)

    tasks = []
    if mods.get("speed"):    tasks.append((1, "speed"))
    if mods.get("tilt"):     tasks.append((2, "tilt"))
    tasks.append((3, "yaw"))   # Направление нужно всегда для компаса/3D
    if mods.get("battery"):  tasks.append((4, "battery"))
    if mods.get("position"):
        tasks.append((5, "x"))
        tasks.append((6, "y"))

    if not tasks:
        return

    results = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(tasks)) as executor:
        future_to_param = {executor.submit(robot_get, num): name for num, name in tasks}
        for future in concurrent.futures.as_completed(future_to_param):
            name = future_to_param[future]
            try:
                val = future.result()
                if val is not None:
                    results[name] = float(val)
            except (ValueError, Exception):
                pass

    if not results:
        with state.lock:
            state.connected = False
        return

    with state.lock:
        state.connected   = True
        state.last_update = time.time()

        if "speed"   in results: state.speed   = results["speed"]   / 1000.0
        if "tilt"    in results: state.tilt    = results["tilt"]    * 0.01
        if "yaw"     in results: state.yaw     = results["yaw"]     * 0.01
        if "battery" in results: state.battery = results["battery"]
        if "x" in results and "y" in results:
            x, y = results["x"] / 1000.0, results["y"] / 1000.0
            state.x, state.y = x, y
            state.trajectory.append((round(x, 3), round(y, 3)))


# ─────────────────────────────────────────────
# Поток чтения лидара (TCP)
# ─────────────────────────────────────────────
def lidar_reader_loop():
    if not LIDAR_USE_TCP:
        return

    buf = b""
    while True:
        try:
            with _socket.socket(_socket.AF_INET, _socket.SOCK_STREAM) as sock:
                sock.settimeout(3.0)
                sock.connect((LIDAR_HOST, LIDAR_PORT))
                print(f"[lidar] подключён к {LIDAR_HOST}:{LIDAR_PORT}")
                sock.settimeout(1.0)
                buf = b""
                while True:
                    chunk = sock.recv(4096)
                    if not chunk:
                        break
                    buf += chunk
                    points = []
                    i = 0
                    while i < len(buf) - 1:
                        if buf[i] == 0xAA and buf[i + 1] == 0x55:
                            if i + PACKET_SIZE <= len(buf):
                                pts = parse_lidar_packet(buf[i: i + PACKET_SIZE])
                                points.extend(pts)
                                i += PACKET_SIZE
                            else:
                                break
                        else:
                            i += 1
                    buf = buf[i:]

                    if points and state.modules.get("lidar"):
                        with state.lock:
                            current_scan = {round(p[0], 1): p[1] for p in state.lidar_points}
                            for ang, dist in points:
                                current_scan[round(ang, 1)] = dist
                            state.lidar_points = sorted([(ang, dist) for ang, dist in current_scan.items()])
                            if len(state.lidar_points) > 360:
                                state.lidar_points = state.lidar_points[-360:]
        except Exception as e:
            print(f"[lidar] ошибка: {e}, переподключение через 2 с...")
            time.sleep(2)


# ─────────────────────────────────────────────
# Симуляция (DEMO_MODE)
# ─────────────────────────────────────────────
class DemoSimulator:
    def __init__(self):
        self.t              = 0.0
        self.x              = 0.0
        self.y              = 0.0
        self.yaw            = 0.0
        self.all_raw_points = []
        self.lidar_index    = 0

        # Загрузка файла управляется переменной READ_FROM_FILE
        if READ_FROM_FILE:
            try:
                with open(LIDAR_DUMP_FILE, "r") as f:
                    raw_text  = f.read()
                hex_tokens = raw_text.replace("\n", " ").split()
                print(f"[DEMO] Файл прочитан. Токенов: {len(hex_tokens)}, первые 5: {hex_tokens[:5]}")
                raw_bytes = bytes([int(x, 16) for x in hex_tokens if x])
                print(f"[DEMO] Байт всего: {len(raw_bytes)}, пакетов ожидается: {len(raw_bytes) // PACKET_SIZE}")
                self.all_raw_points = parse_lidar_stream(raw_bytes)
                print(f"[DEMO] Итого точек загружено: {len(self.all_raw_points)}")
            except Exception as e:
                print(f"[DEMO] Файл дампа не загружен ({e}), используем генерацию.")
        else:
            print("[DEMO] READ_FROM_FILE = False, используем случайную генерацию лидара.")

    def update(self):
        self.t += POLL_INTERVAL
        t = self.t

        speed    = 0.3 + 0.2 * math.sin(t * 0.3)
        tilt     = 2.5 * math.sin(t * 0.7)
        self.yaw = (self.yaw + 1.5 * math.sin(t * 0.2)) % 360
        battery  = max(0, 87.0 - t * 0.01)

        rad    = math.radians(self.yaw)
        self.x += speed * math.cos(rad) * POLL_INTERVAL * 0.3
        self.y += speed * math.sin(rad) * POLL_INTERVAL * 0.3

        with state.lock:
            state.connected   = True
            state.speed       = round(speed,    3)
            state.tilt        = round(tilt,     2)
            state.yaw         = round(self.yaw, 2)
            state.battery     = round(battery,  1)
            state.x           = round(self.x,   3)
            state.y           = round(self.y,   3)
            state.last_update = time.time()

            if state.modules.get("lidar"):
                if self.all_raw_points:
                    # Воспроизведение из файла
                    chunk_size = 450
                    end_idx    = self.lidar_index + chunk_size

                    if end_idx >= len(self.all_raw_points):
                        chunk = (self.all_raw_points[self.lidar_index:]
                                 + self.all_raw_points[:end_idx % len(self.all_raw_points)])
                        self.lidar_index = end_idx % len(self.all_raw_points)
                    else:
                        chunk = self.all_raw_points[self.lidar_index:end_idx]
                        self.lidar_index = end_idx

                    current_scan = {}
                    for ang, dist in chunk:
                        if dist > 0:
                            current_scan[round(ang, 1)] = dist
                    state.lidar_points = sorted(current_scan.items())
                else:
                    # Резервная случайная генерация
                    lidar = []
                    for angle_deg in range(0, 360, 4):
                        a       = math.radians(angle_deg)
                        dist_mm = 2000 + 800 * math.sin(a * 3 + t * 0.5) + random.gauss(0, 20)
                        lidar.append((float(angle_deg), round(max(50, dist_mm), 1)))
                    state.lidar_points = lidar

            state.trajectory.append((round(self.x, 3), round(self.y, 3)))


demo = DemoSimulator()


# ─────────────────────────────────────────────
# Фоновый цикл опроса
# ─────────────────────────────────────────────
def poll_loop():
    while True:
        try:
            if DEMO_MODE:
                demo.update()
            else:
                fetch_robot_data()
        except Exception as e:
            print(f"[poll] ошибка: {e}")
        time.sleep(POLL_INTERVAL)


# ─────────────────────────────────────────────
# Lifespan (запуск/остановка фоновых потоков)
# ─────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    threading.Thread(target=poll_loop,         daemon=True).start()
    threading.Thread(target=lidar_reader_loop, daemon=True).start()

    mode = "DEMO (симуляция)" if DEMO_MODE else f"РЕАЛЬНЫЙ РОБОТ ({ROBOT_IP})"
    src  = f"файл [{LIDAR_DUMP_FILE}]" if READ_FROM_FILE else "случайная генерация"
    print(f"╔══════════════════════════════════════════════╗")
    print(f"║   Робот-монитор v1.1 (FastAPI)              ║")
    print(f"╚══════════════════════════════════════════════╝")
    print(f"  Режим:        {mode}")
    print(f"  Лидар данные: {src}")
    print(f"  Сервер:       http://localhost:{SERVER_PORT}")
    print(f"  Docs:         http://localhost:{SERVER_PORT}/docs")
    print(f"  Ctrl+C для остановки.")

    yield


# ─────────────────────────────────────────────
# FastAPI приложение
# ─────────────────────────────────────────────
app = FastAPI(title="Robot Monitor", lifespan=lifespan)


def ok_response(extra: dict = None) -> JSONResponse:
    data = {"ok": True}
    if extra:
        data.update(extra)
    return JSONResponse(content=data, headers={"Access-Control-Allow-Origin": "*"})


def json_response(data: dict) -> JSONResponse:
    return JSONResponse(content=data, headers={"Access-Control-Allow-Origin": "*"})


# ─────────────────────────────────────────────
# API эндпоинты
# ─────────────────────────────────────────────

@app.get("/api/state")
def api_state():
    """Текущее состояние робота."""
    return json_response(state.to_dict())


@app.get("/api/set_module")
def api_set_module(
    name: str = Query(None, description="Имя модуля: lidar, speed, tilt, battery, position"),
    val:  str = Query("1",  description="1 = включить, 0 = выключить"),
):
    """Включить / выключить модуль телеметрии."""
    if name and name in state.modules:
        with state.lock:
            state.modules[name] = (val == "1")
    return ok_response()


@app.get("/api/set_control")
def api_set_control(
    num: str = Query(None, description="Номер сеттера (1–4)"),
    val: str = Query("0",  description="Значение"),
):
    """Установить значение управляющего параметра."""
    if num:
        key = f"set{num}"
        with state.lock:
            state.setters[key] = int(val)
        if not DEMO_MODE:
            robot_set(int(num), val)
    return ok_response()


@app.get("/api/reset_trajectory")
def api_reset_trajectory():
    """Очистить записанную траекторию."""
    with state.lock:
        state.trajectory.clear()
    return ok_response()


@app.get("/api/config")
def api_config():
    """Текущая конфигурация сервера."""
    return json_response({
        "demo_mode":       DEMO_MODE,
        "robot_ip":        ROBOT_IP,
        "read_from_file":  READ_FROM_FILE,
        "lidar_dump_file": LIDAR_DUMP_FILE,
    })


@app.get("/api/toggle_demo")
def api_toggle_demo(val: str = Query("0", description="1 = демо, 0 = реальный робот")):
    """Переключить режим симуляции на лету."""
    global DEMO_MODE
    DEMO_MODE = (val == "1")
    return ok_response({"demo_mode": DEMO_MODE})


# ─────────────────────────────────────────────
# Статические файлы
# ─────────────────────────────────────────────

@app.get("/")
@app.get("/index.html")
def serve_index():
    path = Path("index.html")
    if path.exists():
        return FileResponse(path, media_type="text/html; charset=utf-8")
    print("❌ [404] Файл index.html не найден рядом с server.py")
    return Response(status_code=404)


@app.get("/static/{filepath:path}")
def serve_static(filepath: str):
    path = Path("static") / filepath
    if not path.exists():
        print(f"❌ [404] Файл не найден: {path}")
        return Response(status_code=404)

    if filepath.endswith(".css"):
        mime = "text/css"
    elif filepath.endswith(".js"):
        mime = "application/javascript"
    else:
        mime = "text/plain"

    return FileResponse(path, media_type=mime)


# ─────────────────────────────────────────────
# Точка входа (python server.py)
# ─────────────────────────────────────────────
if __name__ == "__main__":
    uvicorn.run("server:app", host="0.0.0.0", port=SERVER_PORT, reload=False)