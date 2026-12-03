import { create } from 'zustand';

/**
 * 홈 머리 D-day 보기(2026-12-03 사용자 결정 “홈 헤더는 로고만, 디데이 보이게 하는 건 설정 쪽에 따로”).
 * 기본은 꺼짐이라 홈 머리는 워드마크만 보이고, 설정에서 켜면 연애를 시작한 날 기준 “D+n”이 그 자리에 보인다.
 * 보여 주기만 하는 값이라 ‘금액 가리기’처럼 기기마다 기억한다(서버 없음). 저장소가 막혀 있으면 이번 실행에서만.
 */
const KEY = 'sweetwo.dday';
const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export const useDdayPref = create<{ on: boolean; toggle: () => void }>((set, get) => ({
  on: read(),
  toggle: () => {
    const on = !get().on;
    try {
      localStorage.setItem(KEY, on ? '1' : '0');
    } catch {
      /* 저장 못 해도 화면에는 적용 */
    }
    set({ on });
  },
}));
