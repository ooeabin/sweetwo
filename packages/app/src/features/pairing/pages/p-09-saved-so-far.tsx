import { fetchJoinSavingOffer, qk, startJoinSaving } from '@sweetwo/api';
import { amountBand, quickChips } from '@sweetwo/core';
import { AmountInput, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { pushAsked } from '../../../shared/push-ask';
import { toast } from '../../../shared/toast';
import { afterSetupPath } from '../../auth';
import { nextScreen } from '../../frame';
import { copy } from '../copy';
import { useJoinData } from '../data';
import { joinPath } from '../join-step';
import { clearJoinAfter } from '../join-after';

// P-09 합류 때 모은 금액(18 ‘P-09 v3’, 2026-11-30 ADR 0011): 합류를 마친 뒤 한 번(2026-12-11부터 P-10 축하는 없음). 상대가 만든 첫 공동 저금
// (주인 ‘같이’, 끝내지 않음)이 있을 때만(서버 join_saving_offer, 없으면 바로 다음 화면).
// “지금까지 모은 금액” 한 칸 → ‘더하기’ = 그 저금 모은 금액에 ‘합류할 때 모은 금액’으로 더함(join_saving_start).
// ‘나중에 할게요’ = 아무것도 더하지 않음
export function P09SavedSoFar() {
  const nav = useNavigate();
  // 알림을 아직 안 물은 모바일 앱이면 P-11을 거친다(예전에는 P-10이 이 판단을 했다)
  const [ask] = useState(() => !pushAsked());
  const qc = useQueryClient();
  const d = useJoinData();
  const offer = useQuery({ queryKey: qk.joinSavingOffer, queryFn: fetchJoinSavingOffer });
  const [amount, setAmount] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  // 2026-12-11 사용자 결정 “초대 받은 계정은 홈으로 이동 전에 ‘~님과 연결됐어요!’ 화면 제거”:
  // 축하 자리(P-10)는 **초대한 사람(O-70)만** 본다. 합류한 사람은 바로 다음으로 넘어간다
  // (아직 알림을 안 물었으면 P-11, 물었으면 홈. A-06 권장은 afterSetupPath가 챙긴다)
  const toNext = () => {
    if (ask) return nav(joinPath('p-11'), { replace: true });
    clearJoinAfter();
    void afterSetupPath().then((to) => nav(to, nextScreen()));
  };
  if (!d.ready || offer.isPending)
    return <QuestionSkeleton onBack={null} title={copy.savedTitle} />;
  // 못 불러왔거나 묶을 곳이 없으면 이 화면 없이 축하로
  if (offer.isError || !offer.data) return <Navigate to={joinPath('p-11')} replace />;
  const o = offer.data;
  const valid = amount !== null && amount > 0;
  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await startJoinSaving(amount);
      track('join_saved_answered', {
        entered: true,
        amount_band: amountBand(amount),
        new_bundle: false,
      });
      void qc.invalidateQueries({ queryKey: qk.goals });
      void qc.invalidateQueries({ queryKey: qk.goalSaved });
      toNext();
    } catch {
      setSaving(false);
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void submit() });
    }
  };
  return (
    <QuestionLayout
      title={copy.savedTitle}
      help={copy.savedHelp(d.starterName, o.name)}
      note={copy.savedNote}
      primary={{ label: copy.savedStart, disabled: !valid, loading: saving }}
      onSubmit={() => void submit()}
      later={{
        label: copy.later,
        onClick: () => {
          track('join_saved_answered', { entered: false, amount_band: null, new_bundle: false });
          toNext();
        },
      }}
    >
      <AmountInput
        label={copy.savedLabel}
        value={amount}
        onChange={setAmount}
        quick={quickChips.small.slice(1)}
        embedded
      />
    </QuestionLayout>
  );
}
