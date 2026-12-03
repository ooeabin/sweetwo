import { qk, setChecklistDone } from '@sweetwo/api';
import { formatDateFull, partnerLabel } from '@sweetwo/core';
import { Button, PageHeader, SectionHeader, StickyBar } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LoadingFrame, MainFrame } from '../../frame';
import { useBackOr } from '../../../shared/back-or';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';
import { LoadFailed } from '../load-failed';
import { CHECKLIST, guidesPath, useChecklist } from '../guides';

// S-02 체크리스트 항목(25 S-02): 제목·설명(3줄 이내), 해야 할 일 단계, 출처(공식 사이트)·확인일, 완료자 표시, 관련 기능 링크.
// 이번 달 할 일에서 열면(?from=todo) “완료했어요”. 완료는 두 사람 공유.
export function S02ChecklistItem() {
  const { key = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const d = useSettingsData();
  const ck = useChecklist(d.space);
  const [saving, setSaving] = useState<boolean | null>(null);
  const fromTodo = params.get('from') === 'todo';
  const back = useBackOr(fromTodo ? '/' : guidesPath);
  const item = CHECKLIST.flatMap((s) => s.items).find((i) => i.key === key);
  if (!item) return <Navigate to={guidesPath} replace />;
  if (d.failed || ck.failed)
    return (
      <LoadFailed
        onRetry={() => {
          d.retry();
          ck.retry();
        }}
      />
    );
  if (d.loading || ck.loading || !d.c) return <LoadingFrame sub="settings" current={null} />;
  const done = ck.doneOf(key);
  const who = done
    ? done.done_by === d.me?.id
      ? d.c.myName
      : partnerLabel(d.c.partnerName)
    : null;
  const toggle = async (v: boolean) => {
    if (saving !== null) return;
    setSaving(v);
    try {
      await setChecklistDone(key, v);
      await qc.invalidateQueries({ queryKey: qk.checklistDone });
      if (v && fromTodo) back();
    } catch {
      toast(copy.failed);
    } finally {
      setSaving(null);
    }
  };
  const body = (
    <div className="hg-stack">
      <PageHeader
        title={item.title}
        backLabel={copy.back}
        backTo={fromTodo ? undefined : copy.guidesTitle}
        onBack={back}
      />
      <div className="hg-page hg-stack">
        <p className="hg-text">{item.desc}</p>
        {item.steps.length > 0 && (
          <section className="hg-stack">
            <SectionHeader title={copy.steps} />
            <ol className="hg-text hg-steps">
              {item.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>
        )}
        {item.sources.length > 0 && (
          <section className="hg-stack">
            <SectionHeader title={copy.sources} />
            {item.sources.map((s) => (
              <p key={s.url} className="hg-text hg-text--sub">
                <button
                  type="button"
                  className="hg-btn hg-btn--link"
                  onClick={() => window.open(s.url, '_blank', 'noopener')}
                >
                  {s.name}
                </button>{' '}
                {copy.checked(formatDateFull(s.checked))}
              </p>
            ))}
          </section>
        )}
        {item.feature && (
          <Button variant="secondary" onClick={() => item.feature && nav(item.feature.path)}>
            {item.feature.label}
          </Button>
        )}
        {/* 두 사람 공유 완료(25 S-02): 완료하면 체크 + 완료한 사람 이름, 둘 다 같은 상태를 봄 */}
        {who && (
          <p className="hg-text hg-done" role="status">
            <span className="hg-check is-on" aria-hidden="true" />
            {copy.doneBy(who)}
          </p>
        )}
        <StickyBar>
          {done ? (
            <Button
              variant="secondary"
              block
              loading={saving === false}
              onClick={() => void toggle(false)}
            >
              {copy.undo}
            </Button>
          ) : (
            <Button
              variant="primary"
              block
              loading={saving === true}
              onClick={() => void toggle(true)}
            >
              {copy.markDone}
            </Button>
          )}
        </StickyBar>
      </div>
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[body]} />;
}
