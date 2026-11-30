import asyncio
import json
import os
import platform
import re
import shutil
import socket
import sqlite3
import stat
import subprocess
import sys
import tarfile
import time
import urllib.request
from aiohttp import web

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from scrapers import fetch_all_charts, CHART_META
from qr_svg import generate_qr_svg

DB_PATH = os.path.join(BASE_DIR, "kcharts.db")
STATIC_DIR = os.path.join(BASE_DIR, "static")
BIN_DIR = os.path.join(BASE_DIR, "bin")
TUNNEL_FILE = os.path.join(BASE_DIR, "tunnel_url.txt")
MAC_ZIP_PATH = os.path.join(BASE_DIR, "K-Chart-Hub-MacMini.zip")
PORT = int(os.environ.get("KCHART_PORT", "8765"))
HOST = os.environ.get("KCHART_HOST", "0.0.0.0")
AUTO_REFRESH_SECONDS = 600  # 10 minutes
SERVER_START_TS = int(time.time())


def init_db():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ts INTEGER NOT NULL,
            updated_local TEXT NOT NULL,
            updated_kst TEXT NOT NULL,
            top_song TEXT,
            top_artist TEXT,
            ak_status TEXT,
            payload_json TEXT NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS watchlist (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            term TEXT UNIQUE NOT NULL,
            created_at INTEGER NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            val TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()


def get_setting(key: str, default: str = "") -> str:
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("SELECT val FROM settings WHERE key = ?", (key,))
    row = cur.fetchone()
    conn.close()
    return row[0] if row else default


def set_setting(key: str, val: str):
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("INSERT OR REPLACE INTO settings (key, val) VALUES (?, ?)", (key, val))
    conn.commit()
    conn.close()


class TunnelManager:
    """
    Built-in Cloudflare Quick Tunnel manager so the user can enable/disable 4G/5G remote access
    with 1 click right inside the web interface (and automatically restore it after Mac reboots!).
    """

    def __init__(self, port: int):
        self.port = port
        self.proc = None
        self.public_url = ""
        self.status = "stopped"  # stopped | starting | active | error
        self.error = ""
        self._monitor_task = None

    def _binary_path(self) -> str:
        os.makedirs(BIN_DIR, exist_ok=True)
        exe = "cloudflared.exe" if platform.system() == "Windows" else "cloudflared"
        sys_bin = shutil.which(exe)
        if sys_bin:
            return sys_bin
        return os.path.join(BIN_DIR, exe)

    def _download_binary_sync(self, dest: str):
        sys_name = platform.system()
        arch = platform.machine().lower()
        base = "https://github.com/cloudflare/cloudflared/releases/latest/download"
        if sys_name == "Darwin":
            tgz_name = "cloudflared-darwin-arm64.tgz" if "arm" in arch or "aarch64" in arch else "cloudflared-darwin-amd64.tgz"
            tgz_path = dest + ".tgz"
            urllib.request.urlretrieve(f"{base}/{tgz_name}", tgz_path)
            with tarfile.open(tgz_path, "r:gz") as tf:
                tf.extractall(os.path.dirname(dest))
            os.remove(tgz_path)
            os.chmod(dest, os.stat(dest).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        elif sys_name == "Windows":
            url = f"{base}/cloudflared-windows-amd64.exe"
            urllib.request.urlretrieve(url, dest)
        else:
            bin_name = "cloudflared-linux-arm64" if "arm" in arch or "aarch64" in arch else "cloudflared-linux-amd64"
            urllib.request.urlretrieve(f"{base}/{bin_name}", dest)
            os.chmod(dest, os.stat(dest).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

    async def start(self):
        if self.status in ("starting", "active") and self.proc and self.proc.returncode is None:
            return
        self.status = "starting"
        self.error = ""
        set_setting("tunnel_enabled", "1")
        if self._monitor_task and not self._monitor_task.done():
            self._monitor_task.cancel()
        self._monitor_task = asyncio.create_task(self._run_forever())

    async def stop(self):
        set_setting("tunnel_enabled", "0")
        self.status = "stopped"
        self.public_url = ""
        if os.path.exists(TUNNEL_FILE):
            try:
                os.remove(TUNNEL_FILE)
            except Exception:
                pass
        if self._monitor_task and not self._monitor_task.done():
            self._monitor_task.cancel()
        if self.proc and self.proc.returncode is None:
            try:
                self.proc.terminate()
                await asyncio.wait_for(self.proc.wait(), timeout=3)
            except Exception:
                try:
                    self.proc.kill()
                except Exception:
                    pass
        self.proc = None

    async def _run_forever(self):
        while get_setting("tunnel_enabled", "0") == "1":
            try:
                bin_path = self._binary_path()
                if not os.path.exists(bin_path):
                    self.status = "starting"
                    await asyncio.to_thread(self._download_binary_sync, bin_path)

                self.public_url = ""
                self.proc = await asyncio.create_subprocess_exec(
                    bin_path,
                    "tunnel",
                    "--no-autoupdate",
                    "--url",
                    f"http://127.0.0.1:{self.port}",
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                )

                while True:
                    line_bytes = await self.proc.stdout.readline()
                    if not line_bytes:
                        break
                    line = line_bytes.decode("utf-8", errors="replace")
                    m = re.search(r"https://[a-zA-Z0-9\-]+\.trycloudflare\.com", line)
                    if m:
                        self.public_url = m.group(0)
                        self.status = "active"
                        try:
                            with open(TUNNEL_FILE, "w", encoding="utf-8") as f:
                                f.write(self.public_url)
                        except Exception:
                            pass

                await self.proc.wait()
            except asyncio.CancelledError:
                break
            except Exception as e:
                self.status = "error"
                self.error = str(e)

            if get_setting("tunnel_enabled", "0") == "1":
                self.status = "starting"
                await asyncio.sleep(5)


def detect_network_urls(port: int, tunnel_mgr: TunnelManager = None) -> dict:
    ips = set()
    for target in (("8.8.8.8", 80), ("1.1.1.1", 80), ("192.168.1.1", 80)):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.2)
            s.connect(target)
            ip = s.getsockname()[0]
            s.close()
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.add(ip)
        except Exception:
            pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.add(ip)
    except Exception:
        hostname = "Mac-mini"

    if platform.system() == "Darwin":
        try:
            b_host = subprocess.check_output(["scutil", "--get", "LocalHostName"], text=True, timeout=1.5).strip()
            if b_host:
                hostname = b_host
        except Exception:
            pass

    if platform.system() in ("Darwin", "Linux"):
        try:
            out = subprocess.check_output(["ifconfig"], text=True, timeout=1.5, stderr=subprocess.DEVNULL)
            for m in re.findall(r"inet\s+(\d+\.\d+\.\d+\.\d+)", out):
                if not m.startswith("127.") and not m.startswith("169.254."):
                    ips.add(m)
        except Exception:
            pass

    lan_ips = sorted([ip for ip in ips if not ip.startswith("100.")])
    tailscale_ips = sorted([ip for ip in ips if ip.startswith("100.")])

    clean_host = re.sub(r"\.local$", "", hostname.strip())
    bonjour_url = f"http://{clean_host}.local:{port}"
    lan_urls = [f"http://{ip}:{port}" for ip in lan_ips]
    tailscale_urls = [f"http://{ip}:{port}" for ip in tailscale_ips]

    public_tunnel = ""
    tunnel_status = "stopped"
    tunnel_error = ""
    if tunnel_mgr:
        public_tunnel = tunnel_mgr.public_url
        tunnel_status = tunnel_mgr.status
        tunnel_error = tunnel_mgr.error

    if not public_tunnel and os.path.exists(TUNNEL_FILE):
        try:
            txt = open(TUNNEL_FILE, encoding="utf-8").read().strip()
            m = re.search(r"https://[a-zA-Z0-9\-]+\.trycloudflare\.com", txt)
            if m:
                public_tunnel = m.group(0)
                tunnel_status = "active"
        except Exception:
            pass

    primary = public_tunnel or (lan_urls[0] if lan_urls else bonjour_url)
    mac_setup_url = f"{lan_urls[0]}/mac" if lan_urls else f"http://localhost:{port}/mac"
    return {
        "port": port,
        "hostname": clean_host,
        "os": platform.system(),
        "managed247": os.environ.get("KCHART_MANAGED_247") == "1",
        "uptimeSeconds": int(time.time()) - SERVER_START_TS,
        "bonjourUrl": bonjour_url,
        "lanUrls": lan_urls,
        "tailscaleUrls": tailscale_urls,
        "publicTunnelUrl": public_tunnel,
        "tunnelStatus": tunnel_status,
        "tunnelError": tunnel_error,
        "primaryMobileUrl": primary,
        "macSetupUrl": mac_setup_url,
        "hasMacKit": os.path.exists(MAC_ZIP_PATH),
    }


def save_snapshot(data: dict):
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    u_items = data.get("unified", {}).get("items", [])
    top = u_items[0] if u_items else {}
    ak = "ALL-KILL" if data.get("unified", {}).get("allKillSong") else (
        "NEAR-AK" if data.get("unified", {}).get("nearAkSong") else ""
    )
    cur.execute(
        """
        INSERT INTO snapshots (ts, updated_local, updated_kst, top_song, top_artist, ak_status, payload_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            data["timestamp"],
            data["updatedAtLocal"],
            data["updatedAtKst"],
            top.get("title", ""),
            top.get("artist", ""),
            ak,
            json.dumps(data, ensure_ascii=False),
        ),
    )
    cur.execute(
        """
        DELETE FROM snapshots WHERE id NOT IN (
            SELECT id FROM snapshots ORDER BY id DESC LIMIT 50
        )
        """
    )
    conn.commit()
    conn.close()


def load_last_snapshot():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("SELECT payload_json FROM snapshots ORDER BY id DESC LIMIT 1")
    row = cur.fetchone()
    conn.close()
    if row:
        try:
            return json.loads(row[0])
        except Exception:
            return None
    return None


def get_history_summary():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute(
        "SELECT id, ts, updated_local, updated_kst, top_song, top_artist, ak_status FROM snapshots ORDER BY id DESC LIMIT 20"
    )
    rows = cur.fetchall()
    conn.close()
    return [
        {
            "id": r[0],
            "timestamp": r[1],
            "updatedLocal": r[2],
            "updatedKst": r[3],
            "topSong": r[4],
            "topArtist": r[5],
            "akStatus": r[6],
        }
        for r in rows
    ]


def get_watchlist():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("SELECT term FROM watchlist ORDER BY created_at DESC")
    rows = [r[0] for r in cur.fetchall()]
    conn.close()
    return rows


def add_watchlist(term: str):
    clean = term.strip()
    if not clean:
        return get_watchlist()
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute(
        "INSERT OR IGNORE INTO watchlist (term, created_at) VALUES (?, ?)",
        (clean, int(time.time())),
    )
    conn.commit()
    conn.close()
    return get_watchlist()


def remove_watchlist(term: str):
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("DELETE FROM watchlist WHERE LOWER(term) = LOWER(?)", (term.strip(),))
    conn.commit()
    conn.close()
    return get_watchlist()


class ChartHubState:
    def __init__(self):
        self.current_data = load_last_snapshot()
        self.lock = asyncio.Lock()

    async def refresh(self) -> dict:
        async with self.lock:
            fresh = await fetch_all_charts()
            if self.current_data and "charts" in self.current_data:
                for cid, c_obj in fresh["charts"].items():
                    if c_obj["count"] == 0 and cid in self.current_data["charts"]:
                        prev = self.current_data["charts"][cid]
                        if prev.get("count", 0) > 0:
                            c_obj["items"] = prev["items"]
                            c_obj["count"] = prev["count"]
                            c_obj["status"] = "cached"
            self.current_data = fresh
            save_snapshot(fresh)
            return fresh


async def auto_refresh_worker(app: web.Application):
    state: ChartHubState = app["state"]
    try:
        await state.refresh()
        print(f"[K-Chart Hub] Coleta inicial concluída às {state.current_data['updatedAtLocal']}")
    except Exception as e:
        print(f"[K-Chart Hub] Erro na coleta inicial: {e}")

    while True:
        await asyncio.sleep(AUTO_REFRESH_SECONDS)
        try:
            await state.refresh()
            print(f"[K-Chart Hub] Auto-refresh concluído às {state.current_data['updatedAtLocal']}")
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[K-Chart Hub] Erro no auto-refresh: {e}")


async def handle_index(request: web.Request):
    return web.FileResponse(os.path.join(STATIC_DIR, "index.html"))


async def handle_mac_page(request: web.Request):
    return web.FileResponse(os.path.join(STATIC_DIR, "mac.html"))


async def handle_manifest(request: web.Request):
    return web.FileResponse(
        os.path.join(STATIC_DIR, "manifest.json"),
        headers={"Content-Type": "application/manifest+json"},
    )


async def handle_sw(request: web.Request):
    return web.FileResponse(
        os.path.join(STATIC_DIR, "sw.js"),
        headers={
            "Content-Type": "application/javascript",
            "Service-Worker-Allowed": "/",
        },
    )


async def handle_health(request: web.Request):
    state: ChartHubState = request.app["state"]
    tm: TunnelManager = request.app["tunnel"]
    last_ts = state.current_data["timestamp"] if state.current_data else 0
    return web.json_response(
        {
            "status": "ok",
            "uptimeSeconds": int(time.time()) - SERVER_START_TS,
            "lastSnapshotAgeSeconds": (int(time.time()) - last_ts) if last_ts else None,
            "tunnelStatus": tm.status,
            "tunnelUrl": tm.public_url,
        }
    )


async def handle_network(request: web.Request):
    tm: TunnelManager = request.app["tunnel"]
    return web.json_response(detect_network_urls(PORT, tm))


async def handle_tunnel_toggle(request: web.Request):
    tm: TunnelManager = request.app["tunnel"]
    body = await request.json()
    enable = bool(body.get("enable"))
    if enable:
        await tm.start()
        # Wait up to 8s for public URL to appear so single click often returns ready URL immediately
        for _ in range(16):
            if tm.public_url or tm.status == "error":
                break
            await asyncio.sleep(0.5)
    else:
        await tm.stop()
    return web.json_response(detect_network_urls(PORT, tm))


async def handle_qr(request: web.Request):
    tm: TunnelManager = request.app["tunnel"]
    url = request.query.get("url", "").strip()
    if not url:
        net = detect_network_urls(PORT, tm)
        url = net["primaryMobileUrl"]
    svg = generate_qr_svg(url)
    return web.Response(text=svg, content_type="image/svg+xml")


async def handle_download_mac_kit(request: web.Request):
    if not os.path.exists(MAC_ZIP_PATH):
        return web.json_response({"error": "Pacote Mac mini ainda não gerado."}, status=404)
    return web.FileResponse(
        MAC_ZIP_PATH,
        headers={
            "Content-Disposition": 'attachment; filename="K-Chart-Hub-MacMini.zip"',
        },
    )


async def handle_get_charts(request: web.Request):
    state: ChartHubState = request.app["state"]
    if not state.current_data:
        await state.refresh()
    payload = {
        **state.current_data,
        "watchlist": get_watchlist(),
        "history": get_history_summary(),
        "chartOrder": list(CHART_META.keys()),
    }
    return web.json_response(payload)


async def handle_post_refresh(request: web.Request):
    state: ChartHubState = request.app["state"]
    await state.refresh()
    payload = {
        **state.current_data,
        "watchlist": get_watchlist(),
        "history": get_history_summary(),
        "chartOrder": list(CHART_META.keys()),
    }
    return web.json_response(payload)


async def handle_watchlist_add(request: web.Request):
    body = await request.json()
    term = str(body.get("term", ""))
    wl = add_watchlist(term)
    return web.json_response({"watchlist": wl})


async def handle_watchlist_delete(request: web.Request):
    term = request.query.get("term", "")
    wl = remove_watchlist(term)
    return web.json_response({"watchlist": wl})


async def on_startup(app: web.Application):
    app["bg_worker"] = asyncio.create_task(auto_refresh_worker(app))
    tm: TunnelManager = app["tunnel"]
    if get_setting("tunnel_enabled", "0") == "1":
        await tm.start()


async def on_cleanup(app: web.Application):
    worker = app.get("bg_worker")
    if worker:
        worker.cancel()
        try:
            await worker
        except asyncio.CancelledError:
            pass
    tm: TunnelManager = app["tunnel"]
    if tm.proc and tm.proc.returncode is None:
        tm.proc.terminate()


def create_app() -> web.Application:
    init_db()
    app = web.Application()
    app["state"] = ChartHubState()
    app["tunnel"] = TunnelManager(PORT)
    app.on_startup.append(on_startup)
    app.on_cleanup.append(on_cleanup)

    app.router.add_get("/", handle_index)
    app.router.add_get("/mac", handle_mac_page)
    app.router.add_get("/manifest.json", handle_manifest)
    app.router.add_get("/sw.js", handle_sw)
    app.router.add_get("/api/health", handle_health)
    app.router.add_get("/api/network", handle_network)
    app.router.add_post("/api/tunnel/toggle", handle_tunnel_toggle)
    app.router.add_get("/api/qr", handle_qr)
    app.router.add_get("/download/mac-mini-kit.zip", handle_download_mac_kit)
    app.router.add_get("/api/charts", handle_get_charts)
    app.router.add_post("/api/refresh", handle_post_refresh)
    app.router.add_post("/api/watchlist", handle_watchlist_add)
    app.router.add_delete("/api/watchlist", handle_watchlist_delete)
    app.router.add_static("/static", STATIC_DIR, show_index=False)
    return app


if __name__ == "__main__":
    init_db()
    net = detect_network_urls(PORT)
    print("==========================================================")
    print(f"  K-CHART HUB 24/7 ATIVO:       http://localhost:{PORT}")
    for u in net["lanUrls"]:
        print(f"  Acesso no Celular (Wi-Fi):    {u}")
        print(f"  Instalar no Mac mini:         {u}/mac")
    print(f"  Acesso Bonjour (Mac/iPhone):  {net['bonjourUrl']}")
    print("==========================================================")
    web.run_app(create_app(), host=HOST, port=PORT, print=None)
