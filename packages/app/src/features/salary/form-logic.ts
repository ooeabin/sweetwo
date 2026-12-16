import type { HeroPart } from '@sweetwo/ui';

// 한 화면 입력(FormScreen, 2026-11-23) 순수 규칙: 맨 위 요약 문장, ‘어떻게 챙겨요?’ 구간 값, 필수 검사

/** 어떻게 챙겨요?: check = 월급날 확인 목록에 넣음, auto = 은행에서 자동으로 나가요(나가는 날 앱이 확인), off = 목록에 안 넣음(지출 줄만) */
// 2026-12-02 사용자 결정: ‘자동으로 나가요’(auto_pay)를 없앰 — 앱은 돈을 옮기지 않는데
// 자동 확인은 ‘돈이 나갔다’고 단정하는 것이라, 확인 목록의 모든 줄을 사람이 확인한다


/** 구간 값 → 줄 설정 */

/**
 * 요약 문장: 이름 자리는 ink, 금액 자리만 accent. 아직 안 고른 자리는 자리표시.
 * 둘 다 비면 한 줄 “무엇을 매달 얼마씩 모을까요?”, 이름이 있으면 “적금을 / 매달 30만 원씩 모을까요?”.
 * 조사(2026-12-03 사용자 결정 “적금을 매달 얼마씩 모을까 가 더 맞는 표현”): 저축·투자는 목적격 을/를(core josa),
 * 지출은 ‘에’(“월세에 매달 얼마씩 쓸까요?”)
 */
export function formHero(o: {
  name: string;
  amount: number | null;
  /** 동사(“모을까요?” / “쓸까요?”) */
  verb: string;
  /** 이름이 없을 때 자리표시 대명사(“무엇”) */
  what: string;
  /** 금액을 글자로(만 원 단위, 가리기면 •••) */
  money: (v: number) => string;
  /**
   * 이름 뒤 조사를 붙이지 않음(저축·투자). 없으면 ‘에’(지출).
   * 2026-12-16 사용자 결정 “‘를’ 조사 빼자”: 예전에는 목적격 을/를을 붙였다(core `object`)
   */
  objectJosa?: boolean;
}): HeroPart[][] {
  const name = o.name.trim();
  if (!name && o.amount === null)
    return [[{ text: o.objectJosa ? o.what : `${o.what}을` }, { text: ' 매달 얼마씩' }], [{ text: o.verb }]];
  const word = name || o.what;
  const first: HeroPart[] = [{ text: o.objectJosa ? word : `${word}에` }];
  const second: HeroPart[] =
    o.amount === null
      ? [{ text: `매달 얼마씩 ${o.verb}` }]
      : [{ text: '매달 ' }, { text: o.money(o.amount), tone: 'accent' }, { text: `씩 ${o.verb}` }];
  return [first, second];
}

/** 저축·투자 추가 필수: 이름 1자 이상, 매달 금액(1만 원 단위, 0원 가능) */
// 2026-12-07 사용자 결정: 매달 모을 금액 0원 불가(0원 줄은 확인 목록에 생기지도 않음)
export const savingFormReady = (name: string, monthly: number | null) =>
  name.trim().length > 0 && monthly !== null && monthly > 0 && monthly % 10_000 === 0;
