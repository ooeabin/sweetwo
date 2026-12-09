import {
  fetchCarePhotos,
  qk,
  trashCareDay,
  updateCareDay,
  type CareDay,
} from '@sweetwo/api';
import { dday, formatMonthDay, nextCareDate, quickChips, solarToLunar } from '@sweetwo/core';
import {
  AmountInput,
  Button,
  Field,
  ListRow,
  Menu,
  PageHeader,
  QuestionLayout,
  SegChoice,
  StatBlock,
  StickyBar,
  QuestionSkeleton,
} from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { money, useMask } from '../../../shared/mask';
import { carryToast, toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { flowStart } from '../../../shared/flow-exit';
import { copy } from '../copy';
import { trackCareShared, useCalendarData } from '../data';
import { CalendarLoadError } from '../frame';
import { startCareEdit } from './y-07-care-add';

const ALERTS = [30, 14, 7, 0];

/** 이번 회차 상태: 정한 날짜가 이번 회차와 다르면 ‘아직’ */
const statusOf = (c: CareDay, date: string | null) =>
  c.status_on && date && c.status_on === date ? c.status : 'todo';

// Y-05 경조사 상세(24 Y-05, 재기획): 제목(이름, 날짜, 음력이면 “(음력 8월 3일)”, D-day) + ‘수정’(이름·날짜 → Y-07 화면),
// 금액 메모(수정 = Q3, 계산에 안 들어감), 반복, 준비 상황(아직 / 준비 중 / 다녀왔어요 → Y-08, 기록 없이 7일 지나면 ‘지남’ + ‘기록하기’),
// 미리 알림 칩, 작년에는(지난 회차 기록), 메모(두 사람이 같이 봄), ⋯ → 지우기(휴지통 + ‘되돌리기’).
// 2026-11-24 구역 4: 기록을 마친 회차는 준비 상황·‘다녀왔어요’ 없이 기록 요약 + ‘기록 고치기’(→ Y-08 고치기), ‘다녀왔어요’·‘기록하기’는 아래 고정 주 버튼 하나(StickyBar), 준비 상황은 SegChoice, 메모는 밑줄 입력.
export function Y05CareDay() {
  const nav = useNavigate();
  // ‹는 온 곳으로. 알림·딥링크로 바로 열렸으면 달력으로(앱 밖으로 나가지 않게, shared/back-or.ts)
  const goBack = useBackOr('/calendar');
  const qc = useQueryClient();
  const { id = '' } = useParams();
  const c = useCalendarData();
  const { masked } = useMask();
  const m = (x: number) => money(x, masked);
  const [memo, setMemo] = useState<string | null>(null);
  // 준비 상황 칩을 저장하는 동안 누른 칩을 바로 고른 것으로(2026-11-06)
  const [picking, setPicking] = useState<'todo' | 'preparing' | null>(null);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창(휴지통으로 가니 되살릴 수 있다고 알려 줌)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody });
  const photos = useQuery({ queryKey: qk.carePhotos, queryFn: fetchCarePhotos });
  // 못 불러오면 목록으로 튕기지 않고 오류 카드 + ‘다시 시도’(2026-11-12 S9-02)
  if (c.failed) return <CareDayError onBack={goBack} onRetry={c.retry} />;
  if (c.loading) return <LoadingFrame sub="detail" current={'calendar'} />;
  const care = c.cares.find((x) => x.id === id);
  if (!care) return <Navigate to="/calendar" replace />;
  const date = nextCareDate(care, c.today);
  const lunar = care.date_rule === 'lunar_yearly' && date ? solarToLunar(date) : null;
  const st = statusOf(care, date);
  const overdue = c.overdue.find((x) => x.care.id === care.id)?.date ?? null;
  // 기록 화면(Y-08)으로. 저장하면 여기로 되돌아오게 흐름 표시를 넘긴다(shared/flow-exit.ts)
  const record = (on?: string, edit = false) =>
    nav(`/calendar/day/${care.id}/record/a${on ? `?on=${on}${edit ? '&edit=1' : ''}` : ''}`, {
      state: flowStart(),
    });
  // 이번 회차를 기록했는지(기록이 있거나 상태가 ‘다녀왔어요’): 했으면 준비 상황·‘다녀왔어요’ 대신 기록 요약
  const rec = date
    ? c.records.find((r) => r.care_day_id === care.id && r.occurs_on === date)
    : undefined;
  const recorded = !!rec || (st === 'done' && !overdue);
  const needRecord = !recorded && (!!overdue || (!!date && date <= c.today));
  const recPhotos = rec ? (photos.data ?? []).filter((p) => p.care_record_id === rec.id).length : 0;
  const recGifts = rec
    ? (['cash', 'gift', 'meal'] as const)
        .filter((g) => rec.gifts.includes(g))
        .map((g) => (g === 'gift' && rec.gift_name ? rec.gift_name : copy.gifts[g]))
        .join(', ')
    : '';
  const recMemo = rec?.memo?.split('\n')[0]?.trim() ?? '';
  // 작년에는(6번): 지난 회차 기록
  const last = c.records.find((r) => r.care_day_id === care.id && (!date || r.occurs_on < date));
  const lastGift = last
    ? (last.gift_name ??
      (last.gifts.includes('cash')
        ? copy.gifts.cash
        : last.gifts.includes('meal')
          ? copy.gifts.meal
          : null))
    : null;

  const refresh = () => qc.invalidateQueries({ queryKey: qk.careDays });
  type Patch = Parameters<typeof updateCareDay>[1];
  // 고치면 Toast “고쳤어요”(2026-12-04 사용자 결정으로 ‘되돌리기’는 없앰: 값 수정은 그냥 저장).
  // 메모는 상대 알림이 가는 동작이라 shared_item_changed
  const patch = async (p: Patch) => {
    try {
      await updateCareDay(care.id, p);
      await refresh();
      toast(copy.edited);
      if ('memo' in p) trackCareShared(!!c.couple?.joined);
    } catch {
      toast(copy.loadFailed);
    }
  };
  const remove = async () => {
    try {
      await trashCareDay(care.id);
      await refresh();
      carryToast(copy.removed);
      nav('/calendar', { replace: true });
    } catch {
      toast(copy.loadFailed);
    }
  };

  const header = (
    <PageHeader
      title={care.name}
      backLabel={copy.back}
      onBack={goBack}
      action={
        <Menu
          label={copy.menu}
          actions={[
            {
              label: copy.edit,
              icon: 'pencil',
              onSelect: () => {
                startCareEdit(care, c.today);
                nav('/calendar/add/a');
              },
            },
            {
              label: copy.remove,
              icon: 'trash-2',
              danger: true,
              // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창으로 묻는다
              onSelect: () => removeAsk.ask(care.name, () => void remove()),
            },
          ]}
        />
      }
    />
  );
  const content = (
    <div className="hg-stack">
      {/* 1 제목(2026-11-04): 이름은 머리에 있으니 카드는 큰 D-day + 날짜만 */}
      <section className="hg-card" aria-label={care.name}>
        <StatBlock
          as="div"
          big={date ? copy.dday(dday(c.today, date)) : undefined}
          sub={
            <>
              {date ? formatMonthDay(date) : copy.noDate}
              {lunar && ` ${copy.lunarOf(lunar.month, lunar.day, lunar.leap)}`}
            </>
          }
        />
      </section>
      <div className="hg-list">
        <ListRow
          label={copy.amountMemo}
          value={care.budget > 0 ? m(care.budget) : copy.noAmount}
          onClick={() => nav(`/calendar/day/${care.id}/budget`)}
        />
        <ListRow
          label={copy.repeat}
          value={care.date_rule === 'once' ? copy.repeatOnce : copy.repeatYearly}
        />
      </div>
      {recorded ? (
        // 기록을 마친 회차(2026-11-24 구역 4): 준비 상황·‘다녀왔어요’ 없이 기록 요약 + ‘기록 고치기’
        rec && (
          <section className="hg-stack" aria-label={copy.recordSection}>
            <span className="hg-card__label">{copy.recordSection}</span>
            <div className="hg-list">
              <ListRow label={copy.recordSpent} value={m(rec.amount)} />
              {recGifts && <ListRow label={copy.recordGifts} value={recGifts} />}
              {recPhotos > 0 && (
                <ListRow label={copy.photos} value={copy.giftedPhotos(recPhotos)} />
              )}
              {recMemo && <ListRow label={copy.memo} sub={recMemo} />}
            </div>
            <button
              type="button"
              className="hg-btn hg-btn--link"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => record(date ?? undefined, true)}
            >
              {copy.recordEdit}
            </button>
          </section>
        )
      ) : (
        <section className="hg-stack" aria-label={copy.status}>
          <span className="hg-card__label">{copy.status}</span>
          {overdue ? (
            <p className="hg-help" style={{ margin: 0 }}>
              {copy.overdue}, {formatMonthDay(overdue)}
            </p>
          ) : (
            // 칩은 ‘아직’ ‘준비 중’만(2026-11-04). 고르기는 SegChoice(2026-11-24 구역 4). ‘다녀왔어요’는 그날부터 아래 고정 주 버튼
            <SegChoice<'todo' | 'preparing'>
              label={copy.status}
              value={
                (picking ?? (st === 'preparing' ? 'preparing' : 'todo')) as 'todo' | 'preparing'
              }
              items={(['todo', 'preparing'] as const).map((k) => ({
                value: k,
                label: copy.statuses[k],
              }))}
              onChange={(k) => {
                if (picking) return;
                setPicking(k);
                void patch({ status: k, status_on: date }).finally(() => setPicking(null));
              }}
            />
          )}
        </section>
      )}
      <section className="hg-stack" aria-label={copy.alerts}>
        <span className="hg-card__label">{copy.alerts}</span>
        {/* 2026-11-04 미리 알림은 체크 목록(여러 개 고름) */}
        <div className="hg-list" role="group" aria-label={copy.alerts}>
          {ALERTS.map((n) => {
            const on = care.alerts.includes(n);
            return (
              <button
                key={n}
                type="button"
                role="checkbox"
                aria-checked={on}
                className="hg-listrow"
                onClick={() =>
                  void patch({
                    alerts: on
                      ? care.alerts.filter((x) => x !== n)
                      : [...care.alerts, n].sort((a, b) => b - a),
                  })
                }
              >
                <span />
                <span className="hg-listrow__text">
                  <span className="hg-listrow__label">{copy.alertRow(n)}</span>
                </span>
                <span className={on ? 'hg-check is-on' : 'hg-check'} aria-hidden="true" />
                <span />
              </button>
            );
          })}
        </div>
      </section>
      {last && lastGift && (
        <p className="hg-help" style={{ margin: 0 }}>
          {copy.lastYear(lastGift, m(last.amount))}
        </p>
      )}
      <Field
        className="hg-input--line"
        label={copy.memo}
        placeholder={copy.dayMemoPlaceholder}
        value={memo ?? care.memo ?? ''}
        maxLength={200}
        onChange={(e) => setMemo(e.target.value)}
        onBlur={() => {
          if (memo === null || memo === (care.memo ?? '')) return;
          void patch({ memo: memo.trim() || null }).then(() => setMemo(null));
        }}
      />
    </div>
  );
  // 아래 고정 주 버튼 하나: 그날부터 ‘다녀왔어요’, 지남은 ‘기록하기’(2026-11-24 구역 4, 예전 화면 중간 버튼)
  const body = needRecord ? (
    <div className="hg-stack hg-detail" style={{ gap: 0 }}>
      {header}
      <div className="hg-page">
        {content}
        <StickyBar>
          <Button variant="primary" block onClick={() => record(overdue ?? date ?? undefined)}>
            {overdue ? copy.recordNow : copy.statuses.done}
          </Button>
        </StickyBar>
      </div>
    </div>
  ) : (
    <div className="hg-stack">
      {header}
      {content}
    </div>
  );
  return (
    <>
      <MainFrame sub="detail" current="calendar" columns={[body]} />
      {removeAsk.modal}
    </>
  );
}

/** Y-05 금액 메모 수정(Q3, 비워 둘 수 있음) */
export function Y05Budget() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { id = '' } = useParams();
  const back = useBackOr(`/calendar/day/${id}`);
  const c = useCalendarData();
  const [value, setValue] = useState<number | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  if (c.failed) return <CareDayError onBack={back} onRetry={c.retry} />;
  if (c.loading) return <QuestionSkeleton />;
  const care = c.cares.find((x) => x.id === id);
  if (!care) return <Navigate to="/calendar" replace />;
  const v = value === undefined ? care.budget || null : value;
  return (
    <QuestionLayout
      title={copy.amountQ}
      help={care.name}
      onBack={back}
      primary={{ label: copy.save, loading: saving }}
      onSubmit={async () => {
        if (saving) return;
        setSaving(true);
        try {
          const prev = care.budget;
          await updateCareDay(care.id, { budget: v ?? 0 });
          await qc.invalidateQueries({ queryKey: qk.careDays });
          // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장
          if (prev !== (v ?? 0)) carryToast(copy.edited);
          nav(`/calendar/day/${care.id}`, { replace: true });
        } catch {
          toast(copy.loadFailed);
        } finally {
          setSaving(false);
        }
      }}
    >
      <AmountInput
        label={copy.amountQ}
        value={v}
        onChange={setValue}
        quick={quickChips.small}
        allowZero
      />
    </QuestionLayout>
  );
}

/** Y-05·금액 메모를 못 불러옴(2026-11-12 S9-02): 머리 ‘‹’ + 오류 카드 */
function CareDayError({ onBack, onRetry }: { onBack: () => void; onRetry: () => void }) {
  return (
    <MainFrame
      sub="detail"
      current="calendar"
      columns={[
        <div key="e" className="hg-stack">
          <PageHeader title={copy.monthTitle} backLabel={copy.back} onBack={onBack} />
          <CalendarLoadError onRetry={onRetry} />
        </div>,
      ]}
    />
  );
}
