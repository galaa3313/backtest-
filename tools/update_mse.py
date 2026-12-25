# -*- coding: utf-8 -*-
"""
МХБ-ийн өдрийн ханшийг шинэчилнэ. Эх сурвалж: stock.bbe.mn (B.B-E, МХБ-ийн арилжааны түүх, хувь хүний нээлттэй сайт).
Биржийн open.mse.mn-д хандахгүй. Өдөрт нэг удаа, хүсэлт бүрийн хооронд 1.5 секунд зайтай.
Хаягууд: /Home/GetTradeHistories (POST startDate, endDate) = тухайн өдөр арилжаалагдсан кодууд,
         /Home/GetStock/КОД = бүх түүх CSV-ээр (2020-12-24-өөс), /Home/Compare = бүх компанийн нэр.

    python tools/update_mse.py              # сүүлийн шинэчлэлээс хойш арилжаалагдсан хувьцаанууд
    python tools/update_mse.py KHAN TDB     # зөвхөн сонгосон
"""
import datetime as dt
import html
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.error
import urllib.request
from pathlib import Path

URL = "https://stock.bbe.mn/Home/"
OUT = Path(__file__).resolve().parent.parent / "data" / "mse"
# Хувьцаа хуваах үед түгээмэл хэрэглэдэг харьцаанууд
NICE = [2, 3, 4, 5, 10, 20, 25, 50, 100, 200, 500, 1000]


last_call = 0.0


def get(path, form=None):
    """Нэг хаягийг татна. Эзний серверт ачаалал өгөхгүйн тулд хүсэлтүүдийн хооронд 1.5 секунд хүлээнэ.
    Сайт татгалзвал (403, 429) тойрохгүй, шууд зогсоно."""
    global last_call
    time.sleep(max(0, last_call + 1.5 - time.time()))
    last_call = time.time()
    data = urllib.parse.urlencode(form).encode() if form else None
    req = urllib.request.Request(URL + path, data=data, headers={"User-Agent": "LaaChart/1.0 (+https://github.com/galaa3313/backtest-)"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return r.read().decode("utf-8-sig")
    except urllib.error.HTTPError as e:
        if e.code in (403, 429):
            raise SystemExit(f"Сайт хандалтыг хаасан байна ({e.code}). Тойрохгүй, зогслоо.")
        raise


def traded(day):
    """Тухайн өдөр арилжаалагдсан хувьцааны кодууд. Амралтын өдөр хоосон."""
    d = day.isoformat()
    return set(re.findall(r'/Home/Stock/([A-Z0-9]{1,12})"', get("GetTradeHistories", {"startDate": d, "endDate": d})))


def names():
    """Бүх компанийн нэр: {код: нэр}."""
    page = html.unescape(get("Compare"))
    return {c: re.sub(r"\s*\([A-Z0-9]+\)\s*$", "", n).strip() for c, n in re.findall(r'<option value="([A-Z0-9]{2,12})"[^>]*>\s*([^<]+?)\s*</option>', page)}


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
    splits = old["splits"] + adjust(rows, start)
    # Эх сурвалжийн түүх манайхаас урт бол хуучин өдрүүдийг өмнө нь нэмнэ. Хуваалтаар тохируулсан хэмжээнд нь шилжүүлнэ
    pre, mine = [r[:] for r in new if r[0] < rows[0][0]], {r[0]: r[4] for r in rows}
    ks = sorted(r[4] / mine[r[0]] for r in new if r[0] in mine and r[0] <= rows[min(19, len(rows) - 1)][0])
    if pre and len(ks) >= 5 and ks[-1] / ks[0] < 1.01:
        k = ks[len(ks) // 2]
        k = round(k) if k > 1.5 else 1 / round(1 / k) if k < 0.67 else 1
        for r in pre:
            r[1:5] = [x / k for x in r[1:5]]
            r[5] = int(round(r[5] * k))
        # Зааг дээрх хуваалтыг ч илрүүлнэ: эхлээд хуучин хэсгийг эхний өдрийн хамт тохируулна
        n, tail = len(pre), rows
        pre.append(rows[0][:])
        splits = adjust(pre, 1) + splits
        rows = pre[:n] + tail
    return rows, splits, len(add)


def load(f):
    s = f.read_text(encoding="utf-8")
    return json.loads(s[s.index("]=") + 2:s.rindex(";")])


def candles(rows):
    """Сүүлийн үеийн лаа бүтэн эсэх. 2 = 2020-12-аас хойш бүтэн, түүнээс өмнө зөвхөн хаалттай."""
    r = [x for x in rows if x[0] >= 20201224]
    return 2 if len(r) >= 60 and sum(x[5] is not None for x in r) >= len(r) * 0.9 else 0


def save(e, rows, splits):
    body = json.dumps({"full": e["full"], "splits": splits, "rows": rows}, separators=(",", ":")).replace("],[", "],\n[")
    (OUT / (e["s"] + ".js")).write_text(f'(window.MSE_DATA=window.MSE_DATA||{{}})["{e["s"]}"]={body};\n', encoding="utf-8")
    a, b = rows[-1], rows[-2]
    e.update(first=rows[0][0], last=a[0], c=a[4], chg=round((a[4] / b[4] - 1) * 100, 2), days=len(rows))


def main():
    f = OUT / "index.js"
    idx = json.loads(f.read_text(encoding="utf-8").split("=", 1)[1].strip().rstrip(";"))
    have, want = {e["s"]: e for e in idx["list"]}, {a.upper() for a in sys.argv[1:]}
    u, today = idx["updated"], (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=8)).date()
    if not want:
        # Сүүлийн шинэчлэлийн өдрийг өөрийг нь оруулаад өдөр бүрээр асууна: алдагдсан, хожуу орсон мөр нөхөгдөнө
        day = max(dt.date(u // 10000, u // 100 % 100, u % 100), today - dt.timedelta(days=30))
        while day <= today:
            if day.weekday() < 5:
                want |= traded(day)
            day += dt.timedelta(days=1)
    new = {s for s in want if s not in have}
    label = names() if new else {}
    ok = fresh = added = 0
    for s in sorted(want):
        if not re.fullmatch(r"[A-Z0-9]{1,12}", s):
            continue
        try:
            rows = parse(get("GetStock/" + s))
            if s in new:
                # Шинэ компани: дор хаяж 20 өдөр арилжаалагдсан, нэр нь мэдэгдэж байвал нэмнэ
                if len(rows) < 20 or s not in label:
                    continue
                e = {"id": "", "s": s, "n": label[s], "t": 0, "full": 1, "last": 0, "c": 0, "chg": 0, "days": 0, "first": rows[0][0], "bad": 0}
                save(e, rows, adjust(rows, 1))
                idx["list"].append(e)
                added += 1
                print(f"{s}: шинээр нэмэв, {label[s]}, {len(rows)} өдөр")
            else:
                e = have[s]
                rows, splits, n = merge(load(OUT / (s + ".js")), rows)
                if e["full"] != 1:
                    e["full"] = candles(rows)
                save(e, rows, splits)
                fresh += bool(n)
            ok += 1
        except Exception as err:
            print(f"{s}: {err}")
    idx["updated"] = max(e["last"] for e in idx["list"])
    f.write_text("window.MSE_INDEX=" + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{ok}/{len(want)} хувьцаа шалгав, {fresh}-д шинэ өдөр, {added} компани шинээр. Сүүлийн өдөр {idx['updated']}")
    if want and not ok:
        raise SystemExit("Нэг ч хувьцаа шинэчлэгдсэнгүй.")


if __name__ == "__main__":
    main()
