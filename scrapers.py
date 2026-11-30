import asyncio
import html as html_mod
import json
import os
import re
import sqlite3
import time
import urllib.parse
from datetime import datetime, timezone, timedelta
import aiohttp

KST = timezone(timedelta(hours=9))

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
}

CHART_META = {
    "melon_top100": {
        "id": "melon_top100",
        "name": "Melon TOP 100",
        "krName": "멜론 TOP 100",
        "badge": "MELON",
        "color": "#00CD3C",
        "category": "domestic",
        "ichart": True,
        "weight": 0.30,
        "typeLabel": "24h + 1h Tempo Real",
        "officialUrl": "https://www.melon.com/chart/index.htm",
    },
    "genie": {
        "id": "genie",
        "name": "Genie Top 100",
        "krName": "지니 실시간 차트",
        "badge": "GENIE",
        "color": "#0096FF",
        "category": "domestic",
        "ichart": True,
        "weight": 0.15,
        "typeLabel": "Tempo Real",
        "officialUrl": "https://www.genie.co.kr/chart/top200",
    },
    "flo": {
        "id": "flo",
        "name": "FLO Chart",
        "krName": "플로 24시간 차트",
        "badge": "FLO",
        "color": "#5B5BFF",
        "category": "domestic",
        "ichart": True,
        "weight": 0.15,
        "typeLabel": "24 Horas",
        "officialUrl": "https://www.music-flo.com/browse",
    },
    "bugs": {
        "id": "bugs",
        "name": "Bugs Realtime",
        "krName": "벅스 실시간 차트",
        "badge": "BUGS",
        "color": "#FF512F",
        "category": "domestic",
        "ichart": True,
        "weight": 0.06,
        "typeLabel": "Tempo Real",
        "officialUrl": "https://music.bugs.co.kr/chart",
    },
    "vibe": {
        "id": "vibe",
        "name": "Naver VIBE Top 100",
        "krName": "바이브 오늘 Top 100",
        "badge": "VIBE",
        "color": "#FF0066",
        "category": "domestic",
        "ichart": True,
        "weight": 0.10,
        "typeLabel": "Diário",
        "officialUrl": "https://vibe.naver.com/chart/total",
    },
    "youtube_kr": {
        "id": "youtube_kr",
        "name": "YouTube Coreia",
        "krName": "유튜브 뮤직 한국",
        "badge": "YOUTUBE",
        "color": "#FF204E",
        "category": "global_kr",
        "ichart": True,
        "weight": 0.12,
        "typeLabel": "Semanal Coreia",
        "officialUrl": "https://charts.youtube.com/charts/TopSongs/kr",
    },
    "circle": {
        "id": "circle",
        "name": "Circle Digital Chart",
        "krName": "써클 디지털 차트",
        "badge": "CIRCLE",
        "color": "#EC4899",
        "category": "official",
        "ichart": False,
        "weight": 0.06,
        "typeLabel": "Semanal Oficial (Gaon)",
        "officialUrl": "https://circlechart.kr/page_chart/onoff.circle?serviceGbn=ALL",
    },
    "melon_hot100": {
        "id": "melon_hot100",
        "name": "Melon HOT 100",
        "krName": "멜론 HOT 100",
        "badge": "HOT100",
        "color": "#22C55E",
        "category": "domestic",
        "ichart": False,
        "weight": 0.0,
        "typeLabel": "Lançamentos (100d)",
        "officialUrl": "https://www.melon.com/chart/hot100/index.htm",
    },
    "spotify_kr": {
        "id": "spotify_kr",
        "name": "Spotify Coreia",
        "krName": "스포티파이 한국 Daily",
        "badge": "SPOTIFY",
        "color": "#1DB954",
        "category": "global_kr",
        "ichart": False,
        "weight": 0.03,
        "typeLabel": "Diário Coreia",
        "officialUrl": "https://charts.spotify.com/charts/view/regional-kr-daily/latest",
    },
    "apple_kr": {
        "id": "apple_kr",
        "name": "Apple Music Coreia",
        "krName": "애플뮤직 한국 Top 50",
        "badge": "APPLE",
        "color": "#FA243C",
        "category": "global_kr",
        "ichart": False,
        "weight": 0.03,
        "typeLabel": "Top 50 Coreia",
        "officialUrl": "https://music.apple.com/kr/new",
    },
}


def clean_text(raw: str) -> str:
    if not raw:
        return ""
    no_tags = re.sub(r"<[^>]+>", "", raw)
    unescaped = html_mod.unescape(no_tags)
    return re.sub(r"\s+", " ", unescaped).strip()


def yt_search_url(artist: str, title: str) -> str:
    q = urllib.parse.quote_plus(f"{artist} {title} official")
    return f"https://www.youtube.com/results?search_query={q}"


def parse_melon_html(text: str, chart_id: str) -> list:
    items = []
    rows = re.findall(r'<tr[^>]*class="lst(?:50|100)"[^>]*>.*?</tr>', text, re.S)
    for row in rows:
        rank_m = re.search(r'<span class="rank\s*">(\d+)</span>', row)
        if not rank_m:
            continue
        rank = int(rank_m.group(1))

        # Rank change
        change_type = "same"
        change_val = 0
        if "rank_up" in row:
            change_type = "up"
            up_m = re.search(r'class="up">(\d+)</span>', row)
            change_val = int(up_m.group(1)) if up_m else 1
        elif "rank_down" in row:
            change_type = "down"
            dn_m = re.search(r'class="down">(\d+)</span>', row)
            change_val = -int(dn_m.group(1)) if dn_m else -1
        elif "rank_new" in row:
            change_type = "new"

        title_m = re.search(r'<div class="ellipsis rank01">.*?<a[^>]*>(.*?)</a>', row, re.S)
        title = clean_text(title_m.group(1)) if title_m else ""

        artist_block_m = re.search(r'<div class="ellipsis rank02">(.*?)</div>', row, re.S)
        artist = ""
        if artist_block_m:
            block = re.sub(r'<span class="checkEllipsis".*?</span>', "", artist_block_m.group(1), flags=re.S)
            artists = [clean_text(a) for a in re.findall(r"<a[^>]*>(.*?)</a>", block, re.S) if clean_text(a)]
            artist = ", ".join(dict.fromkeys(artists))

        album_m = re.search(r'<div class="ellipsis rank03">.*?<a[^>]*>(.*?)</a>', row, re.S)
        album = clean_text(album_m.group(1)) if album_m else ""

        img_m = re.search(r'<img[^>]+src="([^"]+)"', row)
        image = img_m.group(1) if img_m else ""
        if image:
            image = re.sub(r"/melon/resize/\d+", "/melon/resize/260", image)

        song_id_m = re.search(r'data-song-no="(\d+)"', row)
        song_id = song_id_m.group(1) if song_id_m else ""
        link = f"https://www.melon.com/song/detail.htm?songId={song_id}" if song_id else yt_search_url(artist, title)

        if title:
            items.append({
                "rank": rank,
                "title": title,
                "artist": artist,
                "album": album,
                "image": image,
                "changeType": change_type,
                "changeVal": change_val,
                "extra": "",
                "url": link,
                "ytUrl": yt_search_url(artist, title),
            })
    return items


async def fetch_melon(session: aiohttp.ClientSession, url: str, chart_id: str) -> list:
    async with session.get(url, headers={**HEADERS, "Referer": "https://www.melon.com/"}, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        text = await resp.text(errors="replace")
        return parse_melon_html(text, chart_id)


def parse_genie_page(text: str) -> list:
    items = []
    tbody_m = re.search(r"<tbody[^>]*>(.*?)</tbody>", text, re.S)
    body = tbody_m.group(1) if tbody_m else text
    rows = re.findall(r'<tr[^>]*class="list"[^>]*>.*?</tr>', body, re.S)
    for row in rows:
        num_m = re.search(r'<td class="number">\s*(\d+)', row)
        if not num_m:
            continue
        rank = int(num_m.group(1))

        change_type = "same"
        change_val = 0
        rank_span_m = re.search(r'<span class="rank">(.*?)</span>', row, re.S)
        if rank_span_m:
            rs = rank_span_m.group(1)
            if "rank-up" in rs:
                change_type = "up"
                v = re.search(r"(\d+)", re.sub(r"<span class=\"hide\">.*?</span>", "", rs))
                change_val = int(v.group(1)) if v else 1
            elif "rank-down" in rs:
                change_type = "down"
                v = re.search(r"(\d+)", re.sub(r"<span class=\"hide\">.*?</span>", "", rs))
                change_val = -int(v.group(1)) if v else -1
            elif "rank-new" in rs:
                change_type = "new"

        title_m = re.search(r'<a[^>]*class="title[^"]*"[^>]*>(.*?)</a>', row, re.S)
        raw_title = title_m.group(1) if title_m else ""
        # Remove ICON_19 badge if any
        raw_title = re.sub(r'<span class="icon[^>]*>.*?</span>', "", raw_title, flags=re.S)
        title = clean_text(raw_title)

        artist_m = re.search(r'<a[^>]*class="artist[^"]*"[^>]*>(.*?)</a>', row, re.S)
        artist = clean_text(artist_m.group(1)) if artist_m else ""

        album_m = re.search(r'<a[^>]*class="albumtitle[^"]*"[^>]*>(.*?)</a>', row, re.S)
        album = clean_text(album_m.group(1)) if album_m else ""

        img_m = re.search(r'<img[^>]+src="([^"]+)"', row)
        image = img_m.group(1) if img_m else ""
        if image.startswith("//"):
            image = "https:" + image

        song_id_m = re.search(r'songid="(\d+)"', row)
        link = f"https://www.genie.co.kr/detail/songInfo?xgnm={song_id_m.group(1)}" if song_id_m else yt_search_url(artist, title)

        if title:
            items.append({
                "rank": rank,
                "title": title,
                "artist": artist,
                "album": album,
                "image": image,
                "changeType": change_type,
                "changeVal": change_val,
                "extra": "",
                "url": link,
                "ytUrl": yt_search_url(artist, title),
            })
    return items


async def fetch_genie(session: aiohttp.ClientSession) -> list:
    async def get_pg(pg: int):
        url = f"https://www.genie.co.kr/chart/top200?pg={pg}"
        async with session.get(url, headers={**HEADERS, "Referer": "https://www.genie.co.kr/"}, timeout=aiohttp.ClientTimeout(total=15)) as resp:
            return parse_genie_page(await resp.text(errors="replace"))

    p1, p2 = await asyncio.gather(get_pg(1), get_pg(2))
    combined = p1 + p2
    combined.sort(key=lambda x: x["rank"])
    return combined[:100]


async def fetch_bugs(session: aiohttp.ClientSession) -> list:
    url = "https://music.bugs.co.kr/chart"
    async with session.get(url, headers={**HEADERS, "Referer": "https://music.bugs.co.kr/"}, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        text = await resp.text(errors="replace")

    items = []
    table_m = re.search(r'<table[^>]*class="[^"]*byChart[^"]*"[^>]*>(.*?)</table>', text, re.S)
    body = table_m.group(1) if table_m else text
    rows = re.findall(r"<tr[^>]*rowtype=\"track\"[^>]*>.*?</tr>", body, re.S)
    if not rows:
        tbody_m = re.search(r"<tbody>(.*?)</tbody>", body, re.S)
        if tbody_m:
            rows = re.findall(r"<tr[^>]*>.*?</tr>", tbody_m.group(1), re.S)

    for row in rows:
        rank_m = re.search(r'<div class="ranking">\s*<strong>(\d+)</strong>', row, re.S)
        if not rank_m:
            continue
        rank = int(rank_m.group(1))

        change_type = "same"
        change_val = 0
        ch_m = re.search(r'<p class="change">(.*?)</p>', row, re.S)
        if ch_m:
            ch = ch_m.group(1)
            em_m = re.search(r"<em>(\d+)</em>", ch)
            if "up" in ch:
                change_type = "up"
                change_val = int(em_m.group(1)) if em_m else 1
            elif "down" in ch:
                change_type = "down"
                change_val = -int(em_m.group(1)) if em_m else -1
            elif "new" in ch or "신규" in ch:
                change_type = "new"

        title_m = re.search(r'<p class="title"[^>]*>.*?<a[^>]*>(.*?)</a>', row, re.S)
        if not title_m:
            title_m = re.search(r'<p class="title"[^>]*>(.*?)</p>', row, re.S)
        title = clean_text(title_m.group(1)) if title_m else ""

        artist_m = re.search(r'<p class="artist"[^>]*>.*?<a[^>]*>(.*?)</a>', row, re.S)
        artist = clean_text(artist_m.group(1)) if artist_m else ""

        album_m = re.search(r'<a[^>]*class="album"[^>]*>(.*?)</a>', row, re.S)
        album = clean_text(album_m.group(1)) if album_m else ""

        img_m = re.search(r'<img[^>]+src="([^"]+)"', row)
        image = img_m.group(1) if img_m else ""
        if image:
            image = re.sub(r"/images/50/", "/images/200/", image)

        track_id_m = re.search(r'trackId="(\d+)"', row)
        link = f"https://music.bugs.co.kr/track/{track_id_m.group(1)}" if track_id_m else yt_search_url(artist, title)

        if title:
            items.append({
                "rank": rank,
                "title": title,
                "artist": artist,
                "album": album,
                "image": image,
                "changeType": change_type,
                "changeVal": change_val,
                "extra": "",
                "url": link,
                "ytUrl": yt_search_url(artist, title),
            })
    return items[:100]


async def fetch_flo(session: aiohttp.ClientSession) -> list:
    url = "https://www.music-flo.com/api/display/v1/browser/chart/1"
    async with session.get(url, headers={**HEADERS, "Accept": "application/json"}, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        data = await resp.json(content_type=None)

    tracks = data.get("data", {}).get("chart", {}).get("trackList", [])
    items = []
    for idx, t in enumerate(tracks[:100], start=1):
        title = t.get("name", "")
        artists = [a.get("name", "") for a in t.get("artistList", []) if a.get("name")]
        artist = ", ".join(artists) or t.get("representationArtist", {}).get("name", "")
        album_obj = t.get("album", {})
        album = album_obj.get("title", "")
        imgs = album_obj.get("imgList", [])
        image = ""
        for im in imgs:
            if im.get("size", 0) >= 200:
                image = im.get("url", "")
                break
        if not image and imgs:
            image = imgs[-1].get("url", "")

        rk = t.get("rank", {})
        badge = int(rk.get("rankBadge", 0) or 0)
        is_new = rk.get("newYn") == "Y"
        if is_new:
            change_type, change_val = "new", 0
        elif badge > 0:
            change_type, change_val = "up", badge
        elif badge < 0:
            change_type, change_val = "down", badge
        else:
            change_type, change_val = "same", 0

        track_id = t.get("id", "")
        link = f"https://www.music-flo.com/detail/track/{track_id}/details" if track_id else yt_search_url(artist, title)
        items.append({
            "rank": idx,
            "title": title,
            "artist": artist,
            "album": album,
            "image": image,
            "changeType": change_type,
            "changeVal": change_val,
            "extra": "",
            "url": link,
            "ytUrl": yt_search_url(artist, title),
        })
    return items


async def fetch_vibe(session: aiohttp.ClientSession) -> list:
    url = "https://apis.naver.com/vibeWeb/musicapiweb/vibe/v1/chart/track/total"
    async with session.get(url, headers={**HEADERS, "Accept": "application/json", "Referer": "https://vibe.naver.com/"}, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        data = await resp.json(content_type=None)

    tracks = data.get("response", {}).get("result", {}).get("chart", {}).get("items", {}).get("tracks", [])
    items = []
    for t in tracks[:100]:
        rk = t.get("rank", {})
        rank = int(rk.get("currentRank", len(items) + 1))
        var = int(rk.get("rankVariation", 0) or 0)
        is_new = bool(rk.get("isNew"))
        if is_new:
            change_type, change_val = "new", 0
        elif var > 0:
            change_type, change_val = "up", var
        elif var < 0:
            change_type, change_val = "down", var
        else:
            change_type, change_val = "same", 0

        title = t.get("trackTitle", "")
        artists = [a.get("artistName", "") for a in t.get("artists", []) if a.get("artistName")]
        artist = ", ".join(artists)
        album_obj = t.get("album", {})
        album = album_obj.get("albumTitle", "")
        image = album_obj.get("imageUrl", "")
        track_id = t.get("trackId", "")
        link = f"https://vibe.naver.com/track/{track_id}" if track_id else yt_search_url(artist, title)
        items.append({
            "rank": rank,
            "title": title,
            "artist": artist,
            "album": album,
            "image": image,
            "changeType": change_type,
            "changeVal": change_val,
            "extra": "",
            "url": link,
            "ytUrl": yt_search_url(artist, title),
        })
    return items


async def fetch_circle(session: aiohttp.ClientSession) -> list:
    h = {
        **HEADERS,
        "Referer": "https://circlechart.kr/page_chart/onoff.circle?serviceGbn=ALL",
        "Origin": "https://circlechart.kr",
        "X-Requested-With": "XMLHttpRequest",
    }
    dl_url = "https://circlechart.kr/data/api/chart_func/onoff/datelist"
    async with session.post(dl_url, data={"termGbn": "week", "yearTime": "3"}, headers=h, timeout=aiohttp.ClientTimeout(total=15)) as r1:
        d1 = await r1.json(content_type=None)
    lst = d1.get("List", {})
    if isinstance(lst, dict):
        first_obj = lst.get("0") or next(iter(lst.values()), None)
    elif isinstance(lst, list) and lst:
        first_obj = lst[0]
    else:
        first_obj = None
    if not first_obj:
        return []
    first_key = str(first_obj.get("TimeKey", ""))
    hit_year = first_key[:4]
    target_time = first_key[-2:]

    ch_url = "https://circlechart.kr/data/api/chart/onoff"
    payload = {
        "nationGbn": "T",
        "serviceGbn": "ALL",
        "termGbn": "week",
        "hitYear": hit_year,
        "targetTime": target_time,
        "yearTime": "3",
        "curUrl": "circlechart.kr/page_chart/onoff.circle?serviceGbn=ALL",
    }
    async with session.post(ch_url, data=payload, headers=h, timeout=aiohttp.ClientTimeout(total=15)) as r2:
        d2 = await r2.json(content_type=None)

    raw_list = d2.get("List", [])
    if isinstance(raw_list, dict):
        raw_rows = [raw_list[k] for k in sorted(raw_list.keys(), key=lambda x: int(x) if str(x).isdigit() else 9999)]
    else:
        raw_rows = list(raw_list)

    items = []
    for row in raw_rows[:100]:
        rank = int(row.get("SERVICE_RANKING") or (len(items) + 1))
        title = str(row.get("SONG_NAME", "")).strip()
        artist = str(row.get("ARTIST_NAME", "")).strip()
        album = str(row.get("ALBUM_NAME", "")).strip()
        img = str(row.get("ALBUMIMG", "")).strip()
        if img and img.startswith("/"):
            img = "https://circlechart.kr" + img

        status = str(row.get("RankStatus", "same")).lower()
        ch_raw = row.get("RankChange", 0)
        try:
            ch_num = int(ch_raw or 0)
        except ValueError:
            ch_num = 0

        if status in ("new", "hot"):
            change_type, change_val = "new", 0
        elif status == "up":
            change_type, change_val = "up", abs(ch_num)
        elif status == "down":
            change_type, change_val = "down", -abs(ch_num)
        else:
            change_type, change_val = "same", 0

        score = row.get("ROW_CNT")
        extra = ""
        if score:
            try:
                extra = f"{int(score):,} pts".replace(",", ".")
            except ValueError:
                extra = f"{score} pts"

        items.append({
            "rank": rank,
            "title": title,
            "artist": artist,
            "album": album,
            "image": img,
            "changeType": change_type,
            "changeVal": change_val,
            "extra": extra,
            "url": "https://circlechart.kr/page_chart/onoff.circle?serviceGbn=ALL",
            "ytUrl": yt_search_url(artist, title),
        })
    return items


def parse_kworb_change(raw: str):
    s = clean_text(raw)
    if s in ("NEW", "RE"):
        return "new", 0
    if s.startswith("+") and s[1:].isdigit():
        return "up", int(s[1:])
    if s.startswith("-") and s[1:].isdigit():
        return "down", -int(s[1:])
    return "same", 0


async def fetch_youtube_kr(session: aiohttp.ClientSession) -> list:
    url = "https://kworb.net/youtube/insights/kr.html"
    async with session.get(url, headers=HEADERS, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        raw_bytes = await resp.read()
        text = raw_bytes.decode("utf-8", errors="replace")

    tbody_m = re.search(r"<tbody>(.*?)</tbody>", text, re.S)
    if not tbody_m:
        return []
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", tbody_m.group(1), re.S)
    items = []
    for row in rows[:100]:
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        if len(tds) < 7:
            continue
        rk_str = clean_text(tds[0])
        if not rk_str.isdigit():
            continue
        rank = int(rk_str)
        change_type, change_val = parse_kworb_change(tds[1])
        full_name = clean_text(tds[2])
        if " - " in full_name:
            artist, title = full_name.split(" - ", 1)
        else:
            artist, title = "", full_name
        views = clean_text(tds[6])
        extra = f"{views.replace(',', '.')} views" if views else ""
        items.append({
            "rank": rank,
            "title": title.strip(),
            "artist": artist.strip(),
            "album": "YouTube Music KR",
            "image": "",
            "changeType": change_type,
            "changeVal": change_val,
            "extra": extra,
            "url": yt_search_url(artist, title),
            "ytUrl": yt_search_url(artist, title),
        })
    return items


async def fetch_spotify_kr(session: aiohttp.ClientSession) -> list:
    url = "https://kworb.net/spotify/country/kr_daily.html"
    async with session.get(url, headers=HEADERS, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        raw_bytes = await resp.read()
        text = raw_bytes.decode("utf-8", errors="replace")

    tbody_m = re.search(r"<tbody>(.*?)</tbody>", text, re.S)
    if not tbody_m:
        return []
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", tbody_m.group(1), re.S)
    items = []
    for row in rows[:100]:
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        if len(tds) < 7:
            continue
        rk_str = clean_text(tds[0])
        if not rk_str.isdigit():
            continue
        rank = int(rk_str)
        change_type, change_val = parse_kworb_change(tds[1])

        track_id_m = re.search(r'track/([A-Za-z0-9]+)\.html', tds[2])
        sp_id = track_id_m.group(1) if track_id_m else ""
        links = [clean_text(a) for a in re.findall(r"<a[^>]*>(.*?)</a>", tds[2], re.S)]
        if len(links) >= 2:
            artist = links[0]
            title = links[1]
            if len(links) > 2:
                artist = f"{artist}, {', '.join(links[2:])}"
        else:
            full = clean_text(tds[2])
            artist, title = full.split(" - ", 1) if " - " in full else ("", full)

        streams = clean_text(tds[6])
        extra = f"{streams.replace(',', '.')} streams/dia" if streams else ""
        sp_url = f"https://open.spotify.com/track/{sp_id}" if sp_id else yt_search_url(artist, title)
        items.append({
            "rank": rank,
            "title": title.strip(),
            "artist": artist.strip(),
            "album": "Spotify South Korea",
            "image": "",
            "changeType": change_type,
            "changeVal": change_val,
            "extra": extra,
            "url": sp_url,
            "ytUrl": yt_search_url(artist, title),
        })
    return items


async def fetch_apple_kr(session: aiohttp.ClientSession) -> list:
    url = "https://rss.marketingtools.apple.com/api/v2/kr/music/most-played/50/songs.json"
    async with session.get(url, headers={**HEADERS, "Accept": "application/json"}, timeout=aiohttp.ClientTimeout(total=15)) as resp:
        data = await resp.json(content_type=None)

    results = data.get("feed", {}).get("results", [])
    items = []
    for idx, r in enumerate(results[:50], start=1):
        title = r.get("name", "")
        artist = r.get("artistName", "")
        img = r.get("artworkUrl100", "").replace("100x100bb", "300x300bb")
        genres = [g.get("name", "") for g in r.get("genres", []) if g.get("name") and g.get("name") != "음악"]
        items.append({
            "rank": idx,
            "title": title,
            "artist": artist,
            "album": genres[0] if genres else "Apple Music KR",
            "image": img,
            "changeType": "same",
            "changeVal": 0,
            "extra": "",
            "url": r.get("url", yt_search_url(artist, title)),
            "ytUrl": yt_search_url(artist, title),
        })
    return items


def normalize_key(text: str) -> str:
    if not text:
        return ""
    s = text.lower()
    # Remove parentheticals like (feat. ...), (prod. ...), [ost ...]
    s = re.sub(r"\((?:feat|prod|with|from|ost|inst|ver|korean|english)[^)]*\)", "", s)
    s = re.sub(r"\[[^\]]*\]", "", s)
    s = re.sub(r"[^\w가-힣]+", "", s)
    return s.strip()


def build_unified_ranking(charts_data: dict) -> dict:
    """
    Aggregates tracks across all 10 charts, enriches missing artwork on Kworb charts,
    detects All-Kill / RAK status across the 5 iChart platforms (Melon, Genie, FLO, Bugs, VIBE),
    and produces a sorted unified Top 100 list.
    """
    ichart_ids = ["melon_top100", "genie", "flo", "bugs", "vibe"]
    all_chart_ids = list(CHART_META.keys())

    # Map normalized (title_key, primary_artist_key) and fallback title_key
    songs_by_key = {}
    title_only_index = {}

    # Known artist aliases KR <-> EN dynamically learned or common
    artist_aliases = {
        "아일릿": "illit",
        "에스파": "aespa",
        "뉴진스": "newjeans",
        "아이브": "ive",
        "아이유": "iu",
        "데이식스": "day6",
        "르세라핌": "lesserafim",
        "방탄소년단": "bts",
        "세븐틴": "seventeen",
        "블랙핑크": "blackpink",
        "트와이스": "twice",
        "플레이브": "plave",
        "리센느": "rescene",
        "머무르": "meomuru",
        "베스티": "bestie",
        "크러쉬": "crush",
        "지드래곤": "gdragon",
        "태연": "taeyeon",
        "빅뱅": "bigbang",
        "투어스": "tws",
        "보이넥스트도어": "boynextdoor",
        "라이즈": "riize",
        "엔믹스": "nmixx",
        "있지": "itzy",
        "스트레이키즈": "straykids",
        "엔하이픈": "enhypen",
        "투모로우바이투게더": "txt",
        "제로베이스원": "zerobaseone",
        "키스오브라이프": "kissoflife",
        "베이비몬스터": "babymonster",
        "프로미스나인": "fromis9",
        "큐더블유이알": "qwer",
    }

    def canonical_artist(artist_str: str) -> str:
        if not artist_str:
            return ""
        # Check parentheses like "아이유 (IU)" or "ILLIT (아일릿)"
        paren_m = re.search(r"\(([A-Za-z0-9\s\-&]+)\)", artist_str)
        base = re.split(r"[,&/]|(?:\s+w/\s+)", artist_str)[0].strip()
        base_clean = re.sub(r"\([^)]*\)", "", base).strip()
        k = normalize_key(base_clean)
        if k in artist_aliases:
            return artist_aliases[k]
        if paren_m:
            pk = normalize_key(paren_m.group(1))
            if pk:
                return pk
        return k

    # Process domestic charts first so Korean canonical metadata + HQ album covers are primary
    ordered_charts = [
        "melon_top100", "genie", "flo", "bugs", "vibe",
        "melon_hot100", "circle", "apple_kr", "youtube_kr", "spotify_kr"
    ]

    for cid in ordered_charts:
        c_items = charts_data.get(cid, {}).get("items", [])
        weight = CHART_META[cid]["weight"]
        for item in c_items:
            t_key = normalize_key(item["title"])
            a_key = canonical_artist(item["artist"])
            if not t_key:
                continue

            full_key = f"{t_key}::{a_key}"
            entry = songs_by_key.get(full_key)

            # Fallback match if same exact title & artist alias differs (only if not colliding on same chart)
            if not entry and t_key in title_only_index:
                candidate = title_only_index[t_key]
                cand_a = candidate["artistKey"]
                if (cand_a and a_key and (cand_a in a_key or a_key in cand_a)) or cid in ("youtube_kr", "spotify_kr", "apple_kr"):
                    if cid not in candidate["ranks"]:
                        entry = candidate

            if not entry:
                entry = {
                    "key": full_key,
                    "titleKey": t_key,
                    "artistKey": a_key,
                    "title": item["title"],
                    "artist": item["artist"],
                    "album": item["album"],
                    "image": item["image"],
                    "ytUrl": item["ytUrl"],
                    "ranks": {},
                    "changes": {},
                    "score": 0.0,
                }
                songs_by_key[full_key] = entry
                if t_key not in title_only_index:
                    title_only_index[t_key] = entry

            # Backfill image on entry or on Kworb item!
            if not entry["image"] and item["image"]:
                entry["image"] = item["image"]
            elif entry["image"] and not item["image"]:
                item["image"] = entry["image"]

            if cid not in entry["ranks"]:
                rk = item["rank"]
                entry["ranks"][cid] = rk
                entry["changes"][cid] = {
                    "type": item["changeType"],
                    "val": item["changeVal"],
                }
                # Score out of 1000: rank 1 -> 1000 * weight, rank 100 -> 10 * weight
                pts = max(1, 101 - min(rk, 100)) * 10.0 * weight
                entry["score"] += pts

    # Second pass: backfill any remaining empty images on youtube_kr / spotify_kr
    for cid in ("youtube_kr", "spotify_kr"):
        for item in charts_data.get(cid, {}).get("items", []):
            if not item["image"]:
                tk = normalize_key(item["title"])
                if tk in title_only_index and title_only_index[tk]["image"]:
                    item["image"] = title_only_index[tk]["image"]

    unified_list = list(songs_by_key.values())
    for u in unified_list:
        ichart_rks = [u["ranks"][c] for c in ichart_ids if c in u["ranks"]]
        num_ones_ichart = sum(1 for c in ichart_ids if u["ranks"].get(c) == 1)
        total_ones = sum(1 for c in all_chart_ids if u["ranks"].get(c) == 1)
        u["chartsCount"] = len(u["ranks"])
        u["ichartCount"] = len(ichart_rks)
        u["ichartOnes"] = num_ones_ichart
        u["totalOnes"] = total_ones
        u["avgRank"] = round(sum(u["ranks"].values()) / len(u["ranks"]), 1) if u["ranks"] else 999
        u["score"] = round(u["score"], 1)

        if num_ones_ichart == 5:
            u["akStatus"] = "ALL-KILL"
        elif num_ones_ichart >= 3:
            u["akStatus"] = "NEAR-AK"
        elif total_ones >= 1:
            u["akStatus"] = "NO1"
        else:
            u["akStatus"] = ""

    unified_list.sort(key=lambda x: (-x["score"], x["avgRank"]))
    for idx, u in enumerate(unified_list, start=1):
        u["unifiedRank"] = idx

    # Summary of #1 songs per chart
    leaders = []
    for cid in all_chart_ids:
        c_items = charts_data.get(cid, {}).get("items", [])
        top1 = c_items[0] if c_items else None
        leaders.append({
            "chartId": cid,
            "chartName": CHART_META[cid]["name"],
            "badge": CHART_META[cid]["badge"],
            "color": CHART_META[cid]["color"],
            "ichart": CHART_META[cid]["ichart"],
            "song": top1,
        })

    all_kill_song = next((u for u in unified_list if u["akStatus"] == "ALL-KILL"), None)
    near_ak_song = next((u for u in unified_list if u["akStatus"] == "NEAR-AK"), None)

    return {
        "items": unified_list[:120],
        "leaders": leaders,
        "allKillSong": all_kill_song,
        "nearAkSong": near_ak_song,
    }


async def fetch_all_charts() -> dict:
    connector = aiohttp.TCPConnector(ssl=False, limit=15)
    tasks_spec = {
        "melon_top100": lambda s: fetch_melon(s, "https://www.melon.com/chart/index.htm", "melon_top100"),
        "melon_hot100": lambda s: fetch_melon(s, "https://www.melon.com/chart/hot100/index.htm", "melon_hot100"),
        "genie": fetch_genie,
        "flo": fetch_flo,
        "bugs": fetch_bugs,
        "vibe": fetch_vibe,
        "circle": fetch_circle,
        "youtube_kr": fetch_youtube_kr,
        "spotify_kr": fetch_spotify_kr,
        "apple_kr": fetch_apple_kr,
    }

    charts_out = {}
    now_kst = datetime.now(KST).strftime("%Y-%m-%d %H:%M:%S KST")
    now_local = datetime.now().strftime("%d/%m/%Y %H:%M:%S")

    async with aiohttp.ClientSession(connector=connector) as session:
        async def run_safe(cid, fn):
            t0 = time.perf_counter()
            try:
                items = await fn(session)
                ms = int((time.perf_counter() - t0) * 1000)
                return cid, {
                    "meta": CHART_META[cid],
                    "status": "ok" if items else "empty",
                    "count": len(items),
                    "latencyMs": ms,
                    "items": items,
                    "error": None,
                }
            except Exception as e:
                ms = int((time.perf_counter() - t0) * 1000)
                return cid, {
                    "meta": CHART_META[cid],
                    "status": "error",
                    "count": 0,
                    "latencyMs": ms,
                    "items": [],
                    "error": str(e),
                }

        results = await asyncio.gather(*(run_safe(cid, fn) for cid, fn in tasks_spec.items()))
        for cid, payload in results:
            charts_out[cid] = payload

    unified = build_unified_ranking(charts_out)
    return {
        "updatedAtLocal": now_local,
        "updatedAtKst": now_kst,
        "timestamp": int(time.time()),
        "charts": charts_out,
        "unified": unified,
    }
