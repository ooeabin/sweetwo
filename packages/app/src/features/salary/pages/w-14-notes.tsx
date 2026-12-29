import { markNotePaid } from '@sweetwo/api';
import {
  formatMonthDay,
  todayKst,
  type SavingNoteRow,
} from '@sweetwo/core';
import {
  AddRow,
  BottomSheet,
  Button,
  EmptyState,
  ListRow,
  PageHeader,
  SkelRows,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { salaryPaths, savingPaths, togetherPaths } from '../paths';
import { useSavingItems } from '../saving';
import { SavingLoadError } from '../saving-parts';
import { refreshSaving, useSavingNotes, useTogetherRealtime } from '../together';

/** 메모 화면의 대상: 저금 하나(묶음 메모는 2026-11-30 없앰, ADR 0011) */
export function useNoteTarget(id: string) {
  const d = useSavingItems();
  if (!d.ready) return { ready: false as const, d };
  const i = d.byId(id);
  return {
    ready: true as const,
    d,
    found: !!i,
    name: i?.goal.name ?? '',
    canEdit: !!i?.canEdit,
    goalId: id,
    back: savingPaths.item(id),
    noteTo: (note: string) => togetherPaths.note(id, note),
  };
}

/**
 * W-14 사용할 곳 메모(20 v2.2, N7·F3): 저축·투자 이름 + 메모 줄(항목, 예상 금액, 날짜, 오른쪽 ‘냈어요’).
 * 2026-12-17 사용자 결정 ‘모은 금액 없애기’: ‘냈어요’는 **표시만** 한다(모은 금액에서 빼던 길은 없앰).
 * 날짜는 캘린더 금융 일정, D-7 알림(서버). “+ 메모 추가” → W-14a(고칠 수 있는 사람만)
 */
export function W14Notes() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const t = useNoteTarget(id);
  const notes = useSavingNotes({ goalId: id });
  const { masked } = useMask();
  const [paying, setPaying] = useState<SavingNoteRow | null>(null);
  const [busy, setBusy] = useState(false);
  useTogetherRealtime(t.d.ready ? t.d.space.id : null);
  const back = useBackOr(salaryPaths.checklist);
  if (!t.d.ready && t.d.failed) return <SavingLoadError onBack={back} onRetry={t.d.retry} />;
  if (!t.ready) return <LoadingFrame current="salary" sub="detail" />;
  if (!t.found) return <Navigate to={salaryPaths.checklist} replace />;
  const m = (v: number) => money(v, masked);
  // 2026-12-17 사용자 결정 ‘모은 금액 없애기’: ‘냈어요’는 메모를 냈다고 표시만 한다(뺄 금액이 없다)
  const pay = async (n: SavingNoteRow) => {
    if (busy) return;
    setBusy(true);
    try {
      await markNotePaid(n.id);
      track('saving_note_paid', { has_due: !!n.due_on, subtracted: false });
      await refreshSaving(qc);
      toast(copy.notePaidToast(n.name));
      setPaying(null);
    } catch {
      toast(copy.failed);
    } finally {
      setBusy(false);
    }
  };
  const list = notes.data ?? [];
  const emptyShown = !notes.isLoading && !(notes.isError && !notes.data) && !list.length;
  const today = todayKst();
  const body = (
    <div key="l" className="hg-stack">
      <PageHeader
        title={copy.notesTitle(t.name)}
        backLabel={copy.back}
        backTo={t.name}
        onBack={back}
      />
      {notes.isLoading ? (
        <SkelRows
          rows={[
            [120, 72],
            [96, 72],
          ]}
        />
      ) : notes.isError && !notes.data ? (
        <section className="hg-card hg-card--fill hg-stack" role="status">
          <p className="hg-card__meta">{copy.loadFailed}</p>
          <button
            type="button"
            className="hg-btn hg-btn--link"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => void notes.refetch()}
          >
            {copy.retry}
          </button>
        </section>
      ) : list.length ? (
        <div className="hg-list">
          {list.map((n) => (
            // 오른쪽 ‘냈어요’는 줄 안쪽 여백만큼 띄우고 줄지 않게(카드 밖으로 넘치지 않음, 2026-11-14)
            <div
              key={n.id}
              className="hg-row"
              style={{ gap: 'var(--space-2)', paddingRight: 'var(--space-4)' }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <ListRow
                  label={n.name}
                  sub={[
                    // 날짜가 지났는데 안 낸 메모는 “12월 3일이 지났어요”(사라지지 않음, 2026-11-14)
                    n.due_on
                      ? !n.paid && n.due_on < today
                        ? copy.noteOverdue(formatMonthDay(n.due_on))
                        : formatMonthDay(n.due_on)
                      : null,
                    n.amount !== null ? m(n.amount) : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  onClick={t.canEdit && !n.paid ? () => nav(t.noteTo(n.id)) : undefined}
                  value={n.paid ? copy.notePaidDone : undefined}
                />
              </div>
              {!n.paid && t.canEdit && (
                <span style={{ flex: 'none' }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={copy.notePaidLabel(n.name)}
                    onClick={() => setPaying(n)}
                  >
                    {copy.notePaid}
                  </Button>
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        // 빈 상태: 화면 전체가 비어 “메모 추가”는 아래 고정 주 버튼(2026-11-26 ‘빈 상태 A안’, 예전 2026-11-23 문구 바로 아래 AddRow)
        <EmptyState
          list
          page
          actionPlacement="bottom"
          title={copy.notesEmpty}
          action={
            t.canEdit ? (
              <Button variant="primary" block onClick={() => nav(t.noteTo('new'))}>
                {copy.noteAdd}
              </Button>
            ) : undefined
          }
        />
      )}
      {t.canEdit && !emptyShown && (
        <AddRow label={copy.noteAdd} block onClick={() => nav(t.noteTo('new'))} />
      )}
      {/* 2026-12-17: ‘냈어요’는 표시만 — 확인 시트 하나 */}
      {paying && (
        <BottomSheet
          title={copy.notePayMarkQ(paying.name)}
          onClose={() => setPaying(null)}
          actions={
            <div className="hg-row" style={{ gap: 'var(--space-2)' }}>
              <Button block variant="secondary" onClick={() => setPaying(null)}>
                {copy.notePayKeep}
              </Button>
              <Button block variant="primary" loading={busy} onClick={() => void pay(paying)}>
                {copy.notePaidMark}
              </Button>
            </div>
          }
        />
      )}
    </div>
  );
  return <MainFrame sub="detail" current="salary" columns={[body]} />;
}
