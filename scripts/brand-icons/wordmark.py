"""워드마크 질감(2026-11-30 사용자 결정 ‘워드마크 질감 b’, 래스터 webp): logo-cherry.svg 글자 모양 그대로 + 색연필 결(crayon.py).

python3 scripts/brand-icons/wordmark.py   (pillow, numpy, scipy, node + playwright 필요)
만드는 것:
- packages/ui/src/assets/brand/wordmark/wordmark-{40,24,32}@{2x,3x}.webp: 앱·어드민·웹사이트 화면 워드마크(높이 40·24·32px 자리).
  24px 자리는 ‘작은 크기 전용’: 흔들림·결을 약하게(strength 0.35) 해서 줄여도 글자가 뜯기지 않게.
- scripts/brand-icons/wordmark-crayon-master.png: 큰 원본(높이 645, 공유 이미지 og.png가 씀)
- 앱 실행 화면(네이티브 스플래시): iOS Splash.imageset splash-wordmark@1~3x(40pt), Android splash_icon(288dp 캔버스 가운데 40dp)·splash.png(흰 바탕, 다크는 surface #121315 바탕 가운데 40dp)
색은 브랜드 오렌지 #FF7716 그대로. 어드민 잉크 워드마크는 같은 파일을 마스크로만 써서 잉크 색을 칠함(bundle.css hg-wordmark).
"""
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from crayon import crayon_alpha  # noqa: E402

OUT = os.path.join(ROOT, 'packages/ui/src/assets/brand/wordmark')
BRAND = (0xFF, 0x77, 0x16)
# 자리 높이(css px) → [(배율, unit)]
# 자리 높이(css px) → [(배율, unit, strength)]
# 큰 자리(40·32)는 질감 b 그대로(strength 1). 작은 자리(24: 앱 머리·질문 화면 머리·웹사이트 머리 마스크)는 ‘작은 크기 전용’(2026-11-30 사용자 결정):
# 줄여 그리면 가장자리 흔들림·종이 결 구멍이 뭉개져 글자가 뜯겨 보여서, 표시 크기 × 3 해상도에 흔들림·결을 약하게(strength 0.35)
SIZES = {40: [(2, 1.0, 1.0), (3, 1.0, 1.0)], 32: [(2, 1.0, 1.0), (3, 1.0, 1.0)], 24: [(2, 1.0, 0.35), (3, 1.0, 0.35)]}
MASTER_H = 645


def textured(path, unit, seed=11, strength=1.0):
    a = np.asarray(Image.open(path).convert('RGBA'))[..., 3] / 255
    t = crayon_alpha(a, unit=unit, seed=seed, strength=strength)
    rgb = np.zeros(a.shape + (3,), np.uint8) + np.array(BRAND, np.uint8)
    return Image.fromarray(np.dstack([rgb, (t * 255).round().astype(np.uint8)]), 'RGBA')


DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
NIGHT = (0x12, 0x13, 0x15)


def unit_for(h):
    # 40px 자리 3배(120px)에서 1.0. 더 작은 파일도 결이 1px 아래로 뭉개지지 않게 1.0 아래로 내리지 않음
    return max(1.0, h / 120)


def splash(tmp):
    ios = os.path.join(ROOT, 'apps/mobile/ios/App/App/Assets.xcassets/Splash.imageset')
    for x in (1, 2, 3):
        textured(os.path.join(tmp, f'wordmark-h{40 * x}.png'), unit_for(40 * x)).save(os.path.join(ios, f'splash-wordmark@{x}x.png'), optimize=True)
    res = os.path.join(ROOT, 'apps/mobile/android/app/src/main/res')
    for d in sorted(os.listdir(res)):
        if not d.startswith('drawable'):
            continue
        dens = DENS.get(d.split('-')[-1])
        for name in ('splash_icon.png', 'splash.png'):
            f = os.path.join(res, d, name)
            if not os.path.exists(f):
                continue
            old = Image.open(f)
            dd = dens or 1
            wm = textured(os.path.join(tmp, f'wordmark-h{round(40 * dd)}.png'), unit_for(40 * dd))
            if name == 'splash_icon.png':
                c = Image.new('RGBA', old.size, (0, 0, 0, 0))
            else:
                c = Image.new('RGBA', old.size, (NIGHT if '-night' in d else (255, 255, 255)) + (255,))
            c.alpha_composite(wm, ((old.width - wm.width) // 2, (old.height - wm.height) // 2))
            (c if name == 'splash_icon.png' else c.convert('RGB')).save(f, optimize=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    hs = sorted({h * x for h, v in SIZES.items() for x, _, _ in v} | {MASTER_H} | {round(40 * d) for d in DENS.values()} | {40, 80, 120})
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['node', os.path.join(HERE, 'render-wordmark.cjs'), tmp, *map(str, hs)], check=True, cwd=os.path.join(ROOT, 'apps/mobile'))
        for h, v in SIZES.items():
            for x, unit, strength in v:
                im = textured(os.path.join(tmp, f'wordmark-h{h * x}.png'), unit, strength=strength)
                im.save(os.path.join(OUT, f'wordmark-{h}@{x}x.webp'), 'WEBP', lossless=True, method=6)
        splash(tmp)
        textured(os.path.join(tmp, f'wordmark-h{MASTER_H}.png'), MASTER_H / 120).save(os.path.join(HERE, 'wordmark-crayon-master.png'), optimize=True)


if __name__ == '__main__':
    main()
