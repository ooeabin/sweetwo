import { addSavingNote, updateSavingNote } from '@sweetwo/api';
import { todayKst } from '@sweetwo/core';
import {
  DateField,
  FormAmount,
  FormScreen,
  FormSection,
  QuestionSkeleton,
  ShortText,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { useLeaveConfirm, useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { carryToast, toast } from '../../../shared/toast';
import { useFlowExit } from '../../../shared/flow-exit';
import { useBackOr } from '../../../shared/back-or';
import { copy } from '../copy';
import { useNoteTarget } from './w-14-notes';
import { useSavingNotes } from '../together';

/**
 * W-14a 쓸 곳 메모 추가·고치기(20 v2.2): 2026-11-24 한 화면 입력(FormScreen) 이름(Q5, 20자) + 예상 금액(Q3, 선택) + 날짜(Q4, 선택 “날짜 없이 입력할게요”).
 * 저장 = saving_note 넣기·고치기(고칠 수 있는 사람만, 열 권한). 고칠 때는 날짜 화면 아래 ‘메모 지우기’(2026-12-04 확인창)
 */
export function W14aNoteEdit() {
  const { id = '', note = 'new' } = useParams();
  // ‹는 온 곳으로. 바로 열렸으면(알림·딥링크) 아래 자리로(shared/back-or.ts)
  const goBack = useBackOr(listPath(id));
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit(listPath(id));
  const qc = useQueryClient();
  const t = useNoteTarget(id);
  const notes = useSavingNotes({ goalId: id });
  const old = notes.data?.find((n) => n.id === note);
  const [name, setName] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null | undefined>(undefined);
  const [date, setDate] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기와 입력하다 떠나기는 늘 확인창(shared/confirm.tsx)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeForeverBody, busy });
  const leaveAsk = useLeaveConfirm();
  if (!t.ready || notes.isLoading) return <QuestionSkeleton title={copy.noteNameQ} />;
  if (!t.found || !t.canEdit || (note !== 'new' && (!old || old.paid)))
    return <Navigate to={t.ready && t.found ? listPath(id) : '/salary'} replace />;
  const v = {
    name: name ?? old?.name ?? '',
    amount: amount === undefined ? (old?.amount ?? null) : amount,
    date: date === undefined ? (old?.due_on ?? null) : date,
  };
  const done = () => {
    void qc.invalidateQueries({ queryKey: ['saving_note'] });
    exit();
  };
  const save = async (o: { amount: number | null; date: string | null }) => {
    if (busy || !t.d.ready) return;
    setBusy(true);
    try {
      if (old)
        await updateSavingNote(old.id, { name: v.name.trim(), amount: o.amount, dueOn: o.date });
      else
        await addSavingNote({
          spaceId: t.d.space.id,
          goalId: t.goalId,
          name: v.name.trim(),
          amount: o.amount,
          dueOn: o.date,
        });
      track('saving_note_saved', { has_due: !!o.date, subtracted: false });
      carryToast(copy.noteSaved);
      done();
    } catch {
      toast(copy.saveFailed);
    } finally {
      setBusy(false);
    }
  };
  const err = v.date !== null && v.date < todayKst() && !old ? copy.notBeforeToday : undefined;
  // 입력한 게 있는지(‹로 나갈 때 묻는 기준)
  const dirty = name !== null || amount !== undefined || date !== undefined;
  const remove = () =>
    old &&
    void updateSavingNote(old.id, { deleted: true })
      .then(() => {
        carryToast(copy.noteDeleted);
        done();
      })
      .catch(() => toast(copy.failed));
  return (
    <FormScreen
      title={old ? copy.noteTitleEdit : copy.noteTitleNew}
      onBack={() => leaveAsk.tryLeave(dirty, goBack)}
      primary={{ label: copy.noteSave, disabled: !v.name.trim() || !!err, loading: busy }}
      onSubmit={() => void save({ amount: v.amount || null, date: v.date })}
    >
      <FormSection title={copy.noteNameQ}>
        <ShortText
          label={copy.noteNameQ}
          value={v.name}
          onChange={setName}
          max={20}
          placeholder={copy.noteNamePlaceholder}
          autoFocus={false}
        />
      </FormSection>
      <FormSection title={copy.noteAmountQ} aside={copy.noteOptional}>
        <FormAmount
          label={copy.noteAmountQ}
          sheetTitle={copy.noteAmountQ}
          value={v.amount}
          onChange={setAmount}
        />
      </FormSection>
      <FormSection
        title={copy.noteDateQ}
        aside={
          v.date ? (
            <button type="button" className="hg-btn hg-btn--link" onClick={() => setDate(null)}>
              {copy.noteNoDate}
            </button>
          ) : (
            copy.noteOptional
          )
        }
      >
        <DateField
          label={copy.noteDateQ}
          value={v.date}
          onChange={(x) => setDate(x)}
          today={todayKst()}
          minYear={Number(todayKst().slice(0, 4)) - 1}
          maxYear={Number(todayKst().slice(0, 4)) + 10}
          invalid={!!err}
          below={
            err ? (
              <p className="hg-help is-error" role="alert">
                {err}
              </p>
            ) : undefined
          }
        />
      </FormSection>
      {old && (
        <button
          type="button"
          className="hg-btn hg-btn--link hg-form__quick"
          onClick={() => removeAsk.ask(old.name, remove)}
        >
          {copy.noteDelete}
        </button>
      )}
      {removeAsk.modal}
      {leaveAsk.modal}
    </FormScreen>
  );
}

const listPath = (id: string) => `/salary/items/${id}/notes`;
