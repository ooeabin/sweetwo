import { createInvite } from '@sweetwo/api';
import { AuthLayout, Button, WaitLetter } from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotiRealtime } from '../../notifications';
import { spaceQuery } from '../../../shared/space-query';
import { InviteButtons, InviteCodeLine, inviteActions } from '../../../shared/invite-share';
import { copy } from '../copy';
import { useMe } from '../data';

/** 온보딩을 마친 사람이 상대를 기다리는 자리(ADR 0013 결정 1) */
export const WAITING_PATH = '/onboarding/o-70';

/** 알림 Realtime을 못 받을 때(웹소켓 막힘 등)를 위한 공간 다시 읽기 간격 */
const WAIT_POLL_MS = 30_000;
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
  const invite = useQuery({
    queryKey: ['invite'],
    queryFn: createInvite,
    retry: false,
    enabled: !!space.data && !joined,
  });
  // 상대가 합류하는 순간 홈으로(Realtime으로 공간이 다시 읽히면 여기로 들어옴)
  useEffect(() => {
    if (joined) nav('/', { replace: true });
  }, [joined, nav]);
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
          {/* 갇히는 사람이 없게 설정·내 정보로 나가는 길 하나는 둔다(로그아웃·계정 삭제도 여기뿐).
              2026-12-07 사용자 결정 “설정 보기는 필요 없지 않아?”: 상자 버튼을 없애고
              덜 중요한 동작이라 회색 글자 버튼으로 낮춤(DESIGN ‘버튼·색 정리’) */}
          <button
            type="button"
            className="hg-btn hg-btn--link"
            style={{ alignSelf: 'center' }}
            onClick={() => nav('/settings')}
          >
            {copy.waitSettings}
          </button>
        </>
      }
    >
      {/* 2026-12-09 사용자 결정 ‘초대 코드는 한 줄로’ + “보조 문구 자리에 코드 줄을”:
          6칸 코드 상자와 보조 문구를 빼고 제목 바로 아래 조용한 한 줄. 링크를 못 쓰는 사람
          (설치 뒤 iOS, 다른 기기, 말로 불러 주기)을 위한 보조 수단이라 코드 자체는 남겨 둔다 */}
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
