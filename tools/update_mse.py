# -*- coding: utf-8 -*-
"""
МХБ-ийн өдрийн ханшийг шинэчилнэ. Эх сурвалж: stock.bbe.mn (B.B-E, МХБ-ийн арилжааны түүх, хувь хүний нээлттэй сайт).
Биржийн open.mse.mn-д хандахгүй. Өдөрт нэг удаа, хувьцаа бүрд нэг хүсэлт, хооронд нь 1.5 секунд зайтай.

    python tools/update_mse.py              # идэвхтэй бүх хувьцаа
    python tools/update_mse.py KHAN TDB     # зөвхөн сонгосон
"""
import datetime as dt
import json
import math
import re
import sys
import time
import urllib.request
from pathlib import Path

URL = "https://stock.bbe.mn/Home/GetStock/"
OUT = Path(__file__).resolve().parent.parent / "data" / "mse"
# Хувьцаа хуваах үед түгээмэл хэрэглэдэг харьцаанууд
NICE = [2, 3, 4, 5, 10, 20, 25, 50, 100, 200, 500, 1000]


def get(sym):
    """Нэг хувьцааны CSV түүхийг татна. Сайт татгалзвал (403, 429) алдааг шууд дээш дамжуулна."""
    req = urllib.request.Request(URL + sym, headers={"User-Agent": "LaaChart/1.0 (+https://github.com/galaa3313/backtest-)"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8-sig")


def parse(text):
    """CSV -> [огноо, нээлт, дээд, доод, хаалт, ширхэг]. Эвдэрсэн мөрийг хасна."""
    lines = text.strip().splitlines()
    if not lines or not lines[0].startswith("Date,Open,High,Low,Close,Volume"):
        raise ValueError("CSV-ийн бүтэц өөрчлөгдсөн байна")
    days = {}
    for ln in lines[1:]:
        p = ln.split(",")
        try:
            d, (o, h, l, c, v) = int(p[0].replace("-", "")), map(float, p[1:6])
        except ValueError:
            continue
        if c <= 0 or not 19900101 < d < 21000101:
            continue
        o = o or c                                            # нээлт байхгүй бол хаалтаар орлуулна
        days[d] = [d, o, max(h, o, c), min(l or c, o, c), c, int(v)]
    return [days[d] for d in sorted(days)]


def adjust(rows, start):
    """start дугаараас хойшхи хуваалтыг илрүүлж, өмнөх бүх үнийг тохируулна. МХБ-д өдрийн хязгаар 15% тул
    2, 5, 10 ... дахин үсрэлт нь хуваалтаас өөр шалтгаангүй."""
    day, out = lambda x: dt.date(x // 10000, x // 100 % 100, x % 100), []
    for i in range(max(1, start), len(rows)):
        if (day(rows[i][0]) - day(rows[i - 1][0])).days > 60:
            continue
        ratio = rows[i - 1][4] / rows[i][1]
        big = max(ratio, 1 / ratio)
        nice = min(NICE, key=lambda n: abs(math.log(big / n)))
        if big < 1.7 or abs(math.log(big / nice)) > 0.17:
            continue
        k = nice if ratio > 1 else 1 / nice
        out.append([rows[i][0], k])
        for r in rows[:i]:
            r[1:5] = [x / k for x in r[1:5]]
            if r[5] is not None:
                r[5] = int(round(r[5] * k))
    for r in rows:
        r[1:5] = [round(x, 4 if x < 10 else 2) for x in r[1:5]]
    return out


def merge(old, new):
    """Байгаа түүхийн араас шинэ өдрүүдийг залгана. Давхцсан өдрүүдийн хаалт таарахгүй бол залгахгүй."""
    rows, last = [r[:] for r in old["rows"]], old["rows"][-1][0]
    have = {r[0]: r[4] for r in rows[-40:]}
    both = [(have[r[0]], r[4]) for r in new if r[0] in have]
    good = sum(abs(a / b - 1) < 0.005 for a, b in both)
    if len(both) < 3 or good < len(both) * 0.8:
        raise ValueError(f"хуучин ханштай таарахгүй байна ({good}/{len(both)})")
    # Манайд зөвхөн хаалттай байсан сүүлийн өдрүүдийг бүтэн лаагаар солино
    full = {r[0]: r for r in new}
    for i, r in enumerate(rows):
        f = full.get(r[0])
        if f and r[5] is None and abs(f[4] / r[4] - 1) < 0.005:
            rows[i] = f[:]
    add = [r for r in new if r[0] > last]
    start = len(rows)
    rows += add
    return rows, old["splits"] + adjust(rows, start), len(add)


def load(f):
    s = f.read_text(encoding="utf-8")
    return json.loads(s[s.index("]=") + 2:s.rindex(";")])


def main():
    f = OUT / "index.js"
    idx = json.loads(f.read_text(encoding="utf-8").split("=", 1)[1].strip().rstrip(";"))
    want = {a.upper() for a in sys.argv[1:]}
    # Сүүлийн нэг жилд арилжаалагдсан хувьцаанууд
    items = [e for e in idx["list"] if (e["s"] in want if want else e["last"] > idx["updated"] - 10000)]
    ok = fresh = bad = 0
    for n, e in enumerate(items):
        if not re.fullmatch(r"[A-Z0-9]{1,12}", e["s"]):
            continue
        if n:
            time.sleep(1.5)                                   # эзний серверт ачаалал өгөхгүй
        try:
            p = OUT / (e["s"] + ".js")
            rows, splits, added = merge(load(p), parse(get(e["s"])))
        except Exception as err:
            if getattr(err, "code", 0) in (403, 429):
                raise SystemExit(f"Сайт хандалтыг хаасан байна ({err.code}). Тойрохгүй, зогслоо.")
            bad += 1
            print(f"{e['s']}: {err}")
            if bad >= 15 and not ok:
                raise SystemExit("Эх сурвалж хариу өгөхгүй байна.")
            continue
        ok += 1
        fresh += bool(added)
        body = json.dumps({"full": e["full"], "splits": splits, "rows": rows}, separators=(",", ":")).replace("],[", "],\n[")
        p.write_text(f'(window.MSE_DATA=window.MSE_DATA||{{}})["{e["s"]}"]={body};\n', encoding="utf-8")
        a, b = rows[-1], rows[-2]
        e.update(last=a[0], c=a[4], chg=round((a[4] / b[4] - 1) * 100, 2), days=len(rows))
    if ok:
        idx["updated"] = max(e["last"] for e in idx["list"])
        f.write_text("window.MSE_INDEX=" + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{ok} хувьцаа шалгав, {fresh}-д шинэ өдөр нэмэгдэв, {bad} алгассан. Сүүлийн өдөр {idx['updated']}")


if __name__ == "__main__":
    main()
