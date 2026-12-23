# -*- coding: utf-8 -*-
"""Бүх код, датаг нэг Laa.html файл болгож нэгтгэнэ. Утас руу илгээхэд тохиромжтой."""
import base64
import re
from pathlib import Path

# Төслийн үндсэн хавтас
R = Path(__file__).resolve().parent.parent


def read(name):
    """Текст файлыг UTF-8-аар уншина."""
    return (R / name).read_text(encoding="utf-8")


def build(out):
    html = read("index.html")
    # Фонтуудыг CSS дотор шигтгэнэ
    css = re.sub(r"url\(\.\./(fonts/[^)]+)\)", lambda m: "url(data:font/woff2;base64," + base64.b64encode((R / m[1]).read_bytes()).decode() + ")", read("css/style.css"))
    html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>" + css + "</style>")

    def inline(m):
        code = read(m[1])
        # Жагсаалтын дараа бүх хувьцааны датаг залгана
        if m[1] == "data/mse/index.js":
            code += "".join(f.read_text(encoding="utf-8") for f in sorted((R / "data/mse").glob("*.js")) if f.name not in ("index.js", "all.js"))
        if m[1] == "data/world/index.js":
            code += read("data/world/all.js")
        return "<script>" + code.replace("</script", "<\\/script") + "</script>"

    # Скрипт бүрийг файлын агуулгаар нь солино
    html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
    # График сангийн лицензийг заавал хамт авч явна
    lic = "<!--\n" + read("vendor/klinecharts-NOTICE.txt") + "\n" + read("vendor/klinecharts-LICENSE.txt").replace("--", "- -") + "\n-->"
    Path(out).write_text(html.replace("</head>", lic + "</head>"), encoding="utf-8")


if __name__ == "__main__":
    build(R.parent / "Laa.html")
    print("Laa.html бэлэн боллоо:", R.parent / "Laa.html")
