import { QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { PersonDot } from '../../../shared/person';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { pushAsked } from '../../../shared/push-ask';
import { afterSetupPath } from '../../auth';
import { nextScreen } from '../../frame';
import { copy } from '../copy';
import { useJoinData } from '../data';
import { joinPath } from '../join-step';
import { clearJoinAfter } from '../join-after';

// P-10 합류 축하(18, 2026-11-11 D7): 합류를 마친 순간 한 번.
// 2026-12-11 사용자 결정 ‘배경 그라데이션 없애고 연동된 걸 보여 주기’(한국 앱 완료 화면 레퍼런스:
// 흰 바탕 + 그림 하나 + 결과 한 문장 + 보조 한 줄 + 아래 버튼): 축하 배경(hg-celebrate-bg)을 빼고
// 두 사람 아바타를 겹쳐 ‘둘이 연결됐다’를 바로 보여 준다. 문구도 결과를 먼저 말한다.
// 알림 종류를 아직 안 골랐으면 ‘다음’ → P-11, 아니면 ‘홈으로 가기’(A-06 권장을 아직 안 물었으면 먼저)
export function P10Joined() {
  const nav = useNavigate();
  const d = useJoinData();
  const [ask] = useState(() => !pushAsked());
  if (!d.ready) return <QuestionSkeleton onBack={null} />;
  const starterId = d.ctx?.starter_id ?? null;
  return (
    <QuestionLayout
      hero={
        // 시작한 사람 먼저, 그 위에 나(설정 S-12d 요청 화면과 같은 겹침 규칙)
        <span className="hg-avatars hg-joined" aria-hidden="true">
          <PersonDot name={d.starterName} starter size="lg" userId={starterId} />
          <PersonDot name={d.me?.nickname ?? ''} starter={false} size="lg" userId={d.me?.id} />
        </span>
      }
      title={copy.joinedTitle(d.starterName)}
      help={d.waiting ? copy.joinedWaitHelp(d.starterName) : copy.joinedHelp}
      center
      primary={{ label: ask ? copy.next : copy.toHomeAfter }}
      onSubmit={() =>
        ask
          ? nav(joinPath('p-11'), { replace: true })
          : (clearJoinAfter(), void afterSetupPath().then((to) => nav(to, nextScreen())))
      }
    />
  );
}
