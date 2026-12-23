# -*- coding: utf-8 -*-
"""LaaExport.mq5-ийн гаргасан CSV-ээс программын data/mt5/*.js файлыг бэлдэнэ.
Ажиллуулах: python tools/pack_mt5.py <CSV хавтас> <гаралтын data/mt5 хавтас>
Нэг хэрэгсэл = нэг файл: 15 минутын лаа + түүнээс өмнөх үеийн 1 цагийн лаа. Бусад хугацааг программ өөрөө нэгтгэнэ."""
import calendar
import csv
import json
import sys
import time
from pathlib import Path

# Хэрэгслийн нэр ба бүлэг. Энд байхгүй зүйлийг валют гэж үзнэ
NAMES = {
    "XAUUSD": ("Алт / доллар", "metal"), "XAGUSD": ("Мөнгө / доллар", "metal"), "XPTUSD": ("Цагаан алт / доллар", "metal"), "XPDUSD": ("Палладий / доллар", "metal"),
    "SpotCrude": ("WTI нефть", "oil"), "SpotBrent": ("Brent нефть", "oil"), "SpotGas": ("Байгалийн хий", "oil"),
    "US30": ("Dow Jones 30", "index"), "NAS100": ("Nasdaq 100", "index"), "SP500": ("S&P 500", "index"), "JPN225": ("Nikkei 225", "index"),
    "MSFT": ("Microsoft", "stock"), "INTC": ("Intel", "stock"), "NVDA": ("NVIDIA", "stock"),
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


def main(src, dst):
    src, dst = Path(src), Path(dst)
    dst.mkdir(parents=True, exist_ok=True)
    items = []
    for f in sorted(src.glob("*_M15.csv")):
        s = f.name[:-8]
        if s in SKIP:
            continue
        m, dg = read(f)
        h, dh = read(src / f"{s}_H1.csv")
        dg = max(dg, dh)
        first = -(-m[0][0] // 60) * 60                       # 15 минутын дата бүтэн цагаас эхлэх цэг
        m = [b for b in m if b[0] >= first]
        h = [b for b in h if b[0] < first]                   # түүнээс өмнөхийг 1 цагийн лаагаар нөхнө
        day = {}
        for b in h + m:
            day[b[0] // 1440] = b[4]                         # өдөр бүрийн сүүлийн ханш
        c = list(day.values())
        n, k = NAMES.get(s) or (f"{CUR.get(s[:3], s[:3])} / {CUR.get(s[3:], s[3:]).lower()}", "fx")
        ymd = lambda t: int(time.strftime("%Y%m%d", time.gmtime(t * 60)))
        items.append({"s": s, "n": n, "k": k, "full": 1, "first": ymd((h or m)[0][0]), "m15": ymd(m[0][0]), "last": ymd(m[-1][0]), "c": c[-1], "d": dg, "chg": round((c[-1] / c[-2] - 1) * 100, 2), "days": len(c)})
        body = json.dumps({"k": 10 ** dg, "h": pack(h, dg), "m": pack(m, dg)}, separators=(",", ":"))
        (dst / f"{s}.js").write_text(f'(window.MT5_DATA||={{}})["{s}"]={body};', encoding="utf-8")
    items.sort(key=lambda x: (ORDER.index(x["k"]), 0 if x["k"] != "fx" or "USD" in x["s"] else 1, x["s"]))
    idx = {"updated": max(x["last"] for x in items), "list": items}
    (dst / "index.js").write_text("window.MT5_INDEX=" + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";", encoding="utf-8")
    print(len(items), "хэрэгсэл бэлэн")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
