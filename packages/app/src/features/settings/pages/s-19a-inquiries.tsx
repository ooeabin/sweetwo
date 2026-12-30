import {
  addInquiryMessage,
  fetchInquiries,
  fetchMe,
  qk,
  stopAccess,
  type Inquiry,
} from '@sweetwo/api';
import { formatSlashDow, todayKst } from '@sweetwo/core';
import { Badge, Button, EmptyState, ListRow, PageHeader, StickyBar } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { accessScopeNames, copy } from '../copy';
import { InquiryText } from './s-19a-inquiry';

const day = (s: string) => formatSlashDow(todayKst(new Date(s)));
const hoursLeft = (until: string | null) =>
  until ? Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 3_600_000)) : 0;
const scopeText = (s: string[]) => accessScopeNames(s).join(', ');

// S-19a 내 문의: 목록(번호, 분류, 상태, 날짜) → 상세(대화, 덧붙이기). 열람 요청이 오면 상세 위 “문의를 확인하려면
// 동의가 필요해요” → S-19b, 동의한 동안 “운영자가 확인하고 있어요 / 월 수입·지출 화면 / 23시간 남았어요” + ‘지금 그만 보게 하기’.
export function S19aInquiries() {
  const nav = useNavigate();
  const goBack = useBackOr('/settings/help');
  // 상세 ‹는 목록으로(바로 열렸으면 목록)
  const backToList = useBackOr('/settings/help/inquiries');
  const { id } = useParams();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: qk.inquiries, queryFn: fetchInquiries });
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  // 대화의 내 쪽 이름 = 내 닉네임(2026-12-01 사용자 결정), 없으면 ‘나’
  const myName = me.data?.nickname || copy.me2;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'stop' | 'reply' | null>(null);
  if (list.isLoading) return <LoadingFrame sub="settings" current={null} />;
  const rows = list.data ?? [];
  const q: Inquiry | undefined = id ? rows.find((r) => r.id === id) : undefined;

  // 성공하면 true(2026-11-06 실패해도 답장 칸이 비워지던 것 고침)
  const run = async (key: 'stop' | 'reply', f: () => Promise<unknown>, done: string) => {
    if (busy) return false;
    setBusy(key);
    try {
      await f();
      await qc.invalidateQueries({ queryKey: qk.inquiries });
      toast(done);
      return true;
    } catch {
      toast(copy.failed);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const listBody = (
    <div className="hg-stack">
      <PageHeader
        title={copy.myInquiries}
        backLabel={copy.back}
        backTo={copy.help}
        onBack={goBack}
      />
      <div className="hg-page hg-stack">
        {rows.length === 0 ? (
          // 2026-11-24 구역 5: ‘문의하기’는 빈 화면 가운데 오렌지 채움 대신 아래 고정 주 버튼(StickyBar)
          <EmptyState list title={copy.noInquiries} />
        ) : (
          <div className="hg-list">
            {rows.map((r) => (
              <ListRow
                key={r.id}
                label={
                  <>
                    {copy.inquiryNo(r.no)}{' '}
                    <Badge kind={r.status === 'done' ? 'done' : 'temp'}>
                      {copy.inquiryStatus[r.status]}
                    </Badge>
                  </>
                }
                sub={`${copy.categories[r.category]}, ${day(r.created_at)}`}
                onClick={() => nav(`/settings/help/inquiries/${r.id}`)}
              />
            ))}
          </div>
        )}
        <StickyBar>
          <Button variant="primary" block onClick={() => nav('/settings/help/inquiry')}>
            {copy.contact}
          </Button>
        </StickyBar>
      </div>
    </div>
  );
  if (!q) return <MainFrame sub="settings" current={null} columns={[listBody]} />;

  const asking = q.access_request.find((a) => a.status === 'requested');
  const on = q.access_request.find((a) => a.status === 'approved');
  const closed =
    q.status === 'done' && !!q.done_at && Date.parse(q.done_at) < Date.now() - 7 * 86_400_000;
  const msgs = [...q.inquiry_message].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const detail = (
    <div className="hg-stack">
      <PageHeader
        title={copy.inquiryNo(q.no)}
        backLabel={copy.back}
        backTo={copy.myInquiries}
        onBack={backToList}
      />
      {on && (
        <div className="hg-card hg-stack" style={{ gap: 'var(--space-2)' }} role="status">
          <strong className="hg-text hg-text--strong">{copy.accessOn}</strong>
          <span>{scopeText(on.scope)}</span>
          <span className="hg-q__help">{copy.accessLeft(hoursLeft(on.expires_at))}</span>
          <div className="hg-row">
            <Button
              variant="secondary"
              size="sm"
              loading={busy === 'stop'}
              onClick={() => void run('stop', () => stopAccess(on.id), copy.accessStopped)}
            >
              {copy.accessStop}
            </Button>
          </div>
        </div>
      )}
      {asking && (
        <div className="hg-banner hg-banner--info" role="status">
          <span>{copy.accessAsk}</span>
          <Button size="sm" onClick={() => nav(`/settings/help/access/${asking.id}`)}>
            {copy.accessSee}
          </Button>
        </div>
      )}
      <p className="hg-q__help">
        {copy.categories[q.category]}, {copy.inquiryStatus[q.status]}
      </p>
      <ol
        className="hg-stack"
        style={{ gap: 'var(--space-4)', listStyle: 'none', padding: 0, margin: 0 }}
      >
        {msgs.map((m) => (
          <li key={m.id} className="hg-card hg-stack" style={{ gap: 'var(--space-1)' }}>
            <span className="hg-q__help">
              {m.author === 'user' ? myName : copy.agent}, {day(m.created_at)}
            </span>
            <span style={{ whiteSpace: 'pre-wrap' }}>{m.body}</span>
          </li>
        ))}
      </ol>
      {closed ? (
        <p className="hg-q__help">{copy.closedNote}</p>
      ) : (
        <form
          className="hg-stack"
          style={{ gap: 'var(--space-3)' }}
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t) return;
            void run('reply', () => addInquiryMessage(q.id, t), copy.replySent).then(
              (ok) => ok && setText(''),
            );
          }}
        >
          <InquiryText label={copy.replyLabel} value={text} onChange={setText} />
          <div className="hg-row">
            <Button
              variant="secondary"
              type="submit"
              disabled={!text.trim()}
              loading={busy === 'reply'}
            >
              {copy.reply}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[detail]} />;
}
