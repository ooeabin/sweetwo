import { onSessionReset } from '../../shared/session-reset';

// W-11 저금 추가 중 입력값(20 W-11 ‘중간에 닫으면 입력값을 기기에 두고 다시 열면 이어서’). 기기 localStorage `sweetwo.savingDraft`.
// 계정 데이터라 로그아웃하면 지움(2026-11-12 QA 7구간 S7-06, shared/session-reset)
export const SAVING_DRAFT_KEY = 'sweetwo.savingDraft';
export type SavingDraft = {
  name: string;
  monthly: number | null;
  target: number | null;
  deadline: string | null;
  /** 이미 모은 금액 칸을 켰는지, 그 금액 */
  hasStart: boolean;
  start: number | null;
  /** 메모 한 줄(40자, 2026-12-03 사용자 결정) */
  memo: string;
  /** ‘직접 정하기’ 칩을 눌러 이름 칸을 연 상태(2026-11-23) */
  custom: boolean;
  /** ‘직접 정하기’ 이름 시트에서 고른 아이콘 키(2026-12-18). 읽을 때 core `pickArtOf`로 검사 */
  art?: string;
  /**
   * ‘같이’ 줄의 시작한 사람 몫(2026-12-07 ADR 0013, 20 ‘줄 주인’ 1b).
   * 2026-12-28 사용자 제보 “누구 명의예요?에서 같이 선택했을 때 인풋이 둘로 나눠져야 하는데”로 W-11에도 둠.
   * null이면 반반(core `lineShares`)
   */
  starter?: number | null;
};
export const EMPTY_DRAFT: SavingDraft = {
  name: '',
  monthly: null,
  target: null,
  deadline: null,
  hasStart: false,
  start: null,
  memo: '',
  custom: false,
};
export const readDraft = (): SavingDraft => {
  try {
    const v = JSON.parse(
      localStorage.getItem(SAVING_DRAFT_KEY) ?? 'null',
    ) as Partial<SavingDraft> | null;
    return { ...EMPTY_DRAFT, ...(v ?? {}) };
  } catch {
    return EMPTY_DRAFT;
  }
};
export const writeDraft = (d: SavingDraft | null) => {
  try {
    if (d) localStorage.setItem(SAVING_DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(SAVING_DRAFT_KEY);
  } catch {
    /* 기억 못 해도 이번 화면은 그대로 */
  }
};
onSessionReset(() => writeDraft(null));
