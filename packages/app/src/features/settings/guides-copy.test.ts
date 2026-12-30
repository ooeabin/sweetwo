import { parseChecklist } from '@sweetwo/core';
import { describe, expect, it } from 'vitest';
import checklistMd from '../../content/checklist.md?raw';
import { copy } from './copy';

// S-01 단계별 체크리스트 묶음 제목(25 S-01, 2026-12-30 UX 검수): 단계에 맞는 ‘… 체크리스트’,
// W-02 ‘월 수입날 확인 목록’과 헷갈리는 이름이 아님
describe('S-01 체크리스트 제목', () => {
  it('단계마다 맞는 이름', () => {
    expect(copy.checklistStage('engaged', '예비부부')).toBe('결혼 준비 체크리스트');
    expect(copy.checklistStage('first-year', '신혼 첫해')).toBe('신혼 첫해 체크리스트');
    expect(copy.checklistStage('years-2-3', '신혼 2~3년차')).toBe('신혼 2~3년차 체크리스트');
    expect(copy.checklistStage('later', '그 뒤')).toBe('그 뒤 체크리스트');
    expect(copy.noStage).toBe('지금 단계에 맞는 체크리스트가 없어요');
  });

  it('원본 체크리스트의 모든 단계에 제목이 있고 월 수입날 확인 목록이라고 부르지 않음', () => {
    for (const s of parseChecklist(checklistMd)) {
      const title = copy.checklistStage(s.key, s.name);
      expect(title).toMatch(/체크리스트$/);
      expect(title).not.toMatch(/확인 목록/);
    }
    expect(copy.noStage).not.toMatch(/확인 목록/);
  });
});
