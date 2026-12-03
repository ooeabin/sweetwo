import { describe, expect, it } from 'vitest';
import {
  activePlanTemplate,
  canAddPlanTemplate,
  canDeletePlanTemplate,
  planTemplateName,
  PLAN_TEMPLATE_MAX,
  sortPlanTemplates,
} from './plan-templates';

const t = (id: string, name: string, is_active = false) => ({ id, name, is_active });

describe('템플릿 이름', () => {
  it('앞뒤 공백을 떼고, 비면 ‘새 템플릿’', () => {
    expect(planTemplateName('  보너스 달 ')).toBe('보너스 달');
    expect(planTemplateName('   ')).toBe('새 템플릿');
    expect(planTemplateName(null)).toBe('새 템플릿');
  });
  it('20자까지', () => {
    expect(planTemplateName('가'.repeat(25))).toBe('가'.repeat(20));
  });
});

describe('벌 수', () => {
  it('5벌까지 만든다', () => {
    expect(canAddPlanTemplate(4)).toBe(true);
    expect(canAddPlanTemplate(PLAN_TEMPLATE_MAX)).toBe(false);
  });
});

describe('지우기', () => {
  it('이번 달 쓰는 템플릿은 못 지운다', () => {
    expect(canDeletePlanTemplate(t('a', '기본', true), 3)).toBe(false);
    expect(canDeletePlanTemplate(t('b', '보너스 달'), 3)).toBe(true);
  });
  it('한 벌뿐이면 지우기가 없다', () => {
    expect(canDeletePlanTemplate(t('b', '보너스 달'), 1)).toBe(false);
  });
});

describe('차례', () => {
  const list = [t('a', '기본'), t('b', '보너스 달', true), t('c', '아낄 때')];
  it('이번 달 쓰는 템플릿이 맨 위, 나머지는 그대로', () => {
    expect(sortPlanTemplates(list).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(list.map((x) => x.id)).toEqual(['a', 'b', 'c']); // 원래 배열은 그대로
  });
  it('이번 달 템플릿이 없으면 첫 번째', () => {
    expect(activePlanTemplate(list)?.id).toBe('b');
    expect(activePlanTemplate([t('a', '기본'), t('c', '아낄 때')])?.id).toBe('a');
    expect(activePlanTemplate([])).toBe(null);
  });
});
