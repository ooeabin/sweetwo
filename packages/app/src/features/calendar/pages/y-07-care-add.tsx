import { insertCareDays, qk, updateCareDay, type CareDay } from '@sweetwo/api';
import {
  CARE_ART_KEYS,
  careArtDefault,
  careArtKey,
  lunarToSolar,
  nextCareDate,
  quickChips,
  todayKst,
  type CareArtKey,
} from '@sweetwo/core';
import {
  ArtPick,
  Chip,
  DateField,
  FormAmount,
  FormScreen,
  FormSection,
  SegChoice,
  ShortText,
  Toggle,
  QuestionSkeleton,
  hasIllustration,
  illustrations,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { create } from 'zustand';
import { useLeaveConfirm } from '../../../shared/confirm';
import { toast } from '../../../shared/toast';
import { useBackOr } from '../../../shared/back-or';
import { copy } from '../copy';
import { trackCareShared, useCalendarData, useMe, usePartner, useSpace } from '../data';
import { PersonDot } from '../../../shared/person';
import { onSessionReset } from '../../../shared/session-reset';

// Y-07 경조사 추가(24 Y-07, 화면별 정의, 재기획): 2026-11-24 한 화면 입력(FormScreen). 아래 a·c·d는 한 화면 안 세 질문 섹션(이름, 날짜, 금액 메모)이 됨.
// a “어떤 날이에요?” 이름(최대 20자) + 이름 칩(이름·날짜·반복 기본값만 채움, 종류를 나누지 않음)
// → c “언제예요?” 날짜 + 양력/음력 + “매년 돌아와요”(설날·추석·어버이날은 날짜를 채우고 건너뜀)
// → d “사용할 금액을 메모해 둘까요?” 금액 메모(0원·빈 값, 건너뛰기) → ‘추가하기’ 바로 저장(미리 알림 D-30 + D-7) → Y-04.
// 한 번인 지난 날짜는 회색 안내 “이미 지난 날이에요” + 아래 주 버튼이 “기록하기”로 바뀌어 → Y-08(2026-11-24 구역 4). 같은 이름·같은 날짜가 있으면 한 번 확인.
// 수정(Y-05 ‘수정’)은 같은 a → c 화면에서 이름·날짜만 고치고 ‘저장’.

type ChipKey = keyof typeof copy.chips;
/**
 * 이름 칩(24 ‘이름 칩 기본값’, 2026-11-24 구역 4): ‘결혼기념일’은 두 사람 사이가 결혼했어요·결혼 준비 중일 때만,
 * 그 밖(연애 중이에요·아직 안 정함, 옛 ‘같이 살아요’는 연애 중으로 합침 2026-11-30)은 맨 앞에 ‘연애를 시작한 날’(2026-11-30 ‘사귄 날’에서)(kind `dating_anniversary`, 매년)
 */
const chipsFor = (marriage: string | null | undefined): ChipKey[] => {
  const wed = marriage === 'married' || marriage === 'engaged';
  return [
    ...(wed ? [] : (['dating_anniversary'] as const)),
    'birthday',
    ...(wed ? (['anniversary'] as const) : []),
    'seollal',
    'chuseok',
    'parents_day',
    'event',
    'custom',
  ];
};
/** 칩 기본값(24 ‘이름 칩 기본값’): 날짜를 정하는 칩은 c를 건너뜀 */
const FIXED: Partial<Record<ChipKey, { lunar: boolean; month: number; day: number }>> = {
  seollal: { lunar: true, month: 1, day: 1 },
  chuseok: { lunar: true, month: 8, day: 15 },
  parents_day: { lunar: false, month: 5, day: 8 },
};
interface Draft {
  /** 고친다면 그 경조사 id */
  editId: string | null;
  chip: ChipKey | null;
  /** 달력 그림 키(이름 칩을 고르면 그 칩 기본값, 그림 고르기에서 바꿈, 2026-11-24 K안) */
  art: CareArtKey | null;
  name: string;
  date: string | null;
  lunar: boolean;
  leap: boolean;
  yearly: boolean;
  amount: number | null;
}
const start = (date: string | null = null): Draft => ({
  editId: null,
  chip: null,
  art: null,
  name: '',
  date,
  lunar: false,
  leap: false,
  yearly: true,
  amount: null,
});
const useDraft = create<{ d: Draft; set: (p: Partial<Draft>) => void }>((set, get) => ({
  d: start(),
  set: (p) => set({ d: { ...get().d, ...p } }),
}));
// 로그아웃하면 입력 중이던 경조사 이름·날짜를 비움(2026-11-12 QA 11구간 S11-08)
onSessionReset(() => useDraft.setState({ d: start() }));
/** 경조사 추가 시작(‘+ 추가’, 달력 고른 날) */
export const startCareAdd = (date: string | null = null) => useDraft.getState().set(start(date));
/** 경조사 수정 시작(Y-05 ‘수정’): 이름과 날짜(다음 회차 날짜, 음력이면 음력 원본) */
export const startCareEdit = (c: CareDay, today: string) => {
  const y = today.slice(0, 4);
  const pad = (n: number | null) => String(n ?? 1).padStart(2, '0');
  const date =
    c.date_rule === 'once'
      ? c.once_on
      : c.month
        ? c.date_rule === 'lunar_yearly'
          ? `${y}-${pad(c.month)}-${pad(c.day)}`
          : (nextCareDate(c, today) ?? `${y}-${pad(c.month)}-${pad(c.day)}`)
        : null;
  useDraft.getState().set({
    ...start(date),
    editId: c.id,
    art: careArtKey(c),
    name: c.name,
    lunar: c.date_rule === 'lunar_yearly',
    leap: c.leap,
    yearly: c.date_rule !== 'once',
  });
};

const KIND: Record<ChipKey, string> = {
  birthday: 'birthday',
  anniversary: 'anniversary',
  dating_anniversary: 'dating_anniversary',
  seollal: 'seollal',
  chuseok: 'chuseok',
  parents_day: 'parents_day',
  event: 'event',
  custom: 'custom',
};

export function Y07CareAdd() {
  const nav = useNavigate();
  // ‹는 온 곳으로. 바로 열렸으면(알림·딥링크) 아래 자리로(shared/back-or.ts)
  const goBack = useBackOr('/calendar');
  const qc = useQueryClient();
  const c = useCalendarData();
  // 누구 일정인지(2026-12-28 사용자 결정, 시트 care-add-sheet와 같은 고르기. 2026-12-31 데브 점검: 빈 날에서 오는 이 전체 화면에만 빠져 늘 ‘같이’로 저장됐다)
  const me = useMe();
  const partner = usePartner();
  const space = useSpace();
  const mySide = me.data?.side === 'bride' ? 'bride' : 'groom';
  const theirSide = mySide === 'bride' ? 'groom' : 'bride';
  const [carer, setCarer] = useState<'groom' | 'bride' | 'together'>(mySide);
  const [carerTouched, setCarerTouched] = useState(false);
  const { d, set } = useDraft();
  const [saving, setSaving] = useState(false);
  /** 같은 날 확인을 한 번 보여 줬음(다시 누르면 그대로 진행) */
  const [asked, setAsked] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  // 처음 값은 오늘(예전 휠이 처음 위치를 바로 답으로 알리던 것과 같음, 날짜를 정하는 칩이 아닐 때)
  useEffect(() => {
    if (!d.date && !d.editId && !(d.chip && FIXED[d.chip])) set({ date: todayKst() });
  }, [d.date, d.editId, d.chip, set]);
  // 기본은 본인(2026-12-28), 고치는 중이면 그 일정의 주인. 사람이 고른 뒤에는 건드리지 않는다(early return보다 앞)
  const editingCarer = d.editId ? c.cares.find((x) => x.id === d.editId)?.carer : undefined;
  useEffect(() => {
    if (carerTouched) return;
    setCarer(editingCarer ?? mySide);
  }, [editingCarer, mySide, carerTouched]);
  if (c.loading) return <QuestionSkeleton />;
  const editing = d.editId ? c.cares.find((x) => x.id === d.editId) : null;
  const fixed = d.chip ? FIXED[d.chip] : undefined;
  if (editing === undefined && d.editId) return <Navigate to="/calendar" replace />;

  // 날짜 규칙과 월·일(매년이면 연도는 처음 날짜로만 씀)
  const rule = (() => {
    if (fixed)
      return {
        date_rule: fixed.lunar ? ('lunar_yearly' as const) : ('solar_yearly' as const),
        month: fixed.month,
        day: fixed.day,
        leap: false,
        once_on: null,
      };
    if (!d.date) return null;
    const [, mm = 1, dd = 1] = d.date.split('-').map(Number);
    if (!d.yearly)
      return { date_rule: 'once' as const, month: null, day: null, leap: false, once_on: d.date };
    return {
      date_rule: d.lunar ? ('lunar_yearly' as const) : ('solar_yearly' as const),
      month: mm,
      day: dd,
      leap: d.lunar && d.leap,
      once_on: null,
    };
  })();
  // 고른 날짜의 양력(음력이면 그 해 음력 날짜의 양력, 없는 날짜면 null)
  const solar =
    d.date && d.lunar
      ? lunarToSolar(
          Number(d.date.slice(0, 4)),
          Number(d.date.slice(5, 7)),
          Number(d.date.slice(8, 10)),
          d.leap,
        )
      : d.date;
  const past = !d.yearly && !!solar && solar < c.today;
  // 그림 고르기는 그림 파일이 하나라도 있을 때만(없으면 질문째 숨김, Illustrations 숨김 규칙). 파일이 있는 키만 보임
  const artKeys = CARE_ART_KEYS.filter((k) => hasIllustration(k));
  const name = d.name.trim();
  const dup =
    !!rule &&
    c.cares.some(
      (x) =>
        x.id !== d.editId &&
        x.name.trim() === name &&
        x.date_rule === rule.date_rule &&
        x.month === rule.month &&
        x.day === rule.day &&
        x.once_on === rule.once_on,
    );

  // 입력한 게 있는지(‹로 나갈 때 묻는 기준): 새로 만들 때는 이름·칩, 고칠 때는 저장된 값과 달라졌는지
  const dirty = editing
    ? name !== editing.name.trim() ||
      rule?.date_rule !== editing.date_rule ||
      (rule?.month ?? null) !== editing.month ||
      (rule?.day ?? null) !== editing.day ||
      (rule?.once_on ?? null) !== editing.once_on
    : name !== '' || !!d.chip;

  const save = async (amount: number) => {
    if (saving || !rule) return;
    setSaving(true);
    try {
      if (editing) {
        await updateCareDay(editing.id, { name, art_key: d.art ?? careArtKey(editing), carer, ...rule });
        await qc.invalidateQueries({ queryKey: qk.careDays });
        // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장
        toast(copy.edited);
        // 2026-12-29 Y-05(경조사 상세)를 없애 달력으로 돌아온다
        nav('/calendar', { replace: true });
        return;
      }
      await insertCareDays([
        {
          category: 'couple',
          kind: KIND[d.chip ?? 'custom'],
          // 이름 칩 기본 그림 키를 저장(그림 고르기에서 바꿨으면 그것, 2026-11-24 K안)
          art_key: d.art ?? careArtDefault(KIND[d.chip ?? 'custom']),
          name,
          carer,
          budget: amount,
          ...rule,
        },
      ]);
      await qc.invalidateQueries({ queryKey: qk.careDays });
      trackCareShared(!!c.couple?.joined); // 상대 알림이 감(32 4-6, S9-05)
      // 초안은 다음 시작(startCareAdd)에서 비움(여기서 비우면 a로 되돌아감)
      toast(copy.saved);
      nav('/calendar', { replace: true });
    } catch {
      toast(copy.loadFailed);
    } finally {
      setSaving(false);
    }
  };

  // 지난 날짜(한 번)면 저장 대신 ‘기록하기’(경조사를 넣고 Y-08로). 고치는 중에는 지난 날로 못 바꿈
  const recordMode = past && !editing;
  const ok = !!name && (fixed ? true : !!rule && !!solar && (!past || recordMode));
  const submit = () => {
    if (!ok) return;
    // 2026-12-28에 기록(Y-08)을 없애 지난 날도 그냥 저장한다(2026-12-29 Y-05까지 없앰)
    if (recordMode) return void save(0);
    if (dup && !asked) return setAsked(true);
    void save(editing ? 0 : (d.amount ?? 0));
  };

  return (
    <FormScreen
      title={editing ? copy.formTitleEdit : copy.formTitle}
      onBack={() => leaveAsk.tryLeave(dirty, goBack)}
      primary={{
        label: recordMode ? copy.recordNow : editing ? copy.save : copy.addOk,
        disabled: !ok,
        loading: saving,
      }}
      onSubmit={submit}
    >
      <FormSection title={copy.nameQ}>
        <ShortText
          label={copy.nameQ}
          value={d.name}
          onChange={(v) => set({ name: v })}
          max={20}
          placeholder={copy.namePlaceholder}
          autoFocus={false}
        />
        {!editing && (
          <div className="hg-form__chips" role="group" aria-label={copy.chipsLabel}>
            {chipsFor(c.space?.marriage_status).map((k) => (
              <Chip
                key={k}
                small
                selected={d.chip === k}
                onClick={() => {
                  setAsked(false);
                  set({
                    chip: k,
                    art: careArtDefault(KIND[k]),
                    name: k === 'custom' ? d.name : copy.chips[k],
                    yearly: k !== 'event',
                    lunar: FIXED[k]?.lunar ?? false,
                    leap: false,
                  });
                }}
              >
                {copy.chips[k]}
              </Chip>
            ))}
          </div>
        )}
      </FormSection>
      {space.data?.couple_state === 'connected' && (
        <FormSection title={copy.carerQ}>
          <SegChoice
            label={copy.carerQ}
            variant="buttons"
            items={[
              {
                value: mySide,
                label: me.data?.nickname || copy.carerMeFallback,
                art: (
                  <PersonDot
                    name={me.data?.nickname || copy.carerMeFallback}
                    starter={!!me.data?.id && space.data?.created_by === me.data.id}
                    userId={me.data?.id}
                    size="sm"
                  />
                ),
              },
              {
                value: theirSide,
                label: partner.data?.nickname || copy.carerPartnerFallback,
                art: (
                  <PersonDot
                    name={partner.data?.nickname || copy.carerPartnerFallback}
                    starter={!!partner.data?.id && space.data?.created_by === partner.data.id}
                    userId={partner.data?.id}
                    size="sm"
                  />
                ),
              },
              { value: 'together' as const, label: copy.carerTogether },
            ]}
            value={carer}
            onChange={(v) => {
              setCarerTouched(true);
              setCarer(v);
            }}
          />
        </FormSection>
      )}
      {artKeys.length > 0 && (
        <FormSection title={copy.artQ}>
          <ArtPick
            round
            columns={6}
            label={copy.artLabel}
            items={artKeys.map((k) => ({ key: k, src: illustrations[k] }))}
            itemLabel={(i) => copy.artNames[artKeys[i] ?? ''] ?? ''}
            value={
              d.art ?? (editing ? careArtKey(editing) : careArtDefault(KIND[d.chip ?? 'custom']))
            }
            onPick={(k) => set({ art: k as CareArtKey })}
          />
        </FormSection>
      )}
      {!fixed && (
        <FormSection title={copy.dateQ}>
          {/* 2026-11-24 날짜는 한 줄 + 달력 시트(DateField, 양력/음력은 시트 맨 위). 처음 값은 달력에서 고른 날 또는 오늘 */}
          <DateField
            label={copy.dateQ}
            value={d.date}
            today={todayKst()}
            minYear={1940}
            maxYear={Number(todayKst().slice(0, 4)) + 10}
            calendar={{ lunar: d.lunar, leap: d.leap }}
            sub={d.lunar ? (d.leap ? `${copy.lunar} ${copy.leapMonth}` : copy.lunar) : copy.solar}
            invalid={!!d.date && !solar}
            onChange={(v, cal) => {
              setAsked(false);
              set({ date: v, lunar: cal?.lunar ?? d.lunar, leap: cal?.leap ?? false });
            }}
            below={
              d.date && !solar ? (
                <p className="hg-help is-error" role="alert">
                  {copy.dateError}
                </p>
              ) : past ? (
                <p className="hg-help" role="status">
                  {copy.pastDate}
                </p>
              ) : undefined
            }
          />
          <Toggle label={copy.yearly} checked={d.yearly} onChange={(yearly) => set({ yearly })} />
        </FormSection>
      )}
      {!editing && (
        <FormSection title={copy.amountQ}>
          <FormAmount
            label={copy.amountQ}
            sheetTitle={copy.amountQ}
            value={d.amount}
            onChange={(amount) => set({ amount })}
            quick={quickChips.small}
          />
        </FormSection>
      )}
      {dup && asked && (
        <p className="hg-help" role="status">
          {copy.sameDay}
        </p>
      )}
      {leaveAsk.modal}
    </FormScreen>
  );
}
