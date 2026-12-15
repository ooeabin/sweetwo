import { z } from 'zod';

/**
 * 월급 계획 템플릿 규칙(2026-12-03 ADR 0012, docs/spec/20 ‘월급 템플릿 W-01t’).
 * 서버(`plan_template_max`, `split_template_add`·`rename`·`delete`·`use`)와 같은 결과를 낸다.
 */

/** 서버 split_template_add가 돌려준 새 템플릿 id(검사용) */
export const splitId = z.string().min(1);

/** 공간마다 둘 수 있는 템플릿 수(서버 `plan_template_max()`와 같은 값) */
export const PLAN_TEMPLATE_MAX = 5;

/** 템플릿 이름 길이(서버 check 제약과 같음) */
export const PLAN_TEMPLATE_NAME_MAX = 20;

/** 서버가 조용히 만드는 첫 템플릿 이름(salary_split.name 기본값) */
export const PLAN_TEMPLATE_FIRST_NAME = '기본 템플릿'; // 2026-12-03 사용자 결정(예전 ‘기본’)

/** 이름을 비우고 만들었을 때 쓰는 이름 */
export const PLAN_TEMPLATE_NEW_NAME = '새 템플릿';

export interface PlanTemplateLike {
  id: string;
  name: string;
  is_active: boolean;
}

/**
 * 화면에 보일 이름: 이름이 비어 있으면 첫 템플릿 이름(‘기본 템플릿’).
 * 서버가 이름을 비워 두지 않지만(열 기본값 + check), 마이그레이션 전 서버가 보낸 줄이나
 * 옛 캐시에는 이름이 없을 수 있어 화면이 빈 줄로 보이지 않게 한다(2026-12-03)
 */
export function planTemplateLabel(t: { name?: string | null }): string {
  return (t.name ?? '').trim() || PLAN_TEMPLATE_FIRST_NAME;
}

/** 이름 다듬기: 앞뒤 공백을 떼고, 비면 기본 이름. 20자를 넘으면 자른다 */
export function planTemplateName(raw: string | null | undefined): string {
  const t = (raw ?? '').trim();
  return (t === '' ? PLAN_TEMPLATE_NEW_NAME : t).slice(0, PLAN_TEMPLATE_NAME_MAX);
}

/**
 * 이 템플릿이 월급의 몇 %를 계획해 뒀는지(2026-12-03 사용자 결정 “계획을 몇 퍼 세웠는지 보여주자”).
 * 월급이 0원이면 0%. 계획이 월급보다 많으면 100%를 넘는 값 그대로(“계획 115%”)
 */
export function plannedShare(income: number, planned: number): number {
  if (income <= 0 || planned <= 0) return 0;
  return Math.round((planned * 100) / income);
}

/** 더 만들 수 있나(상한 5벌) */
export function canAddPlanTemplate(count: number): boolean {
  return count < PLAN_TEMPLATE_MAX;
}

/**
 * 지울 수 있나: **한 벌만 남았으면 지울 수 없다**(2026-12-15 사용자 결정 “템플릿이 한 개만 남아 있을 때는
 * 무조건 이달의 템플릿이고, 삭제도 안 되게 하자”). 공간에는 늘 템플릿이 한 벌 있고 그 한 벌이 이번 달 템플릿이다.
 * 2026-12-14 ‘그냥 다 지울 수 있게 하자’는 이 결정으로 **두 벌 이상일 때만**으로 좁혔다
 * (이번 달 쓰는 템플릿도 둘 이상이면 지울 수 있고, 서버가 남은 템플릿 중 하나로 옮긴다).
 */
export function canDeletePlanTemplate(count: number): boolean {
  return count > 1;
}

/**
 * 보관함 차례: 이번 달 쓰는 템플릿이 맨 위, 나머지는 받은 순서 그대로.
 * 이 함수는 복사본을 돌려준다(원래 배열을 건드리지 않음)
 */
export function sortPlanTemplates<T extends PlanTemplateLike>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => Number(b.is_active) - Number(a.is_active));
}

/** 이번 달 쓰는 템플릿(없으면 첫 번째, 그것도 없으면 null) */
export function activePlanTemplate<T extends PlanTemplateLike>(list: readonly T[]): T | null {
  return list.find((t) => t.is_active) ?? list[0] ?? null;
}
