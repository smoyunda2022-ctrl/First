#!/usr/bin/env python3
"""Kum Ustası APK paketleyici.

Orijinal APK'deki kod/kaynakları korur, assets/game klasörünü bu depodaki
`game/` klasörüyle değiştirir, zipalign (4 bayt) uygular ve
APK Signature Scheme v2 ile imzalar (minSdk 24 olduğu için v2 yeterlidir).

Kullanım:
  python3 build_apk.py BASE.apk GAME_DIR KEYSTORE.p12 PAROLA ALIAS CIKTI.apk
"""
import hashlib
import io
import os
import struct
import sys
import zipfile

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import pkcs12

ALIGN = 4
V2_BLOCK_ID = 0x7109871A
SIG_RSA_PKCS1_SHA256 = 0x0103
CHUNK = 1024 * 1024
# Sıkıştırılmadan saklanması gereken dosyalar (Android 11+ resources.arsc için zorunlu)
STORE_EXT = ('.arsc', '.png', '.jpg', '.ogg', '.mp3', '.webp')


def build_zip(base_apk, game_dir):
    """İmzasız, hizalanmış zip baytları döndürür."""
    src = zipfile.ZipFile(base_apk)
    entries = []
    for info in src.infolist():
        name = info.filename
        if name.startswith('META-INF/'):
            continue  # eski imza
        if name.startswith('assets/game/'):
            continue  # yenisi aşağıda eklenir
        entries.append((name, src.read(name), info.compress_type))
    for root, _dirs, files in os.walk(game_dir):
        for f in sorted(files):
            full = os.path.join(root, f)
            rel = os.path.relpath(full, game_dir).replace(os.sep, '/')
            with open(full, 'rb') as fh:
                data = fh.read()
            method = zipfile.ZIP_STORED if f.lower().endswith(STORE_EXT) else zipfile.ZIP_DEFLATED
            entries.append(('assets/game/' + rel, data, method))
    # AndroidManifest önce, sonra alfabetik sıra
    entries.sort(key=lambda e: (e[0] != 'AndroidManifest.xml', e[0]))

    buf = io.BytesIO()
    zf = zipfile.ZipFile(buf, 'w')
    for name, data, method in entries:
        zi = zipfile.ZipInfo(name, date_time=(1981, 1, 1, 1, 1, 2))
        zi.compress_type = method
        zi.external_attr = 0o644 << 16
        if method == zipfile.ZIP_STORED:
            off = buf.tell() + 30 + len(name.encode('utf-8'))
            # zipalign uyumlu ekstra alan: id 0xD935, boyut, hizalama + dolgu
            pad = (ALIGN - (off + 6) % ALIGN) % ALIGN
            zi.extra = struct.pack('<HHH', 0xD935, 2 + pad, ALIGN) + b'\0' * pad
        zf.writestr(zi, data, compress_type=method, compresslevel=9 if method == zipfile.ZIP_DEFLATED else None)
    zf.close()
    return buf.getvalue()


def find_eocd(data):
    i = data.rfind(b'PK\x05\x06')
    if i < 0:
        raise ValueError('EOCD yok')
    cd_size, cd_off = struct.unpack('<II', data[i + 12:i + 20])
    return i, cd_off, cd_size


def chunk_digest(sections):
    digests = []
    for sec in sections:
        for p in range(0, len(sec), CHUNK):
            c = sec[p:p + CHUNK]
            digests.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(digests)) + b''.join(digests)).digest()


def lp(b):
    return struct.pack('<I', len(b)) + b


def sign_v2(data, key, cert_der):
    eocd_i, cd_off, cd_size = find_eocd(data)
    before = data[:cd_off]
    cd = data[cd_off:cd_off + cd_size]
    eocd = data[eocd_i:]
    digest = chunk_digest([before, cd, eocd])  # EOCD'deki CD ofseti zaten imza bloğunun başlangıcını gösteriyor

    digests = lp(struct.pack('<I', SIG_RSA_PKCS1_SHA256) + lp(digest))
    certs = lp(cert_der)
    signed_data = lp(digests) + lp(certs) + lp(b'')
    sig = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
    signatures = lp(struct.pack('<I', SIG_RSA_PKCS1_SHA256) + lp(sig))
    pub = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    signer = lp(signed_data) + lp(signatures) + lp(pub)
    v2_value = lp(lp(signer))

    pair = struct.pack('<I', V2_BLOCK_ID) + v2_value
    pairs = struct.pack('<Q', len(pair)) + pair
    block_size = len(pairs) + 8 + 16
    block = struct.pack('<Q', block_size) + pairs + struct.pack('<Q', block_size) + b'APK Sig Block 42'

    new_cd_off = cd_off + len(block)
    eocd2 = eocd[:16] + struct.pack('<I', new_cd_off) + eocd[20:]
    return before + block + cd + eocd2


def main():
    base, game, ks, pw, alias, out = sys.argv[1:7]
    with open(ks, 'rb') as fh:
        key, cert, _extra = pkcs12.load_key_and_certificates(fh.read(), pw.encode())
    cert_der = cert.public_bytes(serialization.Encoding.DER)
    data = build_zip(base, game)
    signed = sign_v2(data, key, cert_der)
    with open(out, 'wb') as fh:
        fh.write(signed)
    print('yazıldı', out, len(signed), 'bayt')


if __name__ == '__main__':
    main()
