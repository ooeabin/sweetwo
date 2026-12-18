import { assetArtKey, type AssetSide } from '@sweetwo/core';
import { hasIllustration, Illustration, Lead } from '@sweetwo/ui';

// 자산·부채 대분류 그림(2026-12-18 사용자 결정 ‘대분류에만 그림’, docs/spec/23 ‘자산·부채 대분류 그림’).
// 키 표는 core `rules/asset-art.ts` 한 곳. 파일이 없으면 자리째 없음(Illustrations 숨김 규칙).

/** F-01 종류별 합계 줄 앞 칸(Lead 32px, 판 없는 크레용 그림). 파일이 없으면 undefined(칸 없음) */
export function assetGroupLead(side: AssetSide, grp: string) {
  const key = assetArtKey({ side, grp });
  return hasIllustration(key) ? <Lead art={<Illustration name={key} />} /> : undefined;
}

/** F-02 묶음 머리 제목 앞 20px(F-03 칩 묶음 제목 앞과 같은 크기). 파일이 없으면 undefined */
export function assetGroupTitleArt(side: AssetSide, grp: string) {
  const key = assetArtKey({ side, grp });
  return hasIllustration(key) ? <Illustration name={key} className="hg-form__qart" /> : undefined;
}
