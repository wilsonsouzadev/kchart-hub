"""
K-Chart Hub 24/7 Self-Healing Watchdog Supervisor.
- Keeps macOS awake for network requests (via `caffeinate -s`) while allowing display sleep.
- Launches `server.py` and probes `/api/health` every 25 seconds.
- Automatically restarts `server.py` if it crashes or becomes unresponsive.
- Rotates logs automatically so disk usage never grows unbounded over months of 24/7 operation.
"""

import os
import platform
import signal
import subprocess
import sys
import time
import urllib.request

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SERVER_SCRIPT = os.path.join(BASE_DIR, "server.py")
PORT = int(os.environ.get("KCHART_PORT", "8765"))
HEALTH_URL = f"http://127.0.0.1:{PORT}/api/health"
LOG_DIR = os.path.join(os.path.dirname(BASE_DIR), "logs")
os.makedirs(LOG_DIR, exist_ok=True)
LOG_FILE = os.path.join(LOG_DIR, "watchdog.log")

running = True
server_proc = None
caffeinate_proc = None


def log(msg: str):
    ts = time.strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] [WATCHDOG] {msg}\n"
    try:
        if os.path.exists(LOG_FILE) and os.path.getsize(LOG_FILE) > 2 * 1024 * 1024:
            bak = LOG_FILE + ".1"
            if os.path.exists(bak):
                os.remove(bak)
            os.rename(LOG_FILE, bak)
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(line)
    except Exception:
        pass
    print(line, end="", flush=True)


def handle_stop(signum, frame):
    global running
    running = False
    log(f"Sinal {signum} recebido. Encerrando processos com segurança...")
    if server_proc and server_proc.poll() is None:
        server_proc.terminate()
    if caffeinate_proc and caffeinate_proc.poll() is None:
        caffeinate_proc.terminate()


signal.signal(signal.SIGTERM, handle_stop)
signal.signal(signal.SIGINT, handle_stop)


def start_caffeinate():
    global caffeinate_proc
    if platform.system() == "Darwin":
        try:
            # -s prevents system sleep on AC power while allowing display to turn off
            # -i prevents idle sleep
            caffeinate_proc = subprocess.Popen(
                ["/usr/bin/caffeinate", "-i", "-s", "-w", str(os.getpid())],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            log("Modo Anti-Suspensão macOS (caffeinate -is) ativado 24/7.")
        except Exception as e:
            log(f"Aviso ao iniciar caffeinate: {e}")


def start_server():
    global server_proc
    env = os.environ.copy()
    env["KCHART_HOST"] = "0.0.0.0"
    env["KCHART_PORT"] = str(PORT)
    env["KCHART_MANAGED_247"] = "1"
    log(f"Iniciando servidor K-Chart Hub na porta {PORT} (0.0.0.0)...")
    server_proc = subprocess.Popen(
        [sys.executable, SERVER_SCRIPT],
        cwd=BASE_DIR,
        env=env,
    )


def check_health() -> bool:
    try:
        with urllib.request.urlopen(HEALTH_URL, timeout=6) as resp:
            return resp.status == 200
    except Exception:
        return False


def main():
    log("=== K-Chart Hub 24/7 Supervisor Iniciado ===")
    start_caffeinate()
    start_server()

    # Grace period on startup
    for _ in range(15):
        if not running:
            return
        if check_health():
            log("Servidor respondeu OK ao healthcheck inicial.")
            break
        time.sleep(1)

    consecutive_failures = 0
    while running:
        time.sleep(25)
        if not running:
            break

        if server_proc.poll() is not None:
            log(f"Processo do servidor encerrou inesperadamente (code={server_proc.returncode}). Reiniciando em 3s...")
            time.sleep(3)
            start_server()
            consecutive_failures = 0
            continue

        if check_health():
            consecutive_failures = 0
        else:
            consecutive_failures += 1
            log(f"Aviso: falha no healthcheck ({consecutive_failures}/3).")
            if consecutive_failures >= 3:
                log("Servidor sem resposta por >75s. Reiniciando automaticamente...")
                try:
                    server_proc.kill()
                    server_proc.wait(timeout=5)
                except Exception:
                    pass
                start_server()
                consecutive_failures = 0


if __name__ == "__main__":
    main()
