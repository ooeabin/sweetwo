import { z } from 'zod';

/**
 * ‘직접 정하기’ 아이콘 표(2026-12-18 사용자 결정, docs/spec/20 W-11·W-01e ‘직접 정하기 아이콘’,
 * Illustrations.md ‘직접 정하기 아이콘’). 이름을 직접 입력해 만든 저축·투자(무엇을 위해 모으는지)·지출(어디에 쓰는지)
 * 줄에 이름 시트에서 아이콘 하나를 같이 고른다.
 *
 * - 세트 둘: 저축·투자 12개 = 공유 8 + 저축·투자 전용 4, 지출 12개 = 공유 8 + 지출 전용 4(3×4 한 화면).
 * - 수단 칩 6개(목돈·적금·투자·주식·금·연금)는 넣지 않는다(칩으로 이미 고른다).
 * - 기본값은 `pick-default`(새싹, 2026-12-28 사용자 결정 “풍선이 잘 안 보이니 화분 같은 걸로” → “너무 화분이다, 새싹 정도면 될 듯”. 그전에는 노란 풍선).
 *   ‘안 고름’ 상태는 없고, 기본값 칸이 **맨 앞**이다(같은 날 “디폴트로 선택돼 있는 아이콘을 맨 앞으로”).
 * - **이름 키워드로 미리 골라 주기는 2026-12-28 사용자 결정으로 쓰지 않는다**(앱은 부르지 않음).
 *   `PICK_ART_KEYWORDS`·`suggestPickArt`는 ‘지우기는 2단계로’ 규칙대로 남겨 두되 화면에서 쓰지 않는다.
 * - 키 = 파일 이름(`packages/ui/src/assets/illustrations/<키>.webp`). 저장은 `goal.art`(저축·투자)·`split_line.art`(지출),
 *   서버도 같은 목록으로 검사한다(`public.pick_art_ok`, 20270218090000). 목록을 바꾸면 서버 함수도 같이 바꾼다.
 * 이름표는 앱 copy(`pickArtLabels`)가 정하고 여기는 키와 순서만 둔다
 */

/** 두 세트가 같이 쓰는 8개(기본값 포함). 화면 순서는 `pickArtSet` */
export const PICK_ART_SHARED = [
  'pick-travel',
  'pick-anniversary',
  'pick-celebrate',
  'pick-hobby',
  'pick-camping',
  'pick-gathering',
  'pick-culture',
  'pick-default',
] as const;
/** 저축·투자 전용 4개 */
export const PICK_ART_SAVING_ONLY = [
  'pick-wedding',
  'pick-emergency',
  'pick-home',
  'pick-goal',
] as const;
/** 지출 전용 4개 */
export const PICK_ART_SPEND_ONLY = [
  'pick-shopping',
  'pick-game',
  'pick-donation',
  'pick-etc',
] as const;

export const PICK_ART_DEFAULT = 'pick-default' as const;

/** 모든 직접 정하기 아이콘 키(16개) */
export const PICK_ART_KEYS = [
  ...PICK_ART_SHARED,
  ...PICK_ART_SAVING_ONLY,
  ...PICK_ART_SPEND_ONLY,
] as const;
export type PickArtKey = (typeof PICK_ART_KEYS)[number];
export type PickArtSet = 'saving' | 'spend';

/**
 * 그 세트의 아이콘 12개를 화면 순서로: 맨 앞 ‘그 밖’(기본값) → 공유 7개 → 세트 전용 4개.
 * 2026-12-28 사용자 결정 “디폴트로 선택돼 있는 아이콘을 맨 앞으로”(처음 열면 고른 칸이 첫 칸이라 눈에 바로 들어온다)
 */
export function pickArtSet(set: PickArtSet): readonly PickArtKey[] {
  const own = set === 'saving' ? PICK_ART_SAVING_ONLY : PICK_ART_SPEND_ONLY;
  return [PICK_ART_DEFAULT, ...PICK_ART_SHARED.filter((k) => k !== PICK_ART_DEFAULT), ...own];
}

/** 키 검사(목록 밖 값 거부). 세트까지 보려면 `pickArtOf` */
export const pickArtKey = z.enum(PICK_ART_KEYS);
export const savingPickArt = z.enum([...PICK_ART_SHARED, ...PICK_ART_SAVING_ONLY]);
export const spendPickArt = z.enum([...PICK_ART_SHARED, ...PICK_ART_SPEND_ONLY]);

/**
 * 저장된 값(서버 `art` 열) → 그 세트의 키. 비었거나 목록 밖·다른 세트 값이면 undefined
 * (그때 화면은 지금처럼 이름으로 그림을 찾는다)
 */
export function pickArtOf(
  set: PickArtSet,
  value: string | null | undefined,
): PickArtKey | undefined {
  if (!value) return undefined;
  const r = (set === 'saving' ? savingPickArt : spendPickArt).safeParse(value);
  return r.success ? r.data : undefined;
}

/**
 * 이름으로 미리 골라 주기 키워드 표(2026-12-18 사용자 결정 5번). 이름에 키워드가 들어 있으면 그 아이콘을 미리 고른다.
 * 띄어쓰기는 보지 않는다(‘내집’ = ‘내 집’). 둘 이상 맞으면 긴 키워드가 이긴다(‘결혼기념일’ → 기념일).
 * 세트에 없는 키는 추천하지 않는다(지출에서 ‘결혼’은 기본값 그대로)
 */
export const PICK_ART_KEYWORDS: readonly (readonly [string, PickArtKey])[] = [
  ['제주도', 'pick-travel'],
  ['여행', 'pick-travel'],
  ['해외', 'pick-travel'],
  ['결혼', 'pick-wedding'],
  ['비상금', 'pick-emergency'],
  ['집', 'pick-home'],
  ['내 집', 'pick-home'],
  ['동호회', 'pick-gathering'],
  ['모임', 'pick-gathering'],
  ['캠핑', 'pick-camping'],
  ['기부', 'pick-donation'],
  ['게임', 'pick-game'],
  ['쇼핑', 'pick-shopping'],
  ['공연', 'pick-culture'],
  ['콘서트', 'pick-culture'],
  ['생일', 'pick-anniversary'],
  ['기념일', 'pick-anniversary'],
  ['선물', 'pick-celebrate'],
  ['사진', 'pick-hobby'],
  ['취미', 'pick-hobby'],
  ['목표', 'pick-goal'],
];

const squash = (s: string) => s.replace(/\s+/g, '');

/** 이름 → 그 세트에서 미리 고를 아이콘(맞는 키워드가 없거나 세트 밖이면 기본값) */
export function suggestPickArt(set: PickArtSet, name: string): PickArtKey {
  const n = squash(name);
  const allowed = pickArtSet(set);
  let best: { key: PickArtKey; len: number } | null = null;
  for (const [word, key] of PICK_ART_KEYWORDS) {
    const w = squash(word);
    if (!allowed.includes(key) || !n.includes(w)) continue;
    if (!best || w.length > best.len) best = { key, len: w.length };
  }
  return best?.key ?? PICK_ART_DEFAULT;
}
