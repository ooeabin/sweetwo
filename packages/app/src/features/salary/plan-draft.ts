import type { SplitLine, TemplateLineSave } from '@sweetwo/api';
import { pickArtOf, type PickArtKey, type SpendCategory } from '@sweetwo/core';
import { create } from 'zustand';
import { onSessionReset } from '../../shared/session-reset';

// 월급 계획 템플릿 초안(2026-12-16 사용자 결정 “저축·투자, 지출 항목들 추가·삭제·수정 시 지금은 바로바로
// 저장되고 있는데 그렇게 하지 말고 … 저장 버튼을 … 변경사항이 있을 시 활성화되어 최종 저장되도록”).
//
// W-01 영수증에서 줄을 고치면 서버로 가지 않고 여기에 쌓이고, 머리 ‘저장하기’ 한 번에
// `saveTemplateLines`로 간다(서버 save_template_lines, 한 트랜잭션).
//
// 화면 바깥에 두는 이유: 저축·투자 추가(W-11)와 지출 줄 상세(W-01d)가 다른 화면이라
// W-01 컴포넌트가 사라졌다 돌아와도 초안이 남아 있어야 한다. 기기에 저장하지는 않는다 —
// 앱을 껐다 켜면 초안은 없다(상대와 같이 보는 계획이라 오래 들고 있으면 충돌만 커진다).

/** 초안 줄 하나. `id`가 있으면 이미 서버에 있는 줄, 없으면 저장해야 생기는 새 줄 */
export type DraftLine = {
  /** 화면에서 줄을 가리키는 키(서버 줄은 id 그대로, 새 줄은 `new:1` 같은 임시 키) */
  key: string;
  id?: string;
  kind: 'saving' | 'custom';
  amount: number;
  /** ‘같이’ 줄의 시작한 사람 몫(ADR 0013) */
  starter?: number | null;
  name?: string | null;
  category?: SpendCategory | null;
  memo?: string | null;
  /** 직접 정하기 아이콘(지출 줄, 2026-12-18). 없으면 이름으로 그림을 찾음 */
  art?: PickArtKey | null;
  /** 누구 몫(null = 같이) */
  userId?: string | null;
  /** 이미 있는 저축·투자 항목 */
  goalId?: string | null;
  /** 저장할 때 만들 새 저축·투자 항목(W-11에서 넘어온 값) */
  newGoal?: {
    name: string;
    owner: string | null;
    memo?: string;
    /** 직접 정하기 아이콘(저축·투자 세트, 2026-12-18) */
    art?: PickArtKey;
  };
};

/** 서버에서 받은 줄 → 초안 줄 */
export const toDraft = (l: SplitLine): DraftLine => ({
  key: l.id,
  id: l.id,
  kind: l.kind === 'saving' ? 'saving' : 'custom',
  amount: l.amount,
  starter: l.starter_amount,
  name: l.name,
  category: (l.category as SpendCategory | null) ?? null,
  memo: l.memo,
  art: l.kind === 'saving' ? null : (pickArtOf('spend', l.art) ?? null),
  userId: l.user_id,
  goalId: l.goal_id,
});

/**
 * 초안 줄 → 서버로 보낼 줄(`save_template_lines`). W-01 머리 ‘저장하기’와
 * W-11(이미 있는 항목을 이 템플릿에도 넣을 때, 2026-12-17)이 같은 한 곳을 쓴다
 */
export const toSave = (d: DraftLine): TemplateLineSave =>
  d.kind === 'saving'
    ? {
        kind: 'saving',
        amount: d.amount,
        ...(d.starter != null ? { starter: d.starter } : {}),
        ...(d.newGoal
          ? {
              new_goal: {
                name: d.newGoal.name,
                owner: d.newGoal.owner,
                ...(d.newGoal.memo ? { memo: d.newGoal.memo } : {}),
                ...(d.newGoal.art ? { art: d.newGoal.art } : {}),
              },
            }
          : { goal_id: d.goalId ?? undefined }),
      }
    : {
        kind: 'custom',
        amount: d.amount,
        ...(d.id ? { id: d.id } : {}),
        ...(d.name ? { name: d.name } : {}),
        ...(d.category ? { category: d.category } : {}),
        ...(d.art ? { art: d.art } : {}),
        ...(d.starter != null ? { starter: d.starter } : {}),
        memo: d.memo ?? null,
        user_id: d.userId ?? null,
      };

type Draft = {
  /** 고치고 있는 템플릿. 다른 템플릿을 열면 초안은 버린다 */
  splitId: string | null;
  /** 초안을 시작할 때의 `salary_split.version`(저장할 때 충돌 판정) */
  version: number | null;
  lines: DraftLine[];
  /** 처음 받아온 모습(변경사항이 있는지 판정) */
  base: DraftLine[];
  seq: number;
};

const EMPTY: Draft = { splitId: null, version: null, lines: [], base: [], seq: 0 };

/** 저장할 게 있는지 — 순서까지 본다(순서 바꾸기도 저장해야 반영된다) */
export const draftChanged = (d: Pick<Draft, 'lines' | 'base'>) =>
  JSON.stringify(d.lines.map(sameness)) !== JSON.stringify(d.base.map(sameness));
const sameness = (l: DraftLine) => [
  l.key,
  l.amount,
  l.starter ?? null,
  l.name ?? null,
  l.category ?? null,
  l.memo ?? null,
  l.art ?? null,
  l.userId ?? null,
];

export const usePlanDraft = create<
  Draft & {
    /** 그 템플릿의 초안을 연다(이미 같은 템플릿을 열어 둔 채 고친 게 있으면 그대로 둔다) */
    open: (splitId: string, version: number, lines: SplitLine[]) => void;
    /** 초안을 버린다(저장했거나 떠날 때) */
    clear: () => void;
    /** 줄 하나 고치기 */
    set: (key: string, patch: Partial<Omit<DraftLine, 'key'>>) => void;
    /** 줄 더하기(저축·투자는 지출 줄 앞에). 새 줄의 key */
    add: (line: Omit<DraftLine, 'key'>) => string;
    /** 줄 빼기(지출은 삭제, 저축·투자는 이 템플릿에서만 빼기) */
    remove: (key: string) => void;
    /** 순서(묶음 안에서만 옮긴 뒤의 key 차례) */
    order: (keys: string[]) => void;
  }
>((set, get) => ({
  ...EMPTY,
  open: (splitId, version, lines) => {
    const cur = get();
    // 같은 템플릿을 고치는 중이면 초안을 지키고, 상대가 바꿔 버전만 올랐으면 그대로 둔다(저장할 때 묻는다)
    if (cur.splitId === splitId && draftChanged(cur)) return;
    const base = lines.map(toDraft);
    set({ splitId, version, lines: base, base, seq: 0 });
  },
  clear: () => set({ ...EMPTY }),
  set: (key, patch) =>
    set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) })),
  add: (line) => {
    const key = `new:${get().seq + 1}`;
    set((s) => {
      const next = { ...line, key } as DraftLine;
      // 저축·투자 줄은 늘 지출 줄 앞(서버 split_reorder가 ‘지출 뒤의 저축·투자’를 막는다)
      if (next.kind !== 'saving') return { lines: [...s.lines, next], seq: s.seq + 1 };
      const at = s.lines.findIndex((l) => l.kind !== 'saving');
      const lines = [...s.lines];
      lines.splice(at < 0 ? lines.length : at, 0, next);
      return { lines, seq: s.seq + 1 };
    });
    return key;
  },
  remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
  order: (keys) =>
    set((s) => ({
      lines: [...s.lines].sort((a, b) => {
        const ia = keys.indexOf(a.key);
        const ib = keys.indexOf(b.key);
        return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
      }),
    })),
}));

onSessionReset(() => usePlanDraft.getState().clear());
