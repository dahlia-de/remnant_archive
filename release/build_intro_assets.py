# -*- coding: utf-8 -*-
"""인트로 컷신에 쓸 그림을 만든다 — 저장소의 `웹툰/` 원본 → `shinip/assets/img/intro/`.

원본은 손대지 않는다. 여기서는 '게임에 넣을 작은 사본'만 새로 쓴다.

  웹툰/1.png ~ 11.png        그림 (자막 없음)   →  p01 ~ p11 (.webp + .jpg)
  웹툰/1_대사.png ~ 8_대사.png  자막 박스 (투명 PNG) →  c01 ~ c08 (.webp + .png, 투명 유지)

자막 PNG는 2846x1600(16:9) 판 위에 박스만 그려져 있다.
여기서 박스만 잘라 내고, 그 박스가 16:9 화면에서 차지하던 가로 비율(cap_w)을 계산해
data/introcuts.js 에 넣을 수 있게 화면에 찍어 준다. (연출 담당자가 그 숫자를 옮겨 적는다)

실행:  python release/build_intro_assets.py
필요:  pip install pillow
"""
import os
import sys

try:
    from PIL import Image, ImageFilter
except ImportError:                                           # pragma: no cover
    sys.exit('pillow 가 필요합니다:  pip install pillow')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, '웹툰')
OUT = os.path.join(ROOT, 'shinip', 'assets', 'img', 'intro')

ART_W = 1920          # 그림 사본의 가로 (PC 전체화면 기준. 카메라가 최대 1.2배까지 당긴다)
CAP_W = 1800          # 자막 박스 사본의 가로 (박스만 잘라낸 뒤 기준)
CAP_PAD = 10          # 자막 박스 가장자리 여유 (빛 번짐이 잘리지 않게)
CAP_SHEET = 2846.0    # 자막 PNG 원본의 가로 = 16:9 한 화면
WEBP_Q = 82
JPEG_Q = 86

# 9·10·11(글자 카드)은 원본이 작아서 확대하면 흐려진다. 살짝만 키우고 또렷하게 다듬는다
SOFT_CARDS = {9, 10, 11}


def save_art(idx):
    src = os.path.join(SRC, '%d.png' % idx)
    im = Image.open(src).convert('RGB')
    w0, h0 = im.size
    target = ART_W
    if idx in SOFT_CARDS:
        target = min(ART_W, int(w0 * 1.6))                    # 글자 카드는 1.6배까지만
    h = max(1, round(h0 * target / w0))
    im = im.resize((target, h), Image.LANCZOS)
    if idx in SOFT_CARDS:
        im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=70, threshold=2))
    name = 'p%02d' % idx
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=WEBP_Q, method=6)
    im.save(os.path.join(OUT, name + '.jpg'), 'JPEG', quality=JPEG_Q, optimize=True, progressive=True)
    return name, im.size


def save_cap(idx):
    src = os.path.join(SRC, '%d_대사.png' % idx)
    im = Image.open(src).convert('RGBA')
    box = im.getchannel('A').getbbox()
    if not box:
        return None
    x0, y0, x1, y1 = box
    x0 = max(0, x0 - CAP_PAD); y0 = max(0, y0 - CAP_PAD)
    x1 = min(im.size[0], x1 + CAP_PAD); y1 = min(im.size[1], y1 + CAP_PAD)
    cut = im.crop((x0, y0, x1, y1))
    frac = (x1 - x0) / CAP_SHEET                              # 16:9 화면에서 차지하는 가로 비율
    w = min(CAP_W, cut.size[0])
    h = max(1, round(cut.size[1] * w / cut.size[0]))
    cut = cut.resize((w, h), Image.LANCZOS)
    name = 'c%02d' % idx
    cut.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=90, method=6)
    cut.save(os.path.join(OUT, name + '.png'), 'PNG', optimize=True)
    return name, cut.size, frac


def main():
    if not os.path.isdir(SRC):
        sys.exit('원본 폴더가 없습니다: ' + SRC)
    os.makedirs(OUT, exist_ok=True)

    print('[그림]')
    for i in range(1, 12):
        name, size = save_art(i)
        print('  %s  %dx%d' % (name, size[0], size[1]))

    print('[자막]  ← cap_w 값을 data/introcuts.js 의 cap.w 에 적는다')
    for i in range(1, 9):
        name, size, frac = save_cap(i)
        print('  %s  %dx%d   cap_w = %.3f' % (name, size[0], size[1], frac))

    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print('완료: %s  (%.1f MB)' % (OUT, total / 1024 / 1024))


if __name__ == '__main__':
    main()
