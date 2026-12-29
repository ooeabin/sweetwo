import {
  AuthCallError,
  fetchMe,
  invitePreview,
  joinSpace,
  qk,
  type JoinResult,
} from '@sweetwo/api';
import { isOnline } from '@sweetwo/api';
import {
  CodeCells,
  Illustration,
  QuestionLayout,
  QuestionSkeleton,
  Sentences,
  WaitLetter,
} from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { inviteCopy } from '../../../shared/invite-copy';
import { toast } from '../../../shared/toast';
import { paths, prefs, providerName, session, signOut } from '../../auth';
import { copy } from '../copy';
import { joinPath } from '../join-step';
import { P02aMoveRecords } from './p-02a-move-records';

type ErrorKey = keyof typeof copy.errors;

// 초대 코드 형식(P-01 코드 입력과 같음, DB 검사와 같은 규칙). 형식이 아니면 서버에 묻지 않고 바로 ‘잘못된 코드’(2026-11-10)
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
// 상태 그림(96px, Illustrations ‘나중 과제’). 그림 파일이 들어올 때까지 아무것도 그리지 않음(2026-11-15 3차 검토, 회색 빈 자리 숨김)
const StatusArt = ({ name }: { name: string }) => (
  <Illustration name={name} className="hg-auth__art" />
);

// P-01 합류 시작(A-07 초대 링크 진입). 로그인 전에도 초대한 사람을 보여 주고, 수락 버튼 → 로그인(P-02) 뒤 이어서.
// 2026-12-09 사용자 결정 ‘초대 흐름’: 제목은 파트너가 보낸 편지 한 문장(고정 문구), 보조 줄이 누가 보냈는지,
// 버튼은 수락 하나뿐(거절 버튼을 두지 않는다 — 받은 사람은 그냥 닫으면 된다).
// 혼자 시작한 기록이 있으면(A-07 6번) “이미 시작한 기록이 있어요” + 합류하기 / 취소 → P-02a 옮기기.
export function P01JoinStart() {
  const { code: rawCode = '' } = useParams();
  const code = rawCode.toUpperCase();
  const wellFormed = CODE.test(code);
  const [params] = useSearchParams();
  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();
  // 코드 직접 입력(P-01 코드 입력)에서 왔으면 'code', 링크면 'link'(32 invite_accepted channel)
  const typed = (loc.state as { typed?: boolean } | null)?.typed === true;
  // 다시 시도는 1번만(2026-11-11 S3-21, 7초 동안 뼈대만 보이던 것)
  const preview = useQuery({
    queryKey: ['invite-preview', code],
    queryFn: () => invitePreview(code),
    enabled: wellFormed,
    retry: 1,
  });
  // 로그인 여부는 열 때마다 새로(2026-11-14 R2: 로그인 전에 담아 둔 false가 남아, 가입하고 돌아온 ?go=1이 A-02로 다시 튀었음)
  const signedIn = useQuery({
    queryKey: ['session-has'],
    queryFn: () => session.has(),
    staleTime: 0,
    gcTime: 0,
  });
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, enabled: signedIn.data === true });
  const [result, setResult] = useState<JoinResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  // ?go=1 자동 합류가 실패하면(망 오류 등) 지나가는 자리를 멈추고 이 화면을 보여 준다(다시 누를 수 있게)
  const [autoFailed, setAutoFailed] = useState(false);

  const afterJoin = async (r: JoinResult) => {
    if (r === 'joined' || r === 'resume') {
      if (r === 'joined')
        track('invite_accepted', { hours_since_sent: null, channel: typed ? 'code' : 'link' });
      prefs.setPendingInvite(null);
      await qc.invalidateQueries({ queryKey: qk.joinContext });
      const fresh = await me.refetch();
      nav(joinPath((fresh.data?.onboarding_step ?? 'P-03').toLowerCase()), { replace: true });
      return;
    }
    setMoving(false);
    // 막힌 코드(만료, 잘못됨, 공간 가득 등)는 다시 열어도 이어 가지 않음
    if (r !== 'has_records') prefs.setPendingInvite(null);
    setResult(r);
  };
  const join = async () => {
    if (busy) return;
    if (!signedIn.data || !me.data) {
      prefs.setReturnTo(`/i/${code}?go=1`); // 로그인, 가입이 끝나면 여기로 돌아와 바로 합류
      prefs.setPendingInvite(code); // 가입 도중 앱을 닫았다 열어도 합류로(R2)
      nav(paths.login, {
        state: { fromStart: true, entry: 'invite', inviter: preview.data?.inviter },
      });
      return;
    }
    setBusy(true);
    try {
      await afterJoin(await joinSpace(code));
    } catch {
      setAutoFailed(true);
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void join() });
    } finally {
      setBusy(false);
    }
  };

  // ?go=1이면 한 번 바로 합류: 로그인하고 돌아온 길, 또는 O-01 첫 실행 시트에서 이미 ‘합류하기’를 누른 길
  // (2026-11-13 실구동: 시트 뒤 P-01에서 합류를 한 번 더 눌러야 했음). 로그인 전이면 초대가 유효할 때만 바로 A-02로,
  // 주소에서 go를 빼 두어 A-02에서 뒤로 오면 P-01이 보임(다시 넘어가지 않음)
  const auto = useRef(false);
  useEffect(() => {
    // 이 화면을 연 뒤 새로 확인한 로그인 여부로만(옛 값으로 A-02에 보내지 않음, R2)
    if (
      auto.current ||
      params.get('go') !== '1' ||
      !signedIn.isFetchedAfterMount ||
      signedIn.isFetching
    )
      return;
    if (signedIn.data ? !me.data : preview.data?.status !== 'ok') return;
    auto.current = true;
    if (!signedIn.data) nav(`/i/${code}`, { replace: true });
    void join();
  }, [me.data, signedIn.data, signedIn.isFetchedAfterMount, signedIn.isFetching, preview.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if ((wellFormed && preview.isLoading) || signedIn.isLoading || (signedIn.data && me.isLoading))
    // instant: 초대를 처음 여는 길이라 늘 서버를 한 번 다녀온다(2026-12-11, join-route와 같은 이유)
    return <QuestionSkeleton instant />;
  const p = preview.data;
  /**
   * `?go=1`로 돌아온 길은 **지나가는 자리**다(로그인·가입을 마치고 돌아와 바로 합류하거나,
   * 첫 실행 시트에서 이미 ‘합류하기’를 누른 길). 2026-12-11 사용자 제보
   * “로그인하고 애칭 입력 화면으로 넘어갈 때 중간에 다른 화면이 하나 뜨는 것 같아”:
   * 이미 수락한 초대 카드를 다시 그려 놓고 합류 요청이 끝나기를 기다리고 있었다.
   * 그동안은 화면을 보여 주지 않고 뼈대로 지나간다(막힌 코드·실패는 아래에서 그대로 보여 준다)
   */
  if (
    params.get('go') === '1' &&
    !result &&
    !autoFailed &&
    (signedIn.data || p?.status === 'ok') &&
    !(wellFormed && preview.isError)
  )
    return <QuestionSkeleton instant />;
  const blocked: ErrorKey | null = !wellFormed
    ? 'invalid'
    : result && result in copy.errors
      ? (result as ErrorKey)
      : p && p.status !== 'ok'
        ? (p.status as ErrorKey)
        : null;
  const loggedIn = !!signedIn.data;
  const goHome = () => nav('/', { replace: true });

  // 초대 정보를 못 불러옴(13 공통 상태 6·7번): 정상인 척 ‘합류하기’를 보이지 않음(2026-11-10 S1-07)
  if (wellFormed && preview.isError && !blocked) {
    const off =
      !isOnline() || (preview.error instanceof AuthCallError && preview.error.code === 'network');
    return (
      <QuestionLayout
        hero={<StatusArt name={off ? 'status-offline' : 'status-error'} />}
        title={off ? copy.offlineTitle : copy.errorTitle}
        help={off ? copy.offlineHelp : undefined}
        primary={{ label: copy.retry }}
        secondary={loggedIn ? undefined : { label: copy.toStart, onClick: () => nav(paths.login) }}
        onSubmit={() => void preview.refetch()}
      />
    );
  }

  if (result === 'has_records' && moving)
    return (
      <P02aMoveRecords
        code={code}
        onDone={(r) => void afterJoin(r)}
        onCancel={() => setMoving(false)}
      />
    );
  if (result === 'has_records') {
    return (
      // 2026-11-11 S3-15: 다른 상태 화면처럼 96px 그림 자리 + 가운데
      <QuestionLayout
        hero={<StatusArt name="status-has-records" />}
        title={copy.hasRecords}
        help={copy.hasRecordsHelp}
        center
        primary={{ label: copy.join }}
        secondary={{ label: copy.cancel, onClick: () => nav('/', { replace: true }) }}
        onSubmit={() => setMoving(true)}
      />
    );
  }

  // 합류 불가(15 A-07 7번, 2026-11-10 S1-06): 제목 = 예외 문구, 위에 상태 그림 자리. 막다른 화면 없이
  // ‘코드 다시 입력하기’(P-01 코드 입력) + 로그인 전 ‘처음으로’(A-02), 로그인됨 ‘홈으로 가기’(2026-11-11 D4).
  // 내 코드는 제목 밑 보조 한 줄. 잘못된 코드는 형식 안내만.
  if (blocked) {
    const connected = blocked === 'already_connected';
    const ownCode = blocked === 'own_code';
    let help: string | undefined;
    if (ownCode) help = `${copy.codeLabel} ${code}`;
    if (blocked === 'invalid') help = /[01IO]/i.test(code) ? copy.codeConfusable : copy.codeRule;

    return (
      <QuestionLayout
        hero={<StatusArt name="status-invite-blocked" />}
        title={copy.errors[blocked]}
        help={help}
        center
        // 이미 다른 파트너와 연결됨은 코드를 다시 넣어도 소용없어서 ‘홈으로 가기’ 하나(2026-11-25 구역 6, 15 A-07 7번 예외)
        primary={{ label: connected ? copy.toHome : copy.reenterCode }}
        secondary={
          connected
            ? undefined
            : loggedIn
              ? { label: copy.toHome, onClick: goHome }
              : { label: copy.toStart, onClick: () => nav(paths.login) }
        }
        onSubmit={() =>
          connected
            ? goHome()
            : nav(paths.joinCode, { state: { from: loggedIn ? '/' : paths.login } })
        }
      >
        {!ownCode && blocked !== 'invalid' && (
          <p className="hg-invite-code hg-invite-code--static">
            <span className="hg-sr">{`${copy.codeLabel} ${code.split('').join(' ')}`}</span>
            <CodeCells value={code} />
          </p>
        )}
      </QuestionLayout>
    );
  }

  // 2026-11-03 질문 화면 틀: 제목 위, 코드는 바로 아래 회색 상자(O-07과 같은 모양).
  // 2026-11-10 그림 + 제목 + 코드 상자 + 안내를 가운데 정렬(다른 상태 화면과 같게)
  return (
    <QuestionLayout
      // 2026-12-11 사용자 결정 ‘편지 컨셉 버리고 O-70과 같은 구도로’: 종이·손글씨·서명을 빼고
      // 합류 대기(O-70)와 같은 96px 편지봉투 + 제목 + 조용한 보조 한 줄 + 아래 버튼 하나로 맞춘다
      // (보낸 쪽과 받는 쪽이 같은 그림을 보게 되고, 비어 보이던 화면도 그림이 채운다)
      hero={<WaitLetter />}
      title={copy.invitedLetter}
      help={copy.invitedFrom(p?.inviter ?? '')}
      center
      primary={{ label: copy.joinYes, loading: busy }}
      onSubmit={() => void join()}
    >
      {/* 2026-12-09 사용자 결정 ‘초대 코드는 한 줄로’: 받은 사람 화면에서는 코드 6칸을 보이지 않는다
          (링크로 들어왔으면 코드는 이미 주소에 있고, 화면이 할 일은 편지와 수락 하나뿐).
          막힌 초대·합류 불가 화면에서는 어떤 코드가 막혔는지 알아야 해서 그대로 보인다(위) */}
      <p className="hg-help">
        <Sentences>{inviteCopy.sharing}</Sentences>
      </p>
      {signedIn.data && me.data && (
        <p className="hg-help">
          {copy.joinAs(providerName[me.data.provider])}{' '}
          <button
            type="button"
            className="hg-btn hg-btn--link"
            onClick={() => {
              // 다른 계정: 이 기기 데이터(캐시, 최근 사용, PIN)를 지운 뒤 돌아올 자리를 기억(로그아웃이 돌아갈 화면을 비우므로 뒤에)
              void signOut({ accountChange: true }).finally(() => {
                prefs.setReturnTo(`/i/${code}?go=1`);
                nav(paths.login);
              });
            }}
          >
            {copy.otherAccount}
          </button>
        </p>
      )}
    </QuestionLayout>
  );
}
