import { Illustration, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { askPush, markPushAsked } from '../../../shared/push-ask';
import { afterSetupPath } from '../../auth';
import { nextScreen } from '../../frame';
import { copy } from '../copy';
import { useJoinData } from '../data';
import { pushKindRows } from '../push-kinds';
import { clearJoinAfter } from '../join-after';

// P-11 알림 허용(모바일 앱, 1회, P-10 다음). **2026-12-11 사용자 결정으로 종류 고르기를 없앰**
// (“이 화면 꼭 있어야 해?”): 시작한 사람은 O-55에서 ‘알림 받기 / 나중에 할게요’만 보고 종류는 기본 켜짐인데
// 합류한 사람만 토글 여섯을 고르게 할 이유가 없고, 앱을 아직 안 써 본 사람에게 ‘진행 소식’ 같은 종류를
// 먼저 고르게 하는 것도 결정 부담이다. 같은 목록은 설정 S-14에 그대로 있다.
// 그래서 O-55와 같은 모양: 96px 종 그림 + “알림을 받을까요?” + 보조 한 줄 + ‘알림 받기’ / ‘나중에 할게요’.
// 종류는 저장하지 않는다 — 서버가 없는 키를 켜짐으로 보기 때문에(push_kind_on) 기본이 모두 켜짐이다.
// 어느 쪽이든 A-06 앱 잠금 권장(아직 안 물었으면) → 홈
export function P11PushKinds() {
  const nav = useNavigate();
  const d = useJoinData();
  const [busy, setBusy] = useState(false);
  if (!d.ready || !d.me) return <QuestionSkeleton onBack={null} fields={0} />;
  const me = d.me;
  const leave = async (allow: boolean) => {
    if (busy) return;
    setBusy(true);
    track('push_permission_asked', { screen_id: 'P-11' });
    const result = allow ? await askPush() : 'later';
    if (!allow) markPushAsked();
    // 기본으로 켜지는 종류(설정 S-14에서 끌 수 있음)는 분석에만 남긴다
    const rows = pushKindRows({ connected: true, hasPlan: (me.monthly_income ?? 0) > 0 });
    track('push_permission_answered', {
      screen_id: 'P-11',
      result,
      kinds_on: result === 'granted' ? rows.filter((r) => r.on).map((r) => r.kind) : [],
    });
    clearJoinAfter();
    nav(await afterSetupPath(), nextScreen());
  };
  return (
    <QuestionLayout
      hero={<Illustration name="status-push" className="hg-auth__art" />}
      title={copy.pushTitle}
      help={copy.pushHelp}
      center
      primary={{ label: copy.pushAllow, loading: busy }}
      onSubmit={() => void leave(true)}
      later={{ label: copy.later, onClick: () => void leave(false), loading: busy }}
    />
  );
}
