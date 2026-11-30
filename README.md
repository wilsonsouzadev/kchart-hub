# 🎵 K-Chart Hub — Central Unificada de Charts Coreanos (24/7)

Sistema web completo e independente (Desktop + Mobile PWA + Servidor 24/7 para **Mac mini**) para acompanhar em tempo real as **10 principais paradas musicais da Coreia do Sul** em um único lugar.

---

## 📊 Plataformas Monitoradas ao Vivo

1. **Melon TOP 100** (`멜론 TOP 100`) — Principal parada coreana (24h + 1h)
2. **Genie Top 100** (`지니 실시간`) — Tempo real
3. **FLO Chart** (`플로 24시간`) — Top 100 de 24 horas
4. **Bugs Realtime** (`벅스 실시간`) — Tempo real
5. **Naver VIBE Top 100** (`바이브 오늘 Top 100`) — Ranking diário
6. **Circle Digital Chart** (`써클 디지털 차트`, ex-Gaon) — Parada oficial consolidada com Circle Score
7. **Melon HOT 100** (`멜론 HOT 100`) — Lançamentos em alta (até 100 dias)
8. **YouTube Coreia** (`유튜브 한국`) — Top músicas e visualizações semanais
9. **Spotify Coreia** (`스포티파이 한국 Daily`) — Ranking diário com streams/dia
10. **Apple Music Coreia** (`애플뮤직 한국 Top 50`) — Top 50 da Coreia do Sul

---

## ✨ Principais Recursos

- **🔥 Detector Automático de All-Kill & K-Score:** Identifica automaticamente quando uma faixa conquista `#1` simultâneo nos 5 grandes serviços domésticos do iChart (Melon, Genie, FLO, Bugs e VIBE).
- **🏆 Matriz Unificada (estilo iChart):** Compara lado a lado a posição de cada música nas 10 plataformas, com modal de Raio-X detalhado e atalho direto para o YouTube.
- **📊 Sala de Controle Multi-Colunas:** Visualize os rankings lado a lado na mesma tela (com *swipe* horizontal suave no celular).
- **📱 100% Mobile & PWA Instalável:** Interface responsiva nativa com barra inferior para o polegar, cards mobile dedicados e suporte para adicionar à Tela de Início no iOS e Android.
- **⭐ Monitor de Fandom (Watchlist) & Histórico SQLite:** Fixe seus grupos/artistas favoritos e acompanhe snapshots automáticos a cada 10 minutos.
- **🇰🇷 Relógio Oficial de Seul (KST):** Exibe o horário coreano em tempo real e a contagem regressiva para a próxima virada horária dos charts.
- **🌎 Acesso Local (Wi-Fi / Bonjour) e Externo (4G/5G):** Gerador nativo de QR Code (`.local` e IP da rede) + gerenciador integrado de túnel HTTPS (`cloudflared`) de 1 clique.

---

## 🍎 Rodando 24/7 no Mac mini (Reinício Automático no Boot)

O projeto já inclui o pacote pronto **[`K-Chart-Hub-MacMini.zip`](./K-Chart-Hub-MacMini.zip)**:

1. Baixe e extraia `K-Chart-Hub-MacMini.zip` no Mac mini.
2. Dê dois cliques em **`Instalar K-Chart Hub 24h.command`** *(na primeira execução, clique com o botão direito → Abrir e confirme com Touch ID/senha)*.
3. O instalador configura automaticamente:
   - Cópia independente em `/Users/Shared/KChartHub`
   - Serviço de boot nativo do macOS (`/Library/LaunchDaemons/com.kcharthub.daemon.plist`) — liga sozinho mesmo antes do login após quedas de energia ou reinícios
   - Supervisor `watchdog.py` + proteção anti-suspensão (`pmset` / `caffeinate`)
   - Liberação automática no Firewall do macOS e abertura do painel com QR Code para o celular (`http://<NomeDoMac>.local:8765`)

---

## 💻 Execução no Windows

Dê dois cliques em **`Abrir K-Chart Hub.vbs`** para iniciar o servidor silenciosamente em segundo plano e abrir `http://localhost:8765`.
