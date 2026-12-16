import { Illustration, type IllustrationName } from '@sweetwo/ui';

// 2026-12-16 사용자 결정 “추가 상세 화면에서도 항목 이름 앞에 이모지 넣어줘”:
// 줄 상세(지출 W-01d, 저축·투자 W-10) 머리 제목의 항목 이름 앞에 W-01 영수증 줄과 같은 칩 그림 20px.
// 그림이 없으면 자리도 없다(그림 원칙 ‘그림이 들어올 때까지 그 자리는 숨긴다’).
export function NameWithArt({ name, art }: { name: string; art?: IllustrationName }) {
  if (!art) return <>{name}</>;
  return (
    <span className="hg-nameart">
      <Illustration name={art} className="hg-nameart__art" />
      {name}
    </span>
  );
}
