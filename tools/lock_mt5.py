# -*- coding: utf-8 -*-
"""data/mt5/*.js багцыг шифрлэж data/x/*.bin болгоно. Түлхүүр репод ХЭЗЭЭ Ч орохгүй.
Ажиллуулах: python tools/lock_mt5.py <data/mt5> <data/x> <түлхүүрийн файл>"""
import base64
import gzip
import os
import sys
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

src, dst, kf = map(Path, sys.argv[1:4])
if not kf.exists():
    kf.write_text(base64.urlsafe_b64encode(os.urandom(32)).decode())   # анх удаа шинэ түлхүүр үүсгэнэ
    kf.chmod(0o600)
box = AESGCM(base64.urlsafe_b64decode(kf.read_text().strip()))
dst.mkdir(parents=True, exist_ok=True)
for f in src.glob("*.js"):
    t = f.read_text(encoding="utf-8")
    body = t[t.index("=", 25) + 1 if f.name != "index.js" else t.index("=") + 1:].rstrip(";")   # зөвхөн JSON хэсэг
    iv = os.urandom(12)                                                # файл бүрт давтагдашгүй дугаар
    (dst / (f.stem + ".bin")).write_bytes(iv + box.encrypt(iv, gzip.compress(body.encode(), 9), None))
print(len(list(dst.glob("*.bin"))), "файл шифрлэгдлээ")
