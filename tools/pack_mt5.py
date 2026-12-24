# -*- coding: utf-8 -*-
"""LaaExport.mq5-ийн гаргасан CSV-ээс программын data/mt5/*.js файлыг бэлдэнэ.
Ажиллуулах: python tools/pack_mt5.py <data/mt5 хавтас> "<CSV хавтас>:<цагийн дүрэм>:<татсан огноо YYYYMMDD>" ...
Цагийн дүрэм: 1 = MetaQuotes (АНУ-ын зуны цагт UTC+3, өвөл +2), 0 = MOT Capital (2026-11-ээс өвөл ч +3).
Нэг хэрэгсэл = нэг файл: сүүлийн жилүүд 15 минутаар, өмнөх нь 1 цаг, 4 цаг, өдрөөр. Бусад хугацааг программ өөрөө нэгтгэнэ."""
import calendar
import csv
import gzip
import json
import sys
import time
from pathlib import Path

# Хэрэгслийн нэр ба бүлэг. Энд байхгүй зүйлийг валют гэж үзнэ
NAMES = {
    "XAUUSD": ("Алт / доллар", "metal"), "XAGUSD": ("Мөнгө / доллар", "metal"), "XPTUSD": ("Цагаан алт / доллар", "metal"), "XPDUSD": ("Палладий / доллар", "metal"),
    "SpotCrude": ("WTI нефть", "oil"), "SpotBrent": ("Brent нефть", "oil"), "SpotGas": ("Байгалийн хий", "oil"),
    "US30": ("Dow Jones 30", "index"), "NAS100": ("Nasdaq 100", "index"), "SP500": ("S&P 500", "index"), "JPN225": ("Nikkei 225", "index"),
    "MSFT": ("Microsoft", "stock"), "INTC": ("Intel", "stock"), "NVDA": ("NVIDIA", "stock"), "AMD": ("AMD", "stock"),
}
CUR = {"USD": "Доллар", "EUR": "Евро", "GBP": "Фунт", "JPY": "Иен", "CHF": "Франк", "CAD": "Канад доллар", "AUD": "Австрали доллар", "NZD": "Шинэ Зеланд доллар", "CNH": "Юань", "SEK": "Швед крон"}
SKIP = {"CUCUSD"}                                            # зэс: брокер нэгжээ (тонн/фунт) дундаас нь сольсон, түүх нь эвдэрхий
ORDER = ["fx", "metal", "oil", "index", "stock"]


def read(path):
    """CSV -> [(минут, o, h, l, c, v)], мөн аравтын орны тоо. Цаг нь брокерын серверийнх."""
    out, dg = [], 0
    with open(path, encoding="ascii") as f:
        for r in csv.DictReader(f):
            dg = max(dg, len(r["close"].partition(".")[2]))
            t = calendar.timegm(time.strptime(r["date"] + r["time"], "%Y.%m.%d%H:%M")) // 60
            out.append((t, *(float(r[k]) for k in ("open", "high", "low", "close")), int(r["volume"])))
    return out, dg


def pack(bars, dg):
    """Файлыг багасгахын тулд зөвхөн өмнөх лаанаас зөрсөн зөрүүг бүхэл тоогоор бичнэ."""
    k, out, pt, pc = 10 ** dg, [], 0, 0
    for t, o, h, l, c, v in bars:
        o, h, l, c = (round(x * k) for x in (o, h, l, c))
        out += [(t - pt) // 15, o - pc, h - max(o, c), min(o, c) - l, c - o, v]
        pt, pc = t, c
    return out


def main(dst, *srcs):
    """srcs: "хавтас:цагийн_дүрэм:татсан_огноо". Эхэнд бичсэн эх сурвалж давуу эрхтэй."""
    dst = Path(dst)
    dst.mkdir(parents=True, exist_ok=True)
    for f in dst.glob("*.js"):
        f.unlink()                                           # өмнөх багцыг цэвэрлэнэ
    items = []
    ymd = lambda t: int(time.strftime("%Y%m%d", time.gmtime(t * 60)))
    laa = gzip.open(dst.parent / "mt5-tuuh.laa", "wt", encoding="utf-8", compresslevel=9)  # сайтад нэг удаа оруулах багц
    for spec in srcs:
        src, z, day_ = spec.rsplit(":", 2)
        src, z, upd = Path(src), int(z), int(day_)
        for f in sorted(src.glob("*_M15.csv")):
            s = f.name[:-8]
            if s in SKIP or any(x["s"] == s for x in items):
                continue
            m, dg = read(f)
            h, d1 = read(src / f"{s}_H1.csv")
            dg = max(dg, d1)
            up = lambda t, n: -(-t // n) * n                  # n минутын хуваарийн дараагийн бүтэн цэг
            a = up(m[0][0], 60)                               # эндээс хойш 15 минутын лаа
            m = [b for b in m if b[0] >= a]
            q = []
            if (src / f"{s}_H4.csv").exists() and (src / f"{s}_D1.csv").exists():
                q, _ = read(src / f"{s}_H4.csv")
                e, _ = read(src / f"{s}_D1.csv")
                b1 = up(h[0][0], 240)                         # эндээс хойш 1 цагийн лаа, өмнө нь 4 цагийнх
                c1 = up(q[0][0], 1440)                        # эндээс хойш 4 цагийн лаа, өмнө нь өдрийнх
                e = [b for b in e if b[0] < c1]
                q = [b for b in q if c1 <= b[0] < b1]
                h = [b for b in h if b[0] >= b1]
            else:
                e = []
            h1 = h[0][0]
            h = [b for b in h if b[0] < a]
            last = {}
            for b in e + q + h + m:
                last[b[0] // 1440] = b[4]                     # өдөр бүрийн сүүлийн ханш
            c = list(last.values())
            n, k = NAMES.get(s) or (f"{CUR.get(s[:3], s[:3])} / {CUR.get(s[3:], s[3:]).lower()}", "fx")
            it = {"s": s, "n": n, "k": k, "full": 1, "first": ymd((e or q or h or m)[0][0]), "h1": ymd(h1), "m15": ymd(m[0][0]), "last": ymd(m[-1][0]), "u": upd, "z": z,
                  "c": c[-1], "d": dg, "chg": round((c[-1] / c[-2] - 1) * 100, 2), "days": len(c)}
            items.append(it)
            data = {"k": 10 ** dg, "z": z, "u": upd, "d": pack(e, dg), "q": pack(q, dg), "h": pack(h, dg), "m": pack(m, dg)}
            (dst / f"{s}.js").write_text(f'(window.MT5_DATA||={{}})["{s}"]={json.dumps(data, separators=(",", ":"))};', encoding="utf-8")
            if k in ("fx", "metal") and (k == "fx" or s == "XAUUSD"):
                laa.write(json.dumps({"s": s, "x": it, "d": data}, ensure_ascii=False, separators=(",", ":")) + "\n")
    laa.close()
    items.sort(key=lambda x: (ORDER.index(x["k"]), 0 if x["k"] != "fx" or "USD" in x["s"] else 1, x["s"]))
    idx = {"updated": max(x["last"] for x in items), "list": items}
    (dst / "index.js").write_text("window.MT5_INDEX=" + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";", encoding="utf-8")
    print(len(items), "хэрэгсэл бэлэн")


if __name__ == "__main__":
    main(*sys.argv[1:])
