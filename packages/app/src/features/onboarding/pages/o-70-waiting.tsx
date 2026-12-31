import { createInvite } from '@sweetwo/api';
import { AuthLayout, Button, QuestionLayout, WaitLetter } from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHardwareBack } from '../../auth';
import { useNotiRealtime } from '../../notifications';
import { nextScreen } from '../../frame';
import { InviteCard, pairingCopy } from '../../pairing';
import { PersonDot } from '../../../shared/person';
import { spaceQuery } from '../../../shared/space-query';
import { InviteButtons, InviteCodeLine, inviteActions } from '../../../shared/invite-share';
import { copy } from '../copy';
import { useMe, usePartner } from '../data';

/** 온보딩을 마친 사람이 상대를 기다리는 자리(ADR 0013 결정 1) */
export const WAITING_PATH = '/onboarding/o-70';

/** 알림 Realtime을 못 받을 때(웹소켓 막힘 등)를 위한 공간 다시 읽기 간격 */
const WAIT_POLL_MS = 30_000;

/**
 * 합류한 순간 보여 주는 ‘연결됐어요’ 자리(2026-12-11 사용자 제보 “기다리는 화면에서 홈 넘어갈 때
 * 너무 갑자기 넘어가는 느낌이 있음, ~님 입장 완료! 하면서 잠시 보여 주고 홈 가는 거 어때”).
 * **초대한 사람만 본다**(같은 날 사용자 결정 “초대 받은 계정은 이 화면 제거, 초대한 계정만”):
 * 합류한 사람은 자기 흐름 안에서 이미 여러 화면을 지나왔고, 기다린 쪽에게만 알려 줄 일이다.
 * **스스로 넘어가지 않는다**(같은 결정 “자동 전환이 아니라 하단 버튼을 클릭해야”): 기다리던 사람이
 * 화면을 보고 있지 않을 수 있어, 눌러서 넘어가야 소식을 놓치지 않는다
 */
const joinedOf = (s: { couple_state?: string | null } | null | undefined) =>
  s?.couple_state === 'connected';

// O-70 합류 대기(17 ‘온보딩 ② v4’ 1번, 2026-12-07 ADR 0013): 앱은 둘이어야 시작한다.
// 온보딩을 마치면 홈이 아니라 이 화면으로 오고, 상대가 합류하는 순간(couple_state connected) 둘 다 홈으로 들어간다.
// 할 수 있는 것은 **초대 코드 보기·다시 보내기와 설정·내 정보뿐**(2026-12-07 사용자 결정 ‘둘러보기 없이 초대 코드만’):
// 대기 중에는 월급 계획 템플릿·확인 목록·자산을 만들지 않아 홈에 보여 줄 게 없다.
// 코드 상자·보내기 버튼은 O-07·S-12와 같은 공통(shared/invite-share).
export function O70Waiting() {
  const nav = useNavigate();
  const me = useMe();
  // 상대가 합류하는 순간 이 화면에서 홈으로 넘어가려면 앉아 있는 동안에도 공간을 다시 읽어야 한다.
  // 이 화면은 앱 틀(MainFrame) 밖이라 틀의 Realtime이 닿지 않는다(2026-12-11 사용자 질문
  // “A가 자동으로 홈으로 전환되게 되는거야? 어떻게??” — 예전에는 앱을 다시 켜거나 푸시를 눌러야 바뀌었다):
  // ① 내 알림 Realtime(‘합류했어요’가 오면 공간 캐시를 지움) ② 못 받을 때를 위한 30초 다시 읽기.
  useNotiRealtime(me.data?.id);
  const space = useQuery({
    ...spaceQuery,
    refetchInterval: (q) => (joinedOf(q.state.data) ? false : WAIT_POLL_MS),
  });
  const joined = joinedOf(space.data);
  const partner = usePartner(joined);
  // 합류를 알아챈 순간부터 잠깐 ‘연결됐어요’를 보여 주고 홈으로
  const [greet, setGreet] = useState(false);
  const invite = useQuery({
    queryKey: ['invite'],
    queryFn: createInvite,
    retry: false,
    enabled: !!space.data && !joined,
  });
  // 상대가 합류하는 순간 바로 홈으로 던지지 않고, 같은 자리에서 ‘연결됐어요’를 보여 준다(버튼으로 넘어감)
  useEffect(() => {
    if (joined) setGreet(true);
  }, [joined]);
  /**
   * ‘초대 미리보기’(2026-12-31 확정 시안): 파트너가 받을 초대(P-01)를 내 이름으로 그대로 보여 주는 **보기 전용** 자리.
   * 주소를 바꾸지 않는 같은 화면 안 상태라 화면 기록·분석이 생기지 않고, 수락·보내기·코드 사용·로그인도 없다.
   * 닫기와 기기 뒤로는 대기로. 보는 중에 상대가 합류하면 위 ‘연결됐어요’가 먼저 그려진다(greet가 이김)
   */
  const [preview, setPreview] = useState(false);
  useHardwareBack(() => setPreview(false), preview && !greet);
  if (greet) {
    const partnerName = partner.data?.nickname ?? space.data?.partner_nickname ?? '';
    return (
      <QuestionLayout
        // P-10과 같은 겹침 규칙: 시작한 사람(나) 먼저, 그 위에 합류한 사람
        hero={
          <span className="hg-avatars hg-joined" aria-hidden="true">
            <PersonDot name={me.data?.nickname ?? ''} starter size="lg" userId={me.data?.id} />
            <PersonDot
              name={partnerName}
              starter={false}
              size="lg"
              userId={partner.data?.id ?? null}
            />
          </span>
        }
        title={pairingCopy.joinedTitle(partnerName)}
        center
        primary={{ label: pairingCopy.toHomeAfter }}
        onSubmit={() => nav('/', nextScreen())}
      />
    );
  }
  if (preview)
    return (
      <InviteCard
        inviter={me.data?.nickname ?? ''}
        label={pairingCopy.previewLabel}
        primary={{ label: pairingCopy.previewClose, variant: 'secondary' }}
        onSubmit={() => setPreview(false)}
      />
    );
  const code = invite.data?.code;
  const act = inviteActions({
    code,
    entry: 'onboarding',
  });
  return (
    <AuthLayout
      // 2026-12-09 사용자 결정 ‘초대 흐름’ 2번: 점 셋을 빼고 **편지봉투**로 기다림을 보임
      // (보낸 초대가 상대에게 가 있다는 뜻, 아주 천천히 떠오름)
      media={<WaitLetter />}
      title={copy.waitTitle}
      // 2026-12-09 사용자 결정: 보조 줄 “초대 코드를 보내 주세요”를 빼고 그 자리에 코드 한 줄을 둔다
      actions={
        <>
          {!invite.isError && (
            <InviteButtons
              disabled={!code}
              onLink={() => void act.copyLink()}
              onShare={() => void act.share()}
            />
          )}
          {/* 2026-12-31 확정 시안: 보내기 버튼 아래 가운데 회색 글자 버튼 둘(사이 짧은 세로 구분선).
              ‘설정 보기’는 갇히는 사람이 없게 두는 출구(로그아웃·계정 삭제도 여기뿐, 2026-12-07 글자 버튼으로 낮춤) */}
          <div className="hg-linkpair">
            <button type="button" className="hg-btn hg-btn--link" onClick={() => setPreview(true)}>
              {copy.waitPreview}
            </button>
            <span className="hg-linkpair__sep" aria-hidden="true" />
            <button type="button" className="hg-btn hg-btn--link" onClick={() => nav('/settings')}>
              {copy.waitSettings}
            </button>
          </div>
        </>
      }
    >
      {/* 2026-12-09 사용자 결정 ‘초대 코드는 한 줄로’ + “보조 문구 자리에 코드 줄을”:
          6칸 코드 상자와 보조 문구를 빼고 제목 바로 아래 조용한 한 줄. 링크를 못 쓰는 사람
          (설치 뒤 iOS, 다른 기기, 말로 불러 주기)을 위한 보조 수단이라 코드 자체는 남겨 둔다.
          2026-12-31 확정 시안: 그 아래 공유 안내 문단은 뺌(설정 S-12·가입 동의에는 그대로) */}
      {!invite.isError && <InviteCodeLine code={code} onCopy={() => void act.copyCode()} />}
      {invite.isError && (
        <div className="hg-banner hg-banner--info" role="alert">
          <span>{copy.inviteFailed}</span>
          <Button
            variant="secondary"
            size="sm"
            loading={invite.isFetching}
            onClick={() => void invite.refetch()}
          >
            {copy.retry}
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
