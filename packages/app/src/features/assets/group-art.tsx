import { assetArtKey, type AssetSide } from '@sweetwo/core';
import { hasIllustration, Illustration } from '@sweetwo/ui';

// 자산·부채 대분류 그림(2026-12-18 사용자 결정 ‘대분류에만 그림’, docs/spec/23 ‘자산·부채 대분류 그림’).
// 키 표는 core `rules/asset-art.ts` 한 곳. 파일이 없으면 자리째 없음(Illustrations 숨김 규칙).
// 2026-12-20 ‘폴더 재구성’으로 F-01 종류 줄 앞 32px(assetGroupLead)은 폴더 카드가 대신해 없앴다.

/** F-02 묶음 섹션 머리 제목 앞 20px(F-03 칩 묶음 제목 앞과 같은 크기). 파일이 없으면 undefined */
export function assetGroupTitleArt(side: AssetSide, grp: string) {
  const key = assetArtKey({ side, grp });
  return hasIllustration(key) ? <Illustration name={key} className="hg-form__qart" /> : undefined;
}
