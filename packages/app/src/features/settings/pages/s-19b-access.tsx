import { answerAccessRequest, fetchInquiries, qk } from '@sweetwo/api';
import { Badge, Button, PageHeader, SectionHeader, StickyBar } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { carryToast, toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { accessScopeNames, copy } from '../copy';

// S-19b 관리자 열람 동의(docs/spec/25-settings.md): “문의 #A-10234” / “동의하면 24시간만 봐요”,
// 볼 수 있어요(요청 범위 + “금액은 구간으로” 또는 원값이면 “금액이 그대로 보여요”), 보지 않아요(고정 칩),
// ‘동의해요’(24시간, 파트너에게 열람 알림) / ‘거절할게요’ → 내 문의.
export function S19bAccess() {
  const nav = useNavigate();
  // 바로 열렸을 때만 쓰는 자리라 문의 상세 id가 아닌 목록으로
  const goBack = useBackOr('/settings/help/inquiries');
  const { id } = useParams();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: qk.inquiries, queryFn: fetchInquiries });
  // 누른 답(true 허용, false 거절), 처리 중 표시
  const [busy, setBusy] = useState<boolean | null>(null);
  if (list.isLoading) return <LoadingFrame sub="settings" current={null} />;
  const q = (list.data ?? []).find((x) => x.access_request.some((a) => a.id === id));
  const r = q?.access_request.find((a) => a.id === id);
  if (!q || !r || r.status !== 'requested')
    return (
      <Navigate to={q ? `/settings/help/inquiries/${q.id}` : '/settings/help/inquiries'} replace />
    );
  const answer = async (accept: boolean) => {
    if (busy !== null) return;
    setBusy(accept);
    try {
      await answerAccessRequest(r.id, accept);
      await qc.invalidateQueries({ queryKey: qk.inquiries });
      if (!accept) carryToast(copy.accessDeclined);
      nav(`/settings/help/inquiries/${q.id}`, { replace: true });
    } catch {
      toast(copy.failed);
      setBusy(null);
    }
  };
  const body = (
    <div className="hg-stack">
      <PageHeader
        title={copy.inquiryNo(q.no)}
        backLabel={copy.back}
        onBack={goBack}
      />
      <div className="hg-page hg-stack">
        <p className="hg-text hg-text--strong">{copy.access24}</p>
        <section className="hg-stack" style={{ gap: 'var(--space-2)' }}>
          <SectionHeader title={copy.accessCan} />
          <ul className="hg-bullets hg-bullets--body">
            {accessScopeNames(r.scope).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="hg-q__help">{r.raw_amount ? copy.accessRaw : copy.accessRange}</p>
        </section>
        <section className="hg-stack" style={{ gap: 'var(--space-2)' }}>
          <SectionHeader title={copy.accessCannot} />
          <div className="hg-row" style={{ flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            {copy.accessNever.map((t) => (
              <Badge key={t} kind="temp">
                {t}
              </Badge>
            ))}
          </div>
        </section>
        {/* 2026-11-24 구역 5: 본문 중간 오렌지 채움 대신 아래 고정 주 버튼 + 그 위 보조 */}
        <StickyBar pair>
          <Button
            variant="secondary"
            block
            loading={busy === false}
            onClick={() => void answer(false)}
          >
            {copy.accessNo}
          </Button>
          <Button variant="primary" block loading={busy === true} onClick={() => void answer(true)}>
            {copy.accessYes}
          </Button>
        </StickyBar>
      </div>
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[body]} />;
}
