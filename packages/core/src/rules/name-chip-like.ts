/**
 * 이름 시트(‘직접 정하기’)의 ‘비슷한 이름’ 판정(docs/spec/19 ‘이름 칩 표’, W-11·W-01e·W-01d가 같이 씀).
 * 비슷함 = ① 친 글자가 칩 이름 안에 있음(‘적’ → ‘적금’) ② 칩 이름이 친 이름 안에 있음(‘여행비’ → ‘여행’).
 * 2026-12-09 사용자 결정: ②에서 **한 글자 칩**(‘금’)은 띄어쓰기로 나눈 낱말과 같을 때만
 * (‘금 투자’는 ‘금’, ‘비상금’·‘여행 자금’은 아님) — 다른 말 속 글자 하나에 걸리지 않게
 */
export function nameChipLike(typed: string, chipName: string): boolean {
  const name = typed.trim();
  const chip = chipName.trim();
  if (!name || !chip) return false;
  if (chip.includes(name)) return true;
  if ([...chip].length === 1) return name.split(/\s+/).includes(chip);
  return name.includes(chip);
}
