/**
 * 두 사람의 이름(애칭)이 같은지(2026-12-11 사용자 제보 “초대받은 파트너가 애칭 지정할 때
 * 초대한 사람 애칭을 넣어도 막는 게 없어”). 둘이 같은 이름이면 ‘누구 몫’·알림·활동 기록에서
 * 누가 누구인지 구분할 수 없다.
 *
 * 비교 전에 다듬는다: 앞뒤 공백을 버리고, 가운데 공백은 하나로 모으고, 영문은 대소문자를 가리지 않는다
 * (‘찬우 ’와 ‘찬우’, ‘Chanwoo’와 ‘chanwoo’는 같은 이름으로 본다).
 */
export const normalizeNickname = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** 빈 이름은 비교하지 않는다(아직 안 정한 것) */
export function sameNickname(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normalizeNickname(a ?? '');
  const y = normalizeNickname(b ?? '');
  return !!x && x === y;
}
