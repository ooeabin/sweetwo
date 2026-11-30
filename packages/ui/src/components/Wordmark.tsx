// ?inline: 파일 주소 대신 data: URL로 번들에 넣음(2026-11-10). 오프라인·첫 그리기에도 네트워크 없이 바로 보임
import logoCherry from '../assets/brand/logo-cherry.svg?inline';
// 2026-11-30 사용자 결정 ‘워드마크 질감 b’: 화면 워드마크는 색연필 결을 넣은 webp(scripts/brand-icons/wordmark.py).
// 40px(스플래시·O-01)은 오프라인에도 보이게 번들 안 data: URL, 24px(머리)는 작은 크기 전용 파일(표시 × 3 해상도, 구멍 없이 가는 결 + 색 농담 0.85: 큰 질감을 줄이면 글자가 뜯겨 보여서)
import w40x2 from '../assets/brand/wordmark/wordmark-40@2x.webp?inline';
import w40x3 from '../assets/brand/wordmark/wordmark-40@3x.webp?inline';
import w24x2 from '../assets/brand/wordmark/wordmark-24@2x.webp';
import w24x3 from '../assets/brand/wordmark/wordmark-24@3x.webp';

/** 워드마크 벡터 data: URL(canvas 공유 이미지가 잉크로 칠해 그림, 가로 6074 : 세로 1633). 질감 없는 원본 */
export const wordmarkUrl: string = logoCherry;

const sets = {
  24: { x2: w24x2, x3: w24x3 },
  40: { x2: w40x2, x3: w40x3 },
} as const;

// sweeTwo 워드마크(docs/design/assets/Brand.md). 흰 바탕, 다크 바탕 모두 브랜드 오렌지.
// 높이 32 이하는 24px 자리 파일(작은 크기 전용), 그보다 크면 40px 자리 파일. 56은 예전 A-02 히어로 값(지금 쓰는 곳 없음).
// ink: 어드민 전용(2026-11-06). 글자 모양 마스크(hg-wordmark--ink, 질감 없는 벡터 그대로, 2026-11-30 사용자 결정)에 잉크 색, 밝은 화면 검정, 다크 화면 흰색.
export function Wordmark({ height = 32, ink }: { height?: 24 | 32 | 40 | 56; ink?: boolean }) {
  if (ink)
    return (
      <span
        className="hg-wordmark hg-wordmark--ink"
        role="img"
        aria-label="sweeTwo"
        style={{ height }}
      />
    );
  const s = sets[height <= 32 ? 24 : 40];
  return (
    <img
      src={s.x2}
      srcSet={`${s.x2} 2x, ${s.x3} 3x`}
      alt="sweeTwo"
      height={height}
      style={{ display: 'block', width: 'auto', aspectRatio: '6074 / 1633' }}
    />
  );
}
