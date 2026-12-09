import { useBackOr } from '../../../shared/back-or';
import { MainFrame } from '../../frame';
import { copy } from '../copy';
import { NotiView } from '../view';

// N-02 좁은 창 알림 화면: 2026-11-04 머리 공통화로 다른 화면과 같은 앱 머리(홈과 같은 제목 + 검색·알림·설정) 아래
// ‘‹ 알림 … 모두 읽음’ 줄. 하단 독은 없음(설정 하위와 같은 sub). 맨 아래 “알림 설정”
export function N02Notifications() {
  // ‹는 온 곳으로. 바로 열렸으면(알림·딥링크) 아래 자리로(shared/back-or.ts)
  const goBack = useBackOr('/');
  return (
    <MainFrame
      sub="settings"
      current={null}
      narrowTitle={copy.title}
      columns={[<NotiView key="n" variant="page" onClose={goBack} />]}
    />
  );
}
