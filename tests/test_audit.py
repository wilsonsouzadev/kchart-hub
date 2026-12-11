import json
import os
import py_compile
import re
import sys
import tempfile
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT_DIR)

import qr_svg
import scrapers
import server


class CodeAndSecurityAuditTests(unittest.TestCase):
    """Auditoria estática de sintaxe, arquivos proibidos e vazamento de segredos."""

    PY_FILES = ["server.py", "scrapers.py", "watchdog.py", "qr_svg.py"]
    STATIC_FILES = [
        "static/index.html",
        "static/styles.css",
        "static/grid-bg.js",
        "static/app.js",
        "static/manifest.json",
        "static/sw.js",
        "static/icon.svg",
    ]

    def test_python_files_compile_cleanly(self):
        for rel in self.PY_FILES:
            path = os.path.join(ROOT_DIR, rel)
            self.assertTrue(os.path.exists(path), f"Arquivo obrigatório ausente: {rel}")
            py_compile.compile(path, doraise=True)

    def test_static_and_pwa_assets_valid(self):
        for rel in self.STATIC_FILES:
            path = os.path.join(ROOT_DIR, rel)
            self.assertTrue(os.path.exists(path), f"Asset estático ausente: {rel}")
            self.assertGreater(os.path.getsize(path), 20, f"Asset vazio ou corrompido: {rel}")

        manifest_path = os.path.join(ROOT_DIR, "static", "manifest.json")
        with open(manifest_path, encoding="utf-8") as f:
            manifest = json.load(f)
        self.assertEqual(manifest.get("display"), "standalone")
        self.assertTrue(manifest.get("icons"))

    def test_no_hardcoded_secrets_or_forbidden_artifacts(self):
        secret_patterns = [
            re.compile(r"ghp_[A-Za-z0-9]{30,}"),
            re.compile(r"github_pat_[A-Za-z0-9_]{30,}"),
            re.compile(r"AIza[0-9A-Za-z\-_]{35}"),
            re.compile(r"sk-[A-Za-z0-9]{32,}"),
            re.compile(r"-----BEGIN (?:RSA|OPENSSH|EC) PRIVATE KEY-----"),
        ]
        for dirpath, dirnames, filenames in os.walk(ROOT_DIR):
            dirnames[:] = [d for d in dirnames if d not in (".git", "__pycache__", ".venv", "venv", "bin", "logs")]
            for fname in filenames:
                self.assertFalse(
                    fname.endswith((".vbs", ".exe", ".dll")),
                    f"Executável/script Windows proibido encontrado no repositório: {fname}",
                )
                fpath = os.path.join(dirpath, fname)
                if fname.endswith((".py", ".js", ".html", ".css", ".json", ".md", ".yml", ".yaml")):
                    with open(fpath, encoding="utf-8", errors="ignore") as f:
                        content = f.read()
                    for pat in secret_patterns:
                        self.assertIsNone(
                            pat.search(content),
                            f"Possível credencial/segredo detectado em {fname}!",
                        )


class CoreLogicTests(unittest.TestCase):
    """Testa parsers HTML, QR Code SVG e motor de cálculo de All-Kill / Ranking Unificado."""

    def test_qr_code_generation(self):
        url = "http://Mac-mini.local:8765"
        matrix = qr_svg.make_qr_matrix(url)
        self.assertGreaterEqual(len(matrix), 21)
        self.assertEqual(len(matrix), len(matrix[0]))
        svg = qr_svg.generate_qr_svg(url)
        self.assertIn("<svg", svg)
        self.assertIn("<path", svg)

    def test_melon_html_parser(self):
        sample_html = """
        <table><tbody>
          <tr class="lst50" data-song-no="123456">
            <td><span class="rank ">1</span></td>
            <td><span class="rank_wrap"><span class="bullet_icons rank_up"></span><span class="up">2</span></span></td>
            <td><img src="https://cdnimg.melon.co.kr/album/test.jpg/melon/resize/120" /></td>
            <td><div class="ellipsis rank01"><a href="#">Supernova</a></div>
                <div class="ellipsis rank02"><a href="#">aespa</a></div></td>
            <td><div class="ellipsis rank03"><a href="#">Armageddon</a></div></td>
          </tr>
        </tbody></table>
        """
        parsed = scrapers.parse_melon_html(sample_html, "melon_top100")
        self.assertEqual(len(parsed), 1)
        self.assertEqual(parsed[0]["rank"], 1)
        self.assertEqual(parsed[0]["title"], "Supernova")
        self.assertEqual(parsed[0]["artist"], "aespa")
        self.assertEqual(parsed[0]["changeType"], "up")
        self.assertEqual(parsed[0]["changeVal"], 2)

    def test_unified_all_kill_detection(self):
        fake_charts = {}
        for cid in scrapers.CHART_META:
            fake_charts[cid] = {
                "meta": scrapers.CHART_META[cid],
                "status": "ok",
                "count": 1,
                "items": [
                    {
                        "rank": 1,
                        "title": "체포하겠어",
                        "artist": "ILLIT" if cid == "spotify_kr" else "아일릿",
                        "album": "Single",
                        "image": "https://example.com/cover.jpg",
                        "changeType": "same",
                        "changeVal": 0,
                        "extra": "",
                        "url": "https://example.com",
                        "ytUrl": "https://youtube.com",
                    }
                ],
            }
        unified = scrapers.build_unified_ranking(fake_charts)
        self.assertIsNotNone(unified["allKillSong"], "Deveria detectar ALL-KILL quando #1 nas 5 plataformas do iChart")
        self.assertEqual(unified["items"][0]["akStatus"], "ALL-KILL")
        self.assertEqual(unified["items"][0]["ichartOnes"], 5)


class ServerApiIntegrationTests(unittest.IsolatedAsyncioTestCase):
    """Sobe o servidor aiohttp real em porta efêmera e audita os endpoints HTTP."""

    async def asyncSetUp(self):
        self.tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self.tmp_db.close()
        self.orig_db = server.DB_PATH
        server.DB_PATH = self.tmp_db.name

        # Evita chamadas externas reais durante o teste de integração de rotas
        self.orig_worker = server.auto_refresh_worker

        async def noop_worker(app):
            return

        server.auto_refresh_worker = noop_worker
        app = server.create_app()
        app["state"].current_data = {
            "updatedAtLocal": "30/11/2026 00:00:00",
            "updatedAtKst": "2026-11-30 12:00:00 KST",
            "timestamp": 1795990000,
            "charts": {cid: {"meta": m, "status": "ok", "count": 0, "latencyMs": 10, "items": []} for cid, m in scrapers.CHART_META.items()},
            "unified": {"items": [], "leaders": [], "allKillSong": None, "nearAkSong": None},
        }

        self.runner = server.web.AppRunner(app)
        await self.runner.setup()
        self.site = server.web.TCPSite(self.runner, "127.0.0.1", 0)
        await self.site.start()
        self.port = self.site._server.sockets[0].getsockname()[1]
        self.base_url = f"http://127.0.0.1:{self.port}"

    async def asyncTearDown(self):
        await self.runner.cleanup()
        server.DB_PATH = self.orig_db
        server.auto_refresh_worker = self.orig_worker
        if os.path.exists(self.tmp_db.name):
            os.remove(self.tmp_db.name)

    async def test_core_http_endpoints(self):
        import aiohttp

        async with aiohttp.ClientSession() as session:
            # 1. Healthcheck 24/7
            async with session.get(f"{self.base_url}/api/health") as r:
                self.assertEqual(r.status, 200)
                body = await r.json()
                self.assertEqual(body["status"], "ok")

            # 2. Network & Bonjour discovery
            async with session.get(f"{self.base_url}/api/network") as r:
                self.assertEqual(r.status, 200)
                net = await r.json()
                self.assertIn("bonjourUrl", net)

            # 3. QR Code SVG
            async with session.get(f"{self.base_url}/api/qr?url=http://mac-mini.local:8765") as r:
                self.assertEqual(r.status, 200)
                self.assertIn("image/svg+xml", r.headers.get("Content-Type", ""))

            # 4. Watchlist CRUD
            async with session.post(f"{self.base_url}/api/watchlist", json={"term": "ILLIT"}) as r:
                self.assertEqual(r.status, 200)
                wl = await r.json()
                self.assertIn("ILLIT", wl["watchlist"])

            # 5. PWA Manifest & Dashboard HTML
            async with session.get(f"{self.base_url}/manifest.json") as r:
                self.assertEqual(r.status, 200)
            async with session.get(f"{self.base_url}/") as r:
                self.assertEqual(r.status, 200)


if __name__ == "__main__":
    unittest.main()
