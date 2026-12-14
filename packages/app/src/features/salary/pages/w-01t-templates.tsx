import {
  addPlanTemplate,
  isOnline,
  deletePlanTemplate,
  renamePlanTemplate,
  TemplateBlocked,
  pickPlanTemplate,
  type SalarySplit,
} from '@sweetwo/api';
import {
  activePlanTemplate,
  canAddPlanTemplate,
  canDeletePlanTemplate,
  planTemplateName,
  PLAN_TEMPLATE_NAME_MAX,
  plannedShare,
  planSummary,
  planTemplateLabel,
  sortPlanTemplates,
} from '@sweetwo/core';
import {
  AddRow,
  BottomSheet,
  Button,
  Modal,
  PlanDonut,
  PlanTemplateRow,
  SegChoice,
  ShortText,
  type MenuAction,
  useSkeletonHold,
} from '@sweetwo/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainFrame } from '../../frame';
import { sharedCopy } from '../../../shared/copy';
import { money, useMask } from '../../../shared/mask';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useGoals, useMe, usePartner, useSpace, useSplits, useSplitWrite } from '../data';
import { salaryPaths } from '../paths';
import { SalaryLoading, SalaryLoadError } from '../salary-tab';

/**
 * W-01t 월급 템플릿(2026-12-03 ADR 0012 + 같은 날 사용자 결정 “템플릿 목록 화면은 템플릿 보관함으로” → 같은 날 “월급 템플릿”).
 * 월급 계획 템플릿을 여러 벌 두고(최대 5벌) 그중 한 벌을 이번 달 템플릿으로 쓴다.
 * 줄을 누르면 그 템플릿 영수증(W-01), 줄 오른쪽 ⋯로 이번 달 쓰기·이름 바꾸기·복사·지우기.
 * 2026-12-14 사용자 결정 “그냥 다 지울 수 있게 하자”: 지우기는 늘 있다(이번 달 쓰는 템플릿도, 한 벌뿐이어도).
 * 마지막 한 벌을 지우면 W-02가 다시 빈 상태가 되어 ‘월 수입 계획 세우기’로 새로 만든다.
 */
export function W01tTemplates() {
  const nav = useNavigate();
  const space = useSpace();
  const splits = useSplits();
  const me = useMe();
  const partner = usePartner();
  const goals = useGoals();
  const write = useSplitWrite();
  const { masked } = useMask();
  const [sheet, setSheet] = useState<{ copyFrom: string | null } | null>(null);
  const [rename, setRename] = useState<SalarySplit | null>(null);
  const [remove, setRemove] = useState<SalarySplit | null>(null);
  const [busy, setBusy] = useState(false);

  const pending = space.data?.couple_state === 'unlink_pending';
  // 템플릿이 하나도 없으면(첫 사용, 마지막 한 벌을 지운 뒤) 아래 ‘+ 템플릿 추가’로 빈/복사 템플릿을 만든다.
  // 첫 한 벌은 W-02 빈 상태 ‘월 수입 계획 세우기’에서(2026-12-14 사용자 결정 ‘추천 템플릿 개념 없앰’)
  const ready = !!(me.data && space.data && goals.data && splits.data);
  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  const skel = useSkeletonHold(!ready);
  const list = sortPlanTemplates((splits.data ?? []).filter((x) => x.owner_user_id === null));
  // 월급 = 두 사람 합(ADR 0011). 비율 보조 줄에만 씀
  const income = (me.data?.monthly_income ?? 0) + (partner.data?.monthly_income ?? 0);
  const active = activePlanTemplate(list);

  // 못 불러오면 오류 카드 + 다시 시도(13 공통 상태 7번), 불러오는 중은 뼈대
  const loads = [me, space, goals, splits];
  if (loads.some((q) => q.isError && !q.data))
    return (
      <SalaryLoadError
        value="plan"
        onRetry={() => {
          for (const q of loads) if (!q.data) void q.refetch();
        }}
      />
    );
  // 템플릿 목록은 회색 바탕 위 흰 상자(2026-11-24 바탕 결정) — 뼈대도 같은 바탕(2026-12-08)
  if (skel || !ready) return <SalaryLoading value="plan" tone="alt" />;

  const guard = async (job: () => Promise<void>) => {
    if (!isOnline()) return toast(sharedCopy.needOnline);
    if (pending) return toast(copy.splitPending);
    setBusy(true);
    try {
      await write(job);
    } catch (e) {
      if (e instanceof TemplateBlocked && e.reason === 'too_many_templates')
        toast(copy.templateFull);
      else toast(sharedCopy.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const add = (name: string, copyFrom: string | null) =>
    void guard(async () => {
      const nm = planTemplateName(name);
      await addPlanTemplate(nm, copyFrom);
      track('plan_template_added', { source: copyFrom ? 'copy' : 'empty', count: list.length + 1 });
      setSheet(null);
      toast(copy.templateAdded(nm));
    });

  const pick = (t: SalarySplit) =>
    void guard(async () => {
      await pickPlanTemplate(t.id);
      track('plan_template_used', { count: list.length, from: 'list' });
      toast(copy.templateUsed(planTemplateLabel(t)));
    });

  const doRename = (t: SalarySplit, name: string) =>
    void guard(async () => {
      await renamePlanTemplate(t.id, planTemplateName(name));
      setRename(null);
    });

  const doDelete = (t: SalarySplit) =>
    void guard(async () => {
      await deletePlanTemplate(t.id);
      track('plan_template_deleted', { count: list.length - 1 });
      setRemove(null);
      toast(copy.templateDeleted);
    });

  const actionsOf = (t: SalarySplit): MenuAction[] => [
    ...(t.id === active?.id ? [] : [{ label: copy.templateUse, onSelect: () => pick(t) }]),
    { label: copy.templateRename, onSelect: () => setRename(t) },
    ...(canAddPlanTemplate(list.length)
      ? [{ label: copy.templateCopy, onSelect: () => setSheet({ copyFrom: t.id }) }]
      : []),
    // 2026-12-14 사용자 결정: 어떤 템플릿이든 지울 수 있다(이번 달 쓰는 것도, 한 벌뿐이어도)
    ...(canDeletePlanTemplate()
      ? [{ label: copy.templateDelete, danger: true, onSelect: () => setRemove(t) }]
      : []),
  ];

  const sum = (t: SalarySplit) => t.split_line.reduce((a, l) => a + l.amount, 0);
  // 보조 줄: 월급의 몇 %를 이 템플릿에 계획해 뒀는지(빈 템플릿은 ‘계획 0%’)
  const note = (t: SalarySplit) => copy.templatePlanned(plannedShare(income, sum(t)));
  /**
   * 왼쪽 미리보기(2026-12-03 사용자 결정, 문서 목록 + 축소판 레퍼런스): 그 템플릿 비율로 그린 작은 도넛.
   * W-01 요약과 같은 조건으로 도넛을 표시한다.
   */
  const preview = (t: SalarySplit) => {
    const saving = t.split_line.filter((l) => l.kind === 'saving').reduce((a, l) => a + l.amount, 0);
    const { chart, bar } = planSummary({
      income,
      saving,
      spend: sum(t) - saving,
      lines: t.split_line.length,
    });
    if (!chart) return null;
    return (
      <PlanDonut
        parts={[
          { kind: 'saving', percent: bar.saving },
          { kind: 'spend', percent: bar.spend },
          { kind: 'free', percent: bar.free },
        ]}
      />
    );
  };

  return (
    <>
      <MainFrame
        current="salary"
        // 2026-12-03 사용자 결정 “월급 템플릿 리스트만 홈처럼 배경색”: 흰 카드가 떠 보이게 이 화면만 회색 바탕
        tone="alt"
        page={{ title: copy.templatesTitle }}
        columns={[
          <div key="l" className="hg-stack">
            <ul className="hg-tpllist" aria-label={copy.templatesTitle}>
              {list.map((t) => (
                <PlanTemplateRow
                  key={t.id}
                  preview={preview(t)}
                  name={planTemplateLabel(t)}
                  // 이번 달 꼬리표는 고른 한 줄에만(is_active가 비어도 첫 줄이 이번 달)
                  current={t.id === active?.id}
                  amount={money(sum(t), masked)}
                  note={note(t)}
                  openLabel={
                    t.id === active?.id
                      ? copy.templateOpenCurrent(planTemplateLabel(t))
                      : copy.templateOpen(planTemplateLabel(t))
                  }
                  onPick={pending || t.id === active?.id ? undefined : () => pick(t)}
                  pickLabel={copy.templatePickLabel(planTemplateLabel(t))}
                  menuLabel={copy.templateMore(planTemplateLabel(t))}
                  actions={pending ? [] : actionsOf(t)}
                  onOpen={() => nav(salaryPaths.planOf(t.id))}
                />
              ))}
            </ul>
            {/* 2026-12-03 사용자 결정: ‘+ 템플릿 추가’도 템플릿 줄과 같은 테두리 칸으로(목록 밖이라 템플릿 개수에는 안 셈) */}
            {!pending && canAddPlanTemplate(list.length) && (
              <div className="hg-tplrow hg-tplrow--add">
                <AddRow
                  block
                  label={copy.templateAdd}
                  ariaLabel={copy.templateAdd}
                  onClick={() => setSheet({ copyFrom: null })}
                />
              </div>
            )}
          </div>,
        ]}
      />
      {sheet && (
        <AddTemplateSheet
          templates={list}
          initialCopyFrom={sheet.copyFrom}
          defaultCopyFrom={active?.id ?? null}
          busy={busy}
          onClose={() => setSheet(null)}
          onConfirm={add}
        />
      )}
      {rename && (
        <RenameTemplateSheet
          template={rename}
          busy={busy}
          onClose={() => setRename(null)}
          onConfirm={(name) => doRename(rename, name)}
        />
      )}
      {remove && (
        <Modal
          title={
            remove.id === active?.id
              ? copy.templateDeleteActiveQ(planTemplateLabel(remove))
              : copy.templateDeleteQ(planTemplateLabel(remove))
          }
          body={
            remove.id !== active?.id
              ? copy.templateDeleteBody
              : list.length > 1
                ? copy.templateDeleteActiveBody
                : copy.templateDeleteLastBody
          }
          confirmLabel={copy.templateDeleteOk}
          cancelLabel={copy.cancel}
          busy={busy}
          onCancel={() => setRemove(null)}
          onConfirm={() => doDelete(remove)}
        />
      )}
    </>
  );
}

/**
 * 새 템플릿 시트(2026-12-03 사용자 결정 “아예 새로 시작도 가능하고 복사도 가능하도록”):
 * 이름 + ‘새로 시작하기 / 복사하기’ 두 칸(SegChoice). 복사를 고르면 어떤 템플릿을 복사할지 고른다.
 */
function AddTemplateSheet({
  templates,
  initialCopyFrom,
  defaultCopyFrom,
  busy,
  onClose,
  onConfirm,
}: {
  templates: SalarySplit[];
  /** ⋯ ‘복사해서 새 템플릿’으로 열었으면 그 템플릿 */
  initialCopyFrom: string | null;
  /** ‘복사하기’를 골랐을 때 기본값(이번 달 템플릿) */
  defaultCopyFrom: string | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (name: string, copyFrom: string | null) => void;
}) {
  const [name, setName] = useState(copy.templateNewName);
  const [mode, setMode] = useState<'empty' | 'copy'>(initialCopyFrom ? 'copy' : 'empty');
  const [from, setFrom] = useState<string | null>(initialCopyFrom ?? defaultCopyFrom);
  const source = templates.find((t) => t.id === from) ?? templates[0] ?? null;
  const sourceName = source ? planTemplateLabel(source) : '';
  return (
    <BottomSheet
      title={copy.templateAddTitle}
      onClose={onClose}
      closeLabel={copy.close}
      actions={
        <Button
          block
          variant="primary"
          loading={busy}
          onClick={() => onConfirm(name, mode === 'copy' ? (source?.id ?? null) : null)}
        >
          {copy.templateAddOk}
        </Button>
      }
    >
      <div className="hg-stack">
        <ShortText
          label={copy.templateNameLabel}
          value={name}
          onChange={setName}
          max={PLAN_TEMPLATE_NAME_MAX}
          placeholder={copy.templateNamePlaceholder}
        />
        <SegChoice
          label={copy.templateAddTitle}
          value={mode}
          onChange={setMode}
          items={[
            { value: 'empty', label: copy.templateStartEmpty },
            { value: 'copy', label: copy.templateStartCopy(sourceName) },
          ]}
        />
        {mode === 'copy' && templates.length > 1 && (
          <SegChoice
            label={copy.templateCopySource}
            variant="rows"
            value={source?.id ?? ''}
            onChange={setFrom}
            items={templates.map((t) => ({ value: t.id, label: planTemplateLabel(t) }))}
          />
        )}
      </div>
    </BottomSheet>
  );
}

/** 이름 바꾸기 시트 */
function RenameTemplateSheet({
  template,
  busy,
  onClose,
  onConfirm,
}: {
  template: SalarySplit;
  busy: boolean;
  onClose: () => void;
  onConfirm: (name: string) => void;
}) {
  const [name, setName] = useState(planTemplateLabel(template));
  return (
    <BottomSheet
      title={copy.templateRename}
      onClose={onClose}
      closeLabel={copy.close}
      actions={
        <Button
          block
          variant="primary"
          loading={busy}
          disabled={name.trim() === ''}
          onClick={() => onConfirm(name)}
        >
          {copy.save}
        </Button>
      }
    >
      <ShortText
        label={copy.templateNameLabel}
        value={name}
        onChange={setName}
        max={PLAN_TEMPLATE_NAME_MAX}
        placeholder={copy.templateNamePlaceholder}
      />
    </BottomSheet>
  );
}
