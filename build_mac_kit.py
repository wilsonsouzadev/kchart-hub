import os
import zipfile

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_ZIP = os.path.join(BASE_DIR, "K-Chart-Hub-MacMini.zip")

INSTALL_COMMAND = """#!/bin/bash
set -e

clear
echo "================================================================"
echo "  🍎 K-CHART HUB — SISTEMA INDEPENDENTE 24/7 PARA MAC MINI"
echo "================================================================"
echo ""

SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_USER="$(id -un)"
SHARED_DIR="/Users/Shared/KChartHub"

# Localizar Python 3 no macOS (Apple Silicon, Intel ou nativo)
PY_BIN=""
for candidate in /opt/homebrew/bin/python3 /usr/local/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3 /usr/bin/python3; do
  if [ -x "$candidate" ]; then
    PY_BIN="$candidate"
    break
  fi
done

if [ -z "$PY_BIN" ]; then
  PY_BIN="$(command -v python3 || true)"
fi

if [ -z "$PY_BIN" ]; then
  osascript -e 'display alert "Suporte Python necessário" message "O macOS abrirá o instalador oficial da Apple (Command Line Tools). Clique em Instalar e, ao terminar, abra este arquivo novamente."' || true
  xcode-select --install || true
  exit 1
fi

echo "-> Preparando pasta independente em $SHARED_DIR..."
mkdir -p "$SHARED_DIR/app/static"
mkdir -p "$SHARED_DIR/logs"

cp -f "$SRC_DIR/app/server.py" "$SHARED_DIR/app/server.py"
cp -f "$SRC_DIR/app/scrapers.py" "$SHARED_DIR/app/scrapers.py"
cp -f "$SRC_DIR/app/qr_svg.py" "$SHARED_DIR/app/qr_svg.py"
cp -f "$SRC_DIR/app/watchdog.py" "$SHARED_DIR/app/watchdog.py"
cp -f "$SRC_DIR/app/static/"* "$SHARED_DIR/app/static/"

echo "-> Criando ambiente independente e instalando motor de rede..."
if [ ! -d "$SHARED_DIR/.venv" ]; then
  "$PY_BIN" -m venv "$SHARED_DIR/.venv"
fi
"$SHARED_DIR/.venv/bin/pip" install --quiet --upgrade pip
"$SHARED_DIR/.venv/bin/pip" install --quiet aiohttp

VENV_PY="$SHARED_DIR/.venv/bin/python"

# Criar script auxiliar privilegiado para instalar LaunchDaemon de Boot + Anti-Sleep + Firewall
PRIV_SCRIPT="$SHARED_DIR/setup_daemon.sh"
cat > "$PRIV_SCRIPT" <<EOF
#!/bin/bash
set -e
DAEMON_PLIST="/Library/LaunchDaemons/com.kcharthub.daemon.plist"

# Remover versoes anteriores se existirem
launchctl bootout system "\$DAEMON_PLIST" >/dev/null 2>&1 || launchctl unload "\$DAEMON_PLIST" >/dev/null 2>&1 || true

cat > "\$DAEMON_PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.kcharthub.daemon</string>
    <key>UserName</key>
    <string>$TARGET_USER</string>
    <key>ProgramArguments</key>
    <array>
        <string>$VENV_PY</string>
        <string>$SHARED_DIR/app/watchdog.py</string>
    </array>
    <key>WorkingDirectory</key>
    <string>$SHARED_DIR/app</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>KCHART_HOST</key>
        <string>0.0.0.0</string>
        <key>KCHART_PORT</key>
        <string>8765</string>
        <key>KCHART_MANAGED_247</key>
        <string>1</string>
    </dict>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>ThrottleInterval</key>
    <integer>5</integer>
    <key>StandardOutPath</key>
    <string>$SHARED_DIR/logs/daemon.out.log</string>
    <key>StandardErrorPath</key>
    <string>$SHARED_DIR/logs/daemon.err.log</string>
</dict>
</plist>
PLIST

chown root:wheel "\$DAEMON_PLIST"
chmod 644 "\$DAEMON_PLIST"
chown -R "$TARGET_USER":staff "$SHARED_DIR"

# Configurar energia do Mac mini para servidor 24/7:
# - sleep 0: nunca suspende a CPU/rede (o monitor continua podendo apagar normalmente!)
# - autorestart 1: religa o Mac mini sozinho apos queda de energia
# - tcpkeepalive 1 / womp 1: mantem Wi-Fi/Ethernet sempre acessivel pelo celular
pmset -a sleep 0 tcpkeepalive 1 womp 1 autorestart 1 >/dev/null 2>&1 || true

# Liberar no Firewall do macOS para acesso de celulares e outros dispositivos
if [ -x /usr/libexec/ApplicationFirewall/socketfilterfw ]; then
  /usr/libexec/ApplicationFirewall/socketfilterfw --add "$VENV_PY" >/dev/null 2>&1 || true
  /usr/libexec/ApplicationFirewall/socketfilterfw --unblockapp "$VENV_PY" >/dev/null 2>&1 || true
fi

launchctl bootstrap system "\$DAEMON_PLIST" >/dev/null 2>&1 || launchctl load -w "\$DAEMON_PLIST"
EOF
chmod +x "$PRIV_SCRIPT"

echo ""
echo "-> Solicitando permissao do macOS (Touch ID / Senha) para ativar"
echo "   o reinicio automatico no boot do Mac mini e anti-suspensao 24/7..."

if osascript -e "do shell script \\"$PRIV_SCRIPT\\" with administrator privileges"; then
  MODE_MSG="Serviço de Boot 24/7 (liga até antes do login no Mac + anti-suspensão ativo)"
else
  echo "-> Permissão de administrador cancelada; ativando no modo Usuário (LaunchAgent)..."
  AGENT_DIR="$HOME/Library/LaunchAgents"
  AGENT_PLIST="$AGENT_DIR/com.kcharthub.server.plist"
  mkdir -p "$AGENT_DIR"
  cat > "$AGENT_PLIST" <<EOF2
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.kcharthub.server</string>
    <key>ProgramArguments</key>
    <array>
        <string>$VENV_PY</string>
        <string>$SHARED_DIR/app/watchdog.py</string>
    </array>
    <key>WorkingDirectory</key>
    <string>$SHARED_DIR/app</string>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>$SHARED_DIR/logs/agent.out.log</string>
    <key>StandardErrorPath</key>
    <string>$SHARED_DIR/logs/agent.err.log</string>
</dict>
</plist>
EOF2
  UID_NUM="$(id -u)"
  launchctl bootout "gui/$UID_NUM" "$AGENT_PLIST" >/dev/null 2>&1 || true
  launchctl bootstrap "gui/$UID_NUM" "$AGENT_PLIST" >/dev/null 2>&1 || launchctl load -w "$AGENT_PLIST"
  MODE_MSG="Serviço Automático de Login (LaunchAgent + Watchdog 24/7)"
fi

rm -f "$PRIV_SCRIPT"

echo "-> Aguardando o servidor iniciar..."
for i in $(seq 1 15); do
  if curl -fsS "http://127.0.0.1:8765/api/health" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

LOCAL_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "localhost")"
BONJOUR_HOST="$(scutil --get LocalHostName 2>/dev/null || hostname -s)"

echo ""
echo "================================================================"
echo "  ✅ K-CHART HUB INSTALADO E RODANDO 24/7 NO MAC MINI!"
echo "================================================================"
echo "  Modo:                   $MODE_MSG"
echo "  Pasta independente:     $SHARED_DIR"
echo "  No Mac mini:            http://localhost:8765"
echo "  No Celular (Fixo):      http://$BONJOUR_HOST.local:8765"
echo "  No Celular (IP Wi-Fi):  http://$LOCAL_IP:8765"
echo "================================================================"
echo ""
echo "Voce ja pode fechar esta janela! O sistema continuara rodando"
echo "sozinho 24/7 em segundo plano mesmo se reiniciar o Mac mini."

open "http://localhost:8765"
osascript -e "display dialog \\"✅ K-Chart Hub 24/7 está ativo no seu Mac mini!\\n\\n📱 No celular (Wi-Fi), acesse:\\nhttp://$BONJOUR_HOST.local:8765\\nou http://$LOCAL_IP:8765\\n\\n🌎 Para acessar fora de casa (4G/5G), clique no botão 'Celular & Mac mini' dentro do painel que acabou de abrir!\\" buttons {\\"Perfeito!\\"} default button 1 with title \\"K-Chart Hub 24/7\\"" >/dev/null 2>&1 || true
"""

UNINSTALL_COMMAND = """#!/bin/bash
clear
echo "Desativando servico 24/7 do K-Chart Hub..."
UID_NUM="$(id -u)"
launchctl bootout "gui/$UID_NUM" "$HOME/Library/LaunchAgents/com.kcharthub.server.plist" >/dev/null 2>&1 || true
rm -f "$HOME/Library/LaunchAgents/com.kcharthub.server.plist"

osascript -e 'do shell script "launchctl bootout system /Library/LaunchDaemons/com.kcharthub.daemon.plist >/dev/null 2>&1 || true; rm -f /Library/LaunchDaemons/com.kcharthub.daemon.plist" with administrator privileges' >/dev/null 2>&1 || true

echo "✅ Servico removido com sucesso."
"""

README_TXT = """================================================================
🍎 K-CHART HUB — SISTEMA INDEPENDENTE 24/7 PARA MAC MINI
================================================================

COMO INSTALAR EM 2 CLIQUES (SEM DIGITAR NENHUM COMANDO):

1. Dê dois cliques em:
   👉 "Instalar K-Chart Hub 24h.command"
   (Se na primeira vez o macOS mostrar um aviso de segurança,
   clique com o botão direito nele -> "Abrir" -> "Abrir").

2. Confirme com seu Touch ID ou senha do Mac quando solicitado.

PRONTO! O sistema passa a funcionar como um servidor dedicado:
- Totalmente independente (instalado em /Users/Shared/KChartHub)
- Liga sozinho no boot do Mac mini (mesmo antes de fazer login!)
- Religamento automático após queda de energia e proteção anti-suspensão
- Liberação automática no Firewall do macOS para outros aparelhos
- Para acessar do celular: escaneie o QR Code na tela ou abra
  http://<NomeDoSeuMac>.local:8765 (ou ative o botão 4G/5G no painel!)
"""


def add_utf8_file(zf: zipfile.ZipFile, arcname: str, content: str, executable: bool = False):
    normalized = content.replace("\r\n", "\n")
    info = zipfile.ZipInfo(arcname)
    info.create_system = 3  # Unix
    mode = 0o100755 if executable else 0o100644
    info.external_attr = mode << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    zf.writestr(info, normalized.encode("utf-8"))


def add_disk_file(zf: zipfile.ZipFile, disk_path: str, arcname: str):
    data = open(disk_path, "rb").read()
    if disk_path.endswith((".py", ".html", ".css", ".js", ".json", ".svg")):
        data = data.replace(b"\r\n", b"\n")
    info = zipfile.ZipInfo(arcname)
    info.create_system = 3  # Unix
    info.external_attr = 0o100644 << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    zf.writestr(info, data)


def build():
    root = "K-Chart-Hub-MacMini"
    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        add_utf8_file(zf, f"{root}/Instalar K-Chart Hub 24h.command", INSTALL_COMMAND, executable=True)
        add_utf8_file(zf, f"{root}/Desinstalar do Mac Mini.command", UNINSTALL_COMMAND, executable=True)
        add_utf8_file(zf, f"{root}/LEIA-ME.txt", README_TXT, executable=False)

        for fname in ("server.py", "scrapers.py", "qr_svg.py", "watchdog.py"):
            add_disk_file(zf, os.path.join(BASE_DIR, fname), f"{root}/app/{fname}")

        static_dir = os.path.join(BASE_DIR, "static")
        for sname in os.listdir(static_dir):
            fpath = os.path.join(static_dir, sname)
            if os.path.isfile(fpath):
                add_disk_file(zf, fpath, f"{root}/app/static/{sname}")

    print(f"Pacote independente gerado: {OUT_ZIP} ({os.path.getsize(OUT_ZIP)} bytes)")


if __name__ == "__main__":
    build()
