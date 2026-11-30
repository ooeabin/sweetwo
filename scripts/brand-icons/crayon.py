"""색연필·크레용 질감(2026-11-30 사용자 결정 ‘워드마크 질감 b’): 글자 모양(알파)은 그대로 두고
가장자리를 살짝 거칠게(종이 결) + 안쪽에 55도 색연필 획 결을 알파로만 넣는다. 색은 바꾸지 않는다.

unit: 결 한 알의 크기(그 그림의 픽셀). 40px 워드마크 3배 파일(120px)에서 1.0이 기준.
작은 자리(24px)는 결이 뭉개져 사라지지 않게 unit을 키운다(굵은 결).
seed가 같으면 같은 결이 나온다(다시 만들어도 같은 파일).
"""
import numpy as np
from scipy import ndimage as ndi

ANGLE = 55          # 획 방향(도)
EDGE_SHIFT = 0.6    # 가장자리 흔들림(unit 배)
EDGE_TOOTH = 0.4    # 가장자리 종이 결 세기(0~1)
GRAIN_LO, GRAIN_HI = 0.70, 1.10   # 안쪽 알파 곱 범위(평균 약 0.9)


def _field(shape, unit, rng, sigma):
    """unit 크기 알갱이의 잡음(작은 격자에서 만들고 키움)"""
    h, w = shape
    sh, sw = max(2, int(np.ceil(h / unit)) + 2), max(2, int(np.ceil(w / unit)) + 2)
    n = ndi.gaussian_filter(rng.standard_normal((sh, sw)), sigma, mode='wrap')
    z = ndi.zoom(n, unit, order=1)[:h, :w]
    if z.shape != (h, w):
        z = np.pad(z, ((0, h - z.shape[0]), (0, w - z.shape[1])), mode='edge')
    return z / (z.std() + 1e-6)


def _streak(shape, unit, rng):
    h, w = shape
    sh, sw = max(4, int(np.ceil(h / unit)) + 2), max(4, int(np.ceil(w / unit)) + 2)
    L = 15
    k = np.zeros((L, L), np.float32)
    for t in np.linspace(-1, 1, 3 * L):
        x = int(round((L - 1) / 2 + t * (L - 1) / 2 * np.cos(np.radians(ANGLE))))
        y = int(round((L - 1) / 2 - t * (L - 1) / 2 * np.sin(np.radians(ANGLE))))
        k[y, x] = 1
    k /= k.sum()
    s = ndi.convolve(rng.random((sh, sw)).astype(np.float32), k, mode='wrap')
    s = ndi.gaussian_filter(s, 0.5, mode='wrap')
    z = ndi.zoom(s, unit, order=1)[:h, :w]
    if z.shape != (h, w):
        z = np.pad(z, ((0, h - z.shape[0]), (0, w - z.shape[1])), mode='edge')
    return (z - z.mean()) / (z.std() + 1e-6)


def crayon_alpha(alpha, unit=1.0, seed=11, strength=1.0, edge=1.0):
    """alpha: 0~1 float 배열 → 질감 넣은 알파. edge: 가장자리 흔들림만 따로 줄이거나 키움(큰 아이콘은 0.5)"""
    rng = np.random.default_rng(seed)
    a = alpha.astype(np.float32)
    h, w = a.shape
    nx = _field(a.shape, unit, rng, 1.6) * EDGE_SHIFT * unit * strength * edge
    ny = _field(a.shape, unit, rng, 1.6) * EDGE_SHIFT * unit * strength * edge
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    a2 = ndi.map_coordinates(a, [yy + ny, xx + nx], order=1, mode='constant')
    tooth = _field(a.shape, unit, rng, 0.7)
    tooth = np.clip(0.5 + 0.25 * tooth, 0, 1)
    edge = (a2 > 0.05) & (a2 < 0.95)
    a2 = np.where(edge, a2 * np.clip(1 - EDGE_TOOTH * strength + 2 * EDGE_TOOTH * strength * tooth, 0, 1), a2)
    g = np.clip(0.5 + 0.22 * _streak(a.shape, unit, rng) + 0.08 * _field(a.shape, unit, rng, 0.6), 0, 1)
    lo = 1 - (1 - GRAIN_LO) * strength
    hi = 1 + (GRAIN_HI - 1) * strength
    return np.clip(a2 * np.clip(lo + (hi - lo) * g, 0, 1), 0, 1)


def paper(shape, unit=1.0, seed=21, amount=0.03):
    """아주 옅은 종이 결(밝기 곱, 1 ± amount)"""
    rng = np.random.default_rng(seed)
    f = 0.7 * _field(shape, unit, rng, 0.8) + 0.3 * _streak(shape, unit * 1.5, rng)
    f = f / (f.std() + 1e-6)
    return 1 + amount * np.clip(f, -2.5, 2.5) / 2.5
