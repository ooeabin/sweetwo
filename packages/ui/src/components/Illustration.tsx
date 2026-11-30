// 그림(Illustrations, 512px webp. 로그인 히어로 hero-couple은 3배·2배·다크 파일). 2026-11-08 3D 그림을 모두 지우고 2D 플랫으로 다시 만들 때까지 빈 자리(docs/design/assets/Illustrations.md ‘나중 과제’).
// 파일이 없으면 아무것도 그리지 않는다(2026-11-15 3차 검토: 회색 빈 자리 hg-artslot은 그림이 들어올 때까지 숨김, 자리도 비우지 않음).
const files = import.meta.glob('../assets/illustrations/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

// 파일 이름 그대로(확장자만 뺌). `{이름}@2x`는 2배 화면용 작은 파일, `{이름}-dark`는 다크 모드 전용 파일(2026-11-30 로그인 히어로 hero-couple부터)
const raw: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [
    (path.split('/').pop() ?? '').replace('.webp', ''),
    url,
  ]),
);

/** 그림 이름 → 기본 파일(변형 파일 `@2x`·`-dark`는 이름 목록에 넣지 않음) */
export const illustrations: Record<string, string> = Object.fromEntries(
  Object.entries(raw).filter(([key]) => !key.includes('@') && !key.endsWith('-dark')),
);

/** 한 장(라이트 또는 다크)의 src·srcSet. `@2x` 파일이 있으면 기본 파일은 3배 화면용 */
function srcOf(key: string): { src: string; srcSet?: string } | null {
  const base = raw[key];
  if (!base) return null;
  const x2 = raw[`${key}@2x`];
  return x2 ? { src: x2, srcSet: `${x2} 2x, ${base} 3x` } : { src: base };
}

// 움직이는 그림(같은 이름, 한 번 재생하고 마지막 장면에서 멈추는 WebP, 2026-11-05). 마지막 장면 = 정지 그림
const motionFiles = import.meta.glob('../assets/motion/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;
export const motionIllustrations: Record<string, string> = Object.fromEntries(
  Object.entries(motionFiles).map(([path, url]) => [
    (path.split('/').pop() ?? '').replace('.webp', ''),
    url,
  ]),
);

export type IllustrationName = keyof typeof illustrations;

/** 그 이름의 그림 파일이 있는지(없으면 소비자가 회색 기본 자리로) */
export const hasIllustration = (name: string | null | undefined): name is string =>
  !!name && name in illustrations;

export function Illustration({
  name,
  className,
  alt = '',
  motion = false,
}: {
  name: string;
  className?: string;
  alt?: string;
  /** 움직이는 그림이 있으면 그것(화면 주인공 자리 96px 이상만, DESIGN ‘움직이는 그림’). ‘동작 줄이기’면 정지 그림 */
  motion?: boolean;
}) {
  const src = illustrations[name];
  if (!src) return null;
  const moving = motion ? motionIllustrations[name] : undefined;
  if (moving)
    return (
      <picture className="hg-motion-wrap">
        <source media="(prefers-reduced-motion: reduce)" srcSet={src} />
        <img
          className={className ? `${className} hg-motion` : 'hg-motion'}
          src={moving}
          alt={alt}
          style={{ objectFit: 'contain' }}
        />
      </picture>
    );
  const light = srcOf(name);
  const dark = srcOf(`${name}-dark`);
  // 다크 전용 파일이 있으면 두 장을 겹쳐 두고 테마([data-theme])로 하나만 보임(bundle.css ‘hg-illu’)
  if (light && dark)
    return (
      <span className={className ? `hg-illu ${className}` : 'hg-illu'} data-illu={name}>
        <img className="hg-illu__light" {...light} alt={alt} />
        <img className="hg-illu__dark" {...dark} alt={alt} />
      </span>
    );
  return (
    <img className={className} {...(light ?? { src })} alt={alt} style={{ objectFit: 'contain' }} />
  );
}
