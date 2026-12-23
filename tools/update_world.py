# -*- coding: utf-8 -*-
"""
Гадаад зах зээлийн өдрийн ханшийг GitHub дээрх нээлттэй сангуудаас татаж data/world/ хавтаст хадгална.
Ажиллуулах:
    python tools/update_world.py --public   # валют, нефть (чөлөөт лицензтэй, нээлттэй репод тохирно). Зөвхөн git хэрэгтэй
    python tools/update_world.py            # дээр нь АНУ-ын хувьцаа, крипто (хувийн хэрэглээнд). pip install pandas pyarrow
"""
import csv
import glob
import json
import subprocess
import sys
import tempfile
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "world"
# Нээлттэй сангууд: (хаяг, салбар)
REPOS = {
    "us": ("https://github.com/sungholee0221-ops/us-market-data", "data"),
    "fx": ("https://github.com/datasets/exchange-rates", None),
    "gas": ("https://github.com/datasets/natural-gas", None),
    "oil": ("https://github.com/datasets/oil-prices", None),
    "coin": ("https://github.com/finom/static-klines", None),
}
COINS = {"BTC": "Bitcoin", "ETH": "Ethereum", "BNB": "BNB", "SOL": "Solana", "XRP": "XRP", "ADA": "Cardano", "DOGE": "Dogecoin", "AVAX": "Avalanche", "LINK": "Chainlink", "DOT": "Polkadot"}
# Валют: сангийн нэр -> (код, монгол нэр). Сан бүгдийг "1 доллар = хэд" гэж өгдөг, ...USD хосолд урвууг авна
FX = {"Euro": ("EURUSD", "Евро / доллар"), "United Kingdom": ("GBPUSD", "Фунт / доллар"), "Australia": ("AUDUSD", "Австрали доллар / доллар"), "New Zealand": ("NZDUSD", "Шинэ Зеланд доллар / доллар"),
      "Japan": ("USDJPY", "Доллар / иен"), "China": ("USDCNY", "Доллар / юань"), "South Korea": ("USDKRW", "Доллар / вон"), "Switzerland": ("USDCHF", "Доллар / франк"), "Canada": ("USDCAD", "Доллар / канад доллар"),
      "Hong Kong": ("USDHKD", "Доллар / Хонконг доллар"), "Singapore": ("USDSGD", "Доллар / Сингапур доллар"), "Taiwan": ("USDTWD", "Доллар / Тайвань доллар"), "Thailand": ("USDTHB", "Доллар / бат"), "Malaysia": ("USDMYR", "Доллар / ринггит"), "India": ("USDINR", "Доллар / рупи"),
      "Mexico": ("USDMXN", "Доллар / мексик песо"), "Brazil": ("USDBRL", "Доллар / реал"), "South Africa": ("USDZAR", "Доллар / ранд"), "Sweden": ("USDSEK", "Доллар / швед крон"), "Norway": ("USDNOK", "Доллар / норвег крон"), "Denmark": ("USDDKK", "Доллар / дани крон")}


def clone(key, base):
    """Сангийн зөвхөн сүүлийн хувилбарыг татна."""
    url, branch = REPOS[key]
    cmd = ["git", "clone", "-q", "--depth", "1"] + (["-b", branch] if branch else [])
    subprocess.run(cmd + [url, str(base / key)], check=True)
    return base / key


def day(s):
    """2026-12-21 -> 20261221"""
    return int(str(s)[:10].replace("-", ""))


def short(v):
    """Тоог 6 утгат оронтой болгож файлыг жижигрүүлнэ."""
    return float(f"{float(v):.6g}")


def add_private(base, src, add):
    """Хувийн хэрэглээний дата: АНУ-ын хувьцаа (Yahoo) ба крипто. Нээлттэй репод бүү байршуул."""
    import pandas as pd  # зөвхөн энэ хэсэгт хэрэгтэй сан

    # 1. АНУ-ын хувьцаа, ETF, индекс (хуваалт, ногдол ашгаар тохируулсан)
    p = base / "us" if src else clone("us", base)
    df, uni = pd.read_parquet(p / "prices.parquet"), pd.read_csv(p / "universe.csv")
    cap = pd.read_csv(p / "marketcap.csv")
    col = [c for c in cap.columns if c != "ticker" and pd.api.types.is_numeric_dtype(cap[c])][0]
    top = [t for t in cap.sort_values(col, ascending=False)["ticker"]]
    extra = uni[uni.source == "extra"].ticker.tolist()
    names = dict(zip(uni.ticker, uni.name))
    want = list(dict.fromkeys(extra + top + uni.ticker.tolist()))
    for t, g in df[df.ticker.isin(want)].dropna(subset=["close"]).groupby("ticker"):
        kind = "index" if t.startswith("^") else "etf" if "ETF" in names[t] or "SPDR" in names[t] or "Trust" in names[t] and t in extra else "stock"
        # Индекс арилжигддаггүй тул ширхэггүй гэж тэмдэглэнэ
        rows = [[day(r.date), short(r.open), short(r.high), short(r.low), short(r.close), int(r.volume) or None] for r in g.itertuples()]
        add(t, names[t], kind, rows, 1)

    # 2. Крипто: Binance-ийн өдрийн лаа. Хаагдаагүй сүүлийн лааг сан өөрөө хасдаг
    p = base / "coin" if src else clone("coin", base)
    for c, name in COINS.items():
        rows = {}
        for f in glob.glob(str(p / ".klines-cache" / f"{c}USDT" / "1d" / "*.json")):
            for k in json.load(open(f, encoding="utf-8")):
                d = pd.Timestamp(k[0], unit="ms")
                rows[d] = [day(d.date()), *map(short, k[1:5]), short(k[5])]
        add(c + "USDT", name, "crypto", list(rows.values()), 1)
    return want


def main(src=None, public=False):
    base = Path(src) if src else Path(tempfile.mkdtemp())
    data, items = {}, []

    def add(sym, name, kind, rows, full):
        """Нэг хэрэгслийг жагсаалтад нэмнэ. rows: [огноо, o, h, l, c, v]"""
        if len(rows) < 60:
            return
        rows.sort()
        data[sym] = rows
        items.append({"s": sym, "n": name, "k": kind, "full": full, "last": rows[-1][0], "c": rows[-1][4],
                      "chg": round((rows[-1][4] / rows[-2][4] - 1) * 100, 2), "days": len(rows)})

    want = []
    if not public:
        want = add_private(base, src, add)

    # 3. Валют: өдөрт нэг ханш (нээлт, дээд, доод байхгүй)
    p = base / "fx" if src else clone("fx", base)
    fx = {}
    for r in csv.DictReader(open(p / "data" / "daily.csv", encoding="utf-8")):
        col = "Country" if "Country" in r else "Country/Currency"
        rate = r.get("Exchange rate") or r.get("Value")
        if r[col] in FX and rate and r["Date"] >= "2005":
            fx.setdefault(r[col], []).append((r["Date"], float(rate)))
    for c, v in fx.items():
        code, name = FX[c]
        # Сан бүх ханшийг "1 доллар = хэд" гэж өгдөг тул ...USD хосолд урвуу утгыг авна
        flip = code.endswith("USD")
        add(code, name, "fx", [[day(d), *[short(1 / x if flip else x)] * 4, None] for d, x in v if x > 0], 0)

    # 4. Нефть: өдөрт нэг ханш
    p = base / "oil" if src else clone("oil", base)
    for f, code, name in (("brent-daily.csv", "BRENT", "Brent нефть"), ("wti-daily.csv", "WTI", "WTI нефть")):
        rows = [[day(r["Date"]), *[short(r["Price"])] * 4, None] for r in csv.DictReader(open(p / "data" / f, encoding="utf-8")) if r["Price"] and float(r["Price"]) > 0 and r["Date"] >= "2005"]
        add(code, name, "oil", rows, 0)

    # 5. Байгалийн хий: өдөрт нэг ханш
    p = base / "gas" if src else clone("gas", base)
    rows = [[day(r["Date"]), *[short(r["Price"])] * 4, None] for r in csv.DictReader(open(p / "data" / "daily.csv", encoding="utf-8")) if r["Price"] and float(r["Price"]) > 0 and r["Date"] >= "2005"]
    add("NATGAS", "Байгалийн хий (Henry Hub)", "oil", rows, 0)

    # Жагсаалтыг төрлөөр нь, хувьцааг зах зээлийн үнэлгээгээр нь эрэмбэлнэ
    order = {"index": 0, "etf": 1, "stock": 2, "crypto": 3, "fx": 4, "oil": 5}
    rank = {t: n for n, t in enumerate(want)}
    items.sort(key=lambda e: (order[e["k"]], rank.get(e["s"], 0)))
    OUT.mkdir(parents=True, exist_ok=True)
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    # Зөвхөн хаалттай мөрийг [огноо, хаалт] болгож богиносгоно
    lite = {e["s"] for e in items if not e["full"]}
    data = {s: [[r[0], r[4]] for r in v] if s in lite else v for s, v in data.items()}
    # АНУ-ын олон хувьцааг эхний үсгээр нь файлд хуваана: зөвхөн хэрэгтэй хэсэг нь ачаална
    files = {}
    for e in items:
        e["f"] = "us-" + e["s"][0] if e["k"] == "stock" else "all"
        files.setdefault(e["f"], {})[e["s"]] = data[e["s"]]
    for old in OUT.glob("*.js"):
        old.unlink()
    for name, part in files.items():
        (OUT / f"{name}.js").write_text("Object.assign(window.WORLD_DATA=window.WORLD_DATA||{}," + dump(part) + ");\n", encoding="utf-8")
    (OUT / "index.js").write_text("window.WORLD_INDEX=" + dump({"updated": max(e["last"] for e in items), "list": items}) + ";\n", encoding="utf-8")
    print(f"Дууслаа: {len(items)} хэрэгсэл")


if __name__ == "__main__":
    main(public="--public" in sys.argv)
