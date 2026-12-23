# -*- coding: utf-8 -*-
"""
МХБ-ийн өдрийн арилжааны түүхийг open.mse.mn-ээс татаж data/mse/ хавтаст хадгална.
Нэмэлт сан суулгах шаардлагагүй, зөвхөн Python 3.8+ байхад болно.

Ажиллуулах:
    python tools/update_mse.py              # жагсаалтад байгаа бүх хувьцаа (~160, хэдэн минут)
    python tools/update_mse.py APU KHAN     # зөвхөн сонгосон хувьцаа
    python tools/update_mse.py --auto       # өдөр тутмын автомат горим (давхар татахгүй)
"""
import csv
import datetime as dt
import gzip
import html as htmllib
import json
import math
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# Датаны эх сурвалжийн үндсэн хаяг
BASE = "https://open.mse.mn/securities"
# Датаг хадгалах хавтас (энэ файлын эцэг хавтас / data / mse)
OUT = Path(__file__).resolve().parent.parent / "data" / "mse"
# Бүх түүхийг (1999 оноос) авна. Гэхдээ үүнээс өмнөх үед ханш 10-100 дахин үсэрсэн мөр олон тул
# хуваалт илрүүлэхгүй, тест анхнаасаа энэ өдрөөс эхэлнэ (программ дотор өөрчилж болно)
SAFE_DATE = 20120702
# Хаалттай архив: makro-archive репог энэ хавтасны хажууд татсан (clone) бол анхдагч датаг тийш давхар хадгална
ARCHIVE = Path(__file__).resolve().parent.parent.parent / "makro-archive"
# Архивын багана -> биржийн талбарын нэр
RAW = {"date": "dates", "open": "OpeningPrice", "high": "HighPrice", "low": "LowPrice", "close": "ClosingPrice",
       "vwap": "VWAP", "prev_close": "PreviousClose", "volume": "Volume", "turnover": "Turnover", "trades": "Trades"}
# Хувьцаа хуваах үед түгээмэл хэрэглэдэг харьцаанууд
NICE = [2, 3, 4, 5, 10, 20, 25, 50, 100, 200, 500, 1000]


def get(url):
    """Нэг хуудсыг татна. Алдаа гарвал 3 хүртэл удаа дахин оролдоно."""
    for attempt in range(3):
        try:
            # Өөрийгөө танилцуулсан User-Agent-тай хүсэлт бэлтгэнэ
            req = urllib.request.Request(url, headers={"User-Agent": "LaaChart/1.0 (personal research)",
                                                       "Accept-Encoding": "gzip"})
            # Хүсэлтээ илгээж хариуг UTF-8 текст болгоно
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read()
                # Шахсан хэлбэрээр ирсэн бол задална (татах хэмжээ хэд дахин багасна)
                if r.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
                return body.decode("utf-8")
        except Exception as e:
            # 403 = сайт энэ серверт хандахыг хориглосон. Дахин оролдох нь утгагүй
            if getattr(e, "code", 0) == 403:
                raise
            # Гурав дахь удаадаа ч болохгүй бол алдааг дээш дамжуулна
            if attempt == 2:
                raise
            # Дахин оролдохын өмнө түр хүлээнэ
            time.sleep(3 * (attempt + 1))


def parse_directory(page):
    """Жагсаалтын хуудаснаас (код, id, нэр, ангилал) гаргаж авна."""
    items = []
    # Ангилал бүрийн эхлэх байрлалыг олно (class1, class2, class3, delisted)
    marks = [(m.start(), m.group(1)) for m in re.finditer(r'id="(class1|class2|class3|delisted)"', page)]
    for k, (pos, sec) in enumerate(marks):
        # Биржээс хасагдсан компаниудыг алгасна
        if sec == "delisted":
            continue
        # Энэ ангиллын дуусах байрлал = дараагийн ангиллын эхлэл
        end = marks[k + 1][0] if k + 1 < len(marks) else len(page)
        # Нэг мөрөнд ижил id-тай хоёр холбоос бий: эхнийх нь код, дараагийнх нь нэр
        pat = r'/securities/(\d+)"[^>]*>\s*([^<]+?)\s*</a>.*?/securities/\1"[^>]*>\s*([^<]+?)\s*</a>'
        for m in re.finditer(pat, page[pos:end], re.S):
            items.append({"id": m.group(1), "s": htmllib.unescape(m.group(2)),
                          "n": htmllib.unescape(m.group(3)), "t": int(sec[-1])})
    return items


def parse_raw(page):
    """Арилжааны хуудсанд шигтгэсэн JSON-оос хувьцааны ердийн арилжааны мөрүүдийг огноогоор нь ялгаж авна."""
    # data-trading-histories гэсэн шинж чанарын утгыг олно
    m = re.search(r"data-trading-histories='(\[.*?\])'", page, re.S)
    # Огноог түлхүүр болгосноор давхардсан мөр арилна. Багцын арилжааг оруулахгүй
    days = {r["dates"]: r for r in (json.loads(htmllib.unescape(m.group(1))) if m else [])
            if r.get("MDSubOrderBookType") == "Regular" and r.get("securityType") == "CS"}
    return [days[d] for d in sorted(days)]


def save_raw(sym, raw):
    """Анхдагч (хуваалтаар тохируулаагүй) датаг архивт CSV болгож хадгална. Хуучин мөрийг хэзээ ч устгахгүй."""
    f = ARCHIVE / "mse" / "prices" / f"{sym}.csv"
    f.parent.mkdir(parents=True, exist_ok=True)
    rows = {}
    if f.exists():
        with open(f, encoding="utf-8", newline="") as h:
            rows = {r["date"]: r for r in csv.DictReader(h)}
    # Биржээс ирсэн мөр нь хуучнаа шинэчилнэ, алга болсон өдөр хэвээр үлдэнэ
    for r in raw:
        rows[r["dates"]] = {k: r.get(v) for k, v in RAW.items()}
    with open(f, "w", encoding="utf-8", newline="") as h:
        w = csv.DictWriter(h, RAW, lineterminator="\n")
        w.writeheader()
        w.writerows(rows[d] for d in sorted(rows))


def parse_history(raw):
    """Анхдагч мөрөөс программд хэрэгтэй багануудыг авна: огноо, нээлт, дээд, доод, хаалт, ширхэг."""
    return [[r["dates"], r.get("OpeningPrice"), r.get("HighPrice"), r.get("LowPrice"),
             r.get("ClosingPrice"), r.get("Volume")] for r in raw]


def clean(rows):
    """Лаа бүрийг шалгаж засна: хаалтгүй өдрийг хасаж, high/low-г логик болгоно."""
    out = []
    for d, o, h, l, c, v in rows:
        c = float(c or 0)
        # Хаалтын ханшгүй өдөр ашиглах боломжгүй
        if c <= 0:
            continue
        # Нээлт байхгүй бол хаалтаар орлуулна
        o = float(o or 0) or c
        # high нь дөрвөн үнийн хамгийн их, low нь хамгийн бага байх ёстой
        h = max(float(h or 0), o, c)
        l = min(float(l or 0) or c, o, c)
        out.append([int(str(d).replace("-", "")), o, h, l, c, None if v is None else int(float(v))])
    return out


def adjust_splits(rows):
    """
    Хувьцаа хуваалтыг илрүүлж, өмнөх үнийг тохируулна.
    Томьёо: өмнөх хаалт / шинэ нээлт ~ 2, 5, 10, 100... = хуваалт.
    МХБ өдрийн ханшийн хэлбэлзлийг +-15%-иар хязгаарладаг тул ийм үсрэлт өөр шалтгаангүй.
    """
    splits = []
    day = lambda x: dt.date(x // 10000, x // 100 % 100, x % 100)
    for i in range(1, len(rows)):
        # Хуучин үеийн үсрэлт жинхэнэ хуваалт эсэхийг мэдэх боломжгүй тул анхны үнээр нь үлдээнэ
        if rows[i][0] < SAFE_DATE:
            continue
        # Удаан зогссон хувьцааны үсрэлтийг хуваалт гэж үзэхгүй
        if (day(rows[i][0]) - day(rows[i - 1][0])).days > 60:
            continue
        ratio = rows[i - 1][4] / rows[i][1]
        # Нэгтгэсэн (урвуу) тохиолдолд харьцааг эргүүлж шалгана
        big = ratio if ratio > 1 else 1 / ratio
        if big < 1.7:
            continue
        # Хамгийн ойр "дугуй" харьцааг олно
        nice = min(NICE, key=lambda n: abs(math.log(big / n)))
        if abs(math.log(big / nice)) > 0.17:
            continue
        k = nice if ratio > 1 else 1 / nice
        splits.append([rows[i][0], k])
        # Хуваалтаас өмнөх бүх үнийг k-д хувааж, ширхгийг k-аар үржүүлнэ
        for r in rows[:i]:
            for j in (1, 2, 3, 4):
                r[j] = r[j] / k
            if r[5] is not None:
                r[5] = int(round(r[5] * k))
    # Тоог богиносгож файлын хэмжээг багасгана
    for r in rows:
        for j in (1, 2, 3, 4):
            r[j] = round(r[j], 4 if r[j] < 10 else 2)
    return splits


def count_jumps(rows):
    """Хуваалтаар тайлбарлагдаагүй, 35%-иас их үсрэлтийн тоо. 0-ээс их бол тест найдвар муутай."""
    return sum(1 for a, b in zip(rows, rows[1:]) if a[0] >= SAFE_DATE and max(a[4] / b[4], b[4] / a[4]) > 1.35)


def save_symbol(sym, rows, splits, full):
    """Нэг хувьцааны датаг JS файл болгож бичнэ (file:// горимд ч нээгдэхийн тулд)."""
    OUT.mkdir(parents=True, exist_ok=True)
    body = json.dumps({"full": full, "splits": splits, "rows": rows}, separators=(",", ":"))
    # Өдөр бүрийг шинэ мөрөнд бичнэ: git өөрчлөлтийг жижиг хадгална
    body = body.replace("],[", "],\n[")
    (OUT / f"{sym}.js").write_text(
        f'(window.MSE_DATA=window.MSE_DATA||{{}})["{sym}"]={body};\n', encoding="utf-8")


def index_entry(item, rows, full):
    """Жагсаалтад харагдах товч мэдээлэл: сүүлийн ханш, өөрчлөлт, өдрийн тоо."""
    last, prev = rows[-1], rows[-2] if len(rows) > 1 else rows[-1]
    return {**item, "full": full, "last": last[0], "c": last[4],
            "chg": round((last[4] / prev[4] - 1) * 100, 2), "days": len(rows), "first": rows[0][0], "bad": count_jumps(rows)}


def save_index(entries):
    """Бүх хувьцааны жагсаалтыг ангилал, кодоор эрэмбэлж хадгална."""
    entries = sorted(entries, key=lambda e: (not e["full"], e["t"], e["s"]))
    body = {"updated": max(e["last"] for e in entries), "list": entries}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "index.js").write_text(
        "window.MSE_INDEX=" + json.dumps(body, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")


def load_index():
    """Өмнө нь хадгалсан жагсаалтыг уншина. Байхгүй бол хоосон толь буцаана."""
    f = OUT / "index.js"
    if not f.exists():
        return {}
    data = json.loads(f.read_text(encoding="utf-8").split("=", 1)[1].rstrip().rstrip(";"))
    return {e["s"]: e for e in data["list"]}


def main():
    # Автомат горим: сүүлийн 21:00 цагаас хойш нэгэнт амжилттай ажилласан бол давтахгүй
    if "--auto" in sys.argv:
        log = OUT.parent / "update-log.txt"
        lines = log.read_text(encoding="utf-8").strip().splitlines() if log.exists() else []
        if lines:
            prev = dt.datetime.strptime(lines[-1][:16], "%Y-%m-%d %H:%M")
            now = dt.datetime.now()
            due = now.replace(hour=21, minute=0, second=0, microsecond=0)   # өнөөдрийн ханш орсон байх цаг
            if now < due:
                due -= dt.timedelta(days=1)                                  # хараахан болоогүй бол өчигдрийнх
            if prev >= due:
                print("Дата шинэ байна, дахин татах шаардлагагүй.")
                return
    # Командын мөрөөс ирсэн хувьцааны кодууд (хоосон бол бүгд)
    wanted = {a.upper() for a in sys.argv[1:] if not a.startswith("-")}
    items = parse_directory(get(BASE))
    # Сайтын бүтэц өөрчлөгдсөн бол хуучин датаг эвдэхгүйн тулд зогсоно
    if len(items) < 50:
        raise SystemExit("Жагсаалт дутуу ирлээ. open.mse.mn-ийн бүтэц өөрчлөгдсөн байж магадгүй.")
    if wanted:
        items = [i for i in items if i["s"] in wanted]
    index = load_index()
    # Файлын нэрэнд зөвхөн үсэг, тоо зөвшөөрнө
    items = [i for i in items if re.fullmatch(r"[A-Z0-9]{1,12}", i["s"])]
    ok, began = 0, time.time()

    def download(item):
        """Нэг хувьцааны түүхийг татна. Алдааг буцаавал бусад татлага зогсохгүй."""
        try:
            return parse_raw(get(f"{BASE}/{item['id']}/tab/tradeinfo"))
        except Exception as e:
            return e

    # Зэрэг 6 хуудас татаж, ирсэн дарааллаар нь хадгална. Серверт ачаалал өгөхгүйн тулд үүнээс ихэсгэхгүй
    pool = ThreadPoolExecutor(6)
    for n, (item, rows) in enumerate(zip(items, pool.map(download, items)), 1):
        try:
            if isinstance(rows, Exception):
                raise rows
            # Хаалттай архив байвал анхдагч датаг эхэлж хадгална
            if rows and (ARCHIVE / ".git").exists():
                save_raw(item["s"], rows)
            rows = clean(parse_history(rows))
            # Биржийн хариу дутуу ирсэн бол байгаа түүхээ дарж бичихгүй
            old = index.get(item["s"])
            if old and old["full"] and len(rows) < old["days"] * 0.98:
                raise ValueError(f"дутуу дата ({len(rows)} < {old['days']}), хуучнаа үлдээлээ")
            # Арилжаа бараг хийгдээгүй хувьцааг алгасна
            if len(rows) < 60:
                print(f"[{n}/{len(items)}] {item['s']}: түүх цөөн, алгаслаа")
            else:
                splits = adjust_splits(rows)
                save_symbol(item["s"], rows, splits, 1)
                index[item["s"]] = index_entry(item, rows, 1)
                ok += 1
                print(f"[{n}/{len(items)}] {item['s']}: {len(rows)} өдөр, сүүлийнх {rows[-1][0]}")
        except Exception as e:
            # Нэг хувьцаа алдаа өгвөл хуучин файлыг нь хэвээр үлдээгээд үргэлжлүүлнэ
            print(f"[{n}/{len(items)}] {item['s']}: АЛДАА {e}")
    if not ok:
        raise SystemExit("Нэг ч хувьцаа шинэчлэгдсэнгүй. Интернэт холболтоо шалгана уу.")
    save_index(index.values())
    # Хэзээ, хэдэн хувьцаа шинэчилснийг түүхэнд үлдээнэ
    last = max(e["last"] for e in index.values())
    if wanted or ok < len(items) * 0.6:
        # Хэсэгчилсэн татлагыг "бүрэн шинэчлэгдсэн" гэж бүртгэхгүй, дараагийн удаа дахин оролдоно
        print(f"Хэсэгчлэн шинэчлэв: {ok} хувьцаа.")
        return
    with open(OUT.parent / "update-log.txt", "a", encoding="utf-8") as f:
        f.write(f"{dt.datetime.now():%Y-%m-%d %H:%M}  {ok}/{len(items)} хувьцаа, сүүлийн өдөр {last}\n")
    print(f"Хугацаа: {time.time() - began:.0f} секунд")
    print(f"Дууслаа: {ok} хувьцаа шинэчлэгдэв.")


if __name__ == "__main__":
    main()
