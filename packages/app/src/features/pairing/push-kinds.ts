import type { PushKind } from '@sweetwo/core';

/**
 * P-11·S-14 알림 종류 목록(18 ‘P-11 v3’, 14 v2.2, 2026-11-30 ADR 0011): 보이는 줄과 기본값(모두 켬).
 * care·achieved·progress_news 늘, payday는 확인할 게 있을 때만(월급이 있는 사람), shared_change(같이 쓰는 걸 바꿨을 때)와
 * month_us(이번 달 우리 둘)는 파트너와 연결됐을 때. 관리 형태가 없어 my_allowance(내 용돈이 바뀌었을 때)는 없앰
 */
export function pushKindRows(o: { connected: boolean; hasPlan: boolean }): {
  kind: PushKind;
  on: boolean;
}[] {
  const rows: { kind: PushKind; on: boolean }[] = [{ kind: 'care', on: true }];
  if (o.hasPlan) rows.push({ kind: 'payday', on: true });
  rows.push({ kind: 'achieved', on: true });
  if (o.connected) rows.push({ kind: 'shared_change', on: true });
  rows.push({ kind: 'progress_news', on: true });
  if (o.connected) rows.push({ kind: 'month_us', on: true });
  return rows;
}
