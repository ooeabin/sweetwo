import { assetChipsOf, type AssetSide } from '@sweetwo/core';
import { Chip } from '@sweetwo/ui';
import { useNavigate } from 'react-router-dom';
import { NameChipGroups } from '../../shared/name-chips';
import { copy } from './copy';

/**
 * 자산·부채 칩 표 하나(23 ‘자산·부채 칩 표’, 2026-11-29): F-01 요약 빈 상태와 F-02 탭 빈 상태가 같이 씀.
 * 맨 위 ‘자주 쓰는 것’ 6개 + 끝 ‘직접 고르기’(전체 추가 흐름, 그 쪽) + ‘더 보기’ 주제 묶음(지출 W-01e와 같은 NameChipGroups).
 * 칩을 누르면 F-03을 그 종류·이름으로 미리 고른 채 엶(`?chip=`, 분석 entry chip)
 */
export function AssetChipGroups({ side }: { side: AssetSide }) {
  const nav = useNavigate();
  const { top, groups } = assetChipsOf(side);
  return (
    <NameChipGroups
      label={copy.chipGroupLabel[side]}
      topTitle={copy.chipTopTitle}
      top={top}
      groups={groups}
      selected={null}
      onPick={(c) => nav(`/assets/new?chip=${c.key}`)}
      tail={
        <Chip small onClick={() => nav(`/assets/new?side=${side}`)}>
          {copy.firstChipPick}
        </Chip>
      }
    />
  );
}
