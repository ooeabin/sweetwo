import { fetchAssets, qk, requestAccountDeletion } from '@sweetwo/api';
import { formatMonthDay } from '@sweetwo/core';
import { FormScreen, FormSection, Modal } from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { paths, providerName, reauthenticate, signOut } from '../../auth';
import { LoadingFrame } from '../../frame';
import { copy } from '../copy';
import { useSettingsData } from '../data';
import { exportedRecently } from '../unlink';

// 분석 couple_state 값(32 공통 속성)
const COUPLE_STATE = {
  not_joined: 'unjoined',
  connected: 'linked',
  unlink_pending: 'unlink_pending',
  solo: 'solo',
} as const;

// S-18b 계정 삭제 확인(docs/spec/25-settings.md, 31 3-2): 삭제 대상(우리 둘 상태별), ‘데이터 내보내기’,
// “카카오로 확인하고 삭제” → 확인 Modal(‘계정을 삭제할게요’, 13 15번) → 가입 소셜로 다시 로그인(10분 안이면 생략) → 돌아오면(?go=1) 삭제 요청 →
// 바로 로그아웃, A-02에 “계정 삭제 요청을 받았어요. 11월 17일까지 다시 로그인하면 취소할 수 있어요”.
// 구독 해지 안내는 구독과 함께.
export function S18bDelete() {
  const nav = useNavigate();
  const goBack = useBackOr('/settings/data');
  const [params, setParams] = useSearchParams();
  const d = useSettingsData();
  const assets = useQuery({ queryKey: qk.assets, queryFn: fetchAssets });
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const auto = useRef(false);

  const go = async () => {
    setBusy(true);
    try {
      const r = await requestAccountDeletion();
      if (r === 'reauth') {
        const w = await reauthenticate('/settings/data/delete?go=1');
        if (w.wait) nav(w.wait);
        return;
      }
      // 분석 account_delete_requested(32 4-7, 2026-11-12 QA 11구간 S11-06). 로그아웃(기기 값 지움) 전에
      const st = d.space?.couple_state;
      track('account_delete_requested', {
        couple_state: st ? COUPLE_STATE[st] : 'unjoined',
        exported_before: exportedRecently(),
      });
      // 기기 로컬 데이터는 요청 즉시 삭제(31 3-2): 캐시, 최근 사용 방법, 이 기기 PIN까지
      await signOut({ accountChange: true });
      nav(paths.login, {
        replace: true,
        state: { notice: copy.deletedNotice(formatMonthDay(r.until)) },
      });
    } catch {
      toast(copy.failed);
      setBusy(false);
      setAsk(false);
    }
  };

  // 다시 로그인하고 돌아오면 이어서 삭제
  useEffect(() => {
    if (params.get('go') !== '1' || auto.current || d.loading) return;
    auto.current = true;
    setParams({}, { replace: true });
    void go();
  }, [d.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (d.loading || !d.me || !d.c || !d.space || assets.isLoading)
    return <LoadingFrame sub="settings" current={null} />;
  const { me, space } = d;
  const n = (assets.data ?? []).filter(
    (a) => a.owner === 'person' && a.owner_user_id === me.id,
  ).length;
  const joined = space.couple_state === 'connected' || space.couple_state === 'unlink_pending';
  // 내 명의 항목이 0개면 그 줄은 숨김(“0개는 지워져요” 방지, 2026-11-25 구역 7)
  const lines = [
    ...(n > 0 ? [copy.deleteMine(n)] : []),
    joined ? copy.deleteSharedGone : copy.deleteWholeSpace,
    copy.deleteRestore,
  ];
  const provider = me.provider ? providerName[me.provider] : '';

  // 2026-12-30 승인 시안: 한 화면 입력(FormScreen 머리 ‹ + “계정 삭제”, 묶음 “계정을 삭제하면” + 목록),
  // 아래 버튼 둘은 연결 해제 안내(S-12a)와 같게 ‘데이터 내보내기’(보조) + 빨간 삭제(예전엔 보조 버튼이 목록 위에 혼자 떠 있었음)
  return (
    <FormScreen
      title={copy.deleteAccount}
      // 확인 대화상자가 열려 있으면 Esc는 대화상자만 닫음(FormScreen이 aria-modal을 보고 거름)
      onBack={goBack}
      primary={{ label: copy.deleteWith(provider), variant: 'danger', disabled: busy }}
      // 내보내고 나면 이 화면으로 돌아옴(25 S-18 5번, 2026-11-12 QA 11구간 D3). 다시 로그인을 거쳐도 남게 주소에
      later={{
        secondary: true,
        label: copy.exportFirst,
        onClick: () => nav('/settings/data/export?from=delete'),
      }}
      onSubmit={() => setAsk(true)}
    >
      <FormSection title={copy.deleteSection}>
        <ul className="hg-bullets hg-bullets--body">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </FormSection>
      {ask && (
        <Modal
          title={copy.deleteQ}
          body={copy.deleteRestore}
          confirmLabel={copy.deleteConfirm}
          cancelLabel={copy.cancel}
          busy={busy}
          onConfirm={() => void go()}
          onCancel={() => setAsk(false)}
        />
      )}
    </FormScreen>
  );
}
