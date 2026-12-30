import {
  fetchMoneyIns,
  logMoneyIn,
  MoneyInBlocked,
  qk,
  updateMoneyIn,
  type MoneyInKind,
} from '@sweetwo/api';
import { amountBand, incomeArtKey, quickChips, todayKst } from '@sweetwo/core';
import {
  AmountInput,
  Chip,
  DateField,
  FormScreen,
  FormSection,
  Illustration,
  QuestionSkeleton,
} from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { NameSheet } from '../name-sheet';
import { useMe } from '../data';
import { salaryPaths, togetherPaths } from '../paths';
import { refreshMoneyIn } from '../together';

type MoneyInChip = (typeof copy.moneyInChips)[number];

/** 끝나고 돌아갈 곳(`?back=`, 앱 안 주소만). 없으면 월급 탭 */
const backOf = (p: URLSearchParams) => {
  const b = p.get('back');
  return b && b.startsWith('/') && !b.startsWith('//') ? b : salaryPaths.checklist;
};

/**
 * W-20 수입 입력하기(20 v2.2, 모든 사람, N8·F1): 금액 + 받은 날(오늘, 미래 불가) + 칩(미리 고른 값 없음,
 * 날짜 없는 사람은 ‘프리랜스’ ‘부업’ 맨 앞, 2026-11-29 예전 ‘프리랜스·부업’ 한 칩을 둘로, 둘 다 work). ‘저장하기’ = log_money_in → 들어온 화면. H-10, H-11/H-13, W-10, W-13 “+ 수입 입력하기”에서 열림.
 * `?edit={기록}`(W-20b ‘고치기’, 2026-11-14 M6)이면 그 기록 값으로 채우고 ‘저장’ = money_in_set → 들어온 화면으로
 * 2026-12-30 승인 시안: 질문 화면 대신 설정·저축·투자 추가와 같은 한 화면 입력(FormScreen 머리 ‹ + “수입 추가”/“수입 고치기”,
 * 묶음 ‘얼마를 받았어요?’ ‘어떤 수입이에요?’ ‘받은 날’, 아래 고정 ‘저장하기’)
 */
export function W20MoneyIn() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const me = useMe();
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(todayKst());
  const [chip, setChip] = useState<MoneyInChip['key'] | null>(null);
  // 2026-12-17 사용자 결정 “‘그 밖’ 선택했을 때 이름 정할 수 있게” + 칩 이름을 ‘직접 정하기’로:
  // etc 칩을 누르면 이름 시트가 뜨고, 받은 이름을 기록에 함께 저장한다
  const [name, setName] = useState('');
  const [nameSheet, setNameSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  // 받은 날은 처음엔 “오늘” 한 줄, ‘바꾸기’를 누르면 날짜 칸(날짜 칸이 처음부터 있으면 금액 칸 포커스를 가져감)
  const editId = params.get('edit');
  const ins = useQuery({
    queryKey: qk.moneyIns,
    queryFn: () => fetchMoneyIns(),
    enabled: !!editId,
  });
  const rec = editId ? ins.data?.find((r) => r.id === editId) : undefined;
  // 고치기: 처음 한 번 기록 값으로 채움
  useEffect(() => {
    if (!rec) return;
    setAmount(rec.amount);
    // 어느 칩이었는지는 저장하지 않아 work는 첫 칩(‘프리랜스’)
    setChip(copy.moneyInChips.find((c) => c.kind === rec.kind)?.key ?? null);
    setName(rec.name ?? '');
    setDate(rec.received_on);
  }, [rec?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = useBackOr(editId ? togetherPaths.moneyInList : backOf(params));
  const title = editId ? copy.moneyInEditTitle : copy.moneyInAddTitle;
  if (me.isLoading || (editId && ins.isLoading)) return <QuestionSkeleton onBack={close} />;
  if (editId && !rec) return <Navigate to={togetherPaths.moneyInList} replace />;
  const none = !!me.data?.payday_none;
  const chips: readonly MoneyInChip[] = none
    ? [
        ...copy.moneyInChips.filter((c) => c.kind === 'work'),
        ...copy.moneyInChips.filter((c) => c.kind !== 'work'),
      ]
    : copy.moneyInChips;
  const kind: MoneyInKind | null = copy.moneyInChips.find((c) => c.key === chip)?.kind ?? null;
  const dirty = rec
    ? amount !== rec.amount ||
      date !== rec.received_on ||
      kind !== rec.kind ||
      name !== (rec.name ?? '')
    : amount !== null || chip !== null || date !== todayKst();
  // ‘직접 정하기’ 칩은 이름을 받아야 저장할 수 있다
  const customName = chip === 'etc';
  const nameReady = !customName || name.trim() !== '';
  const future = date !== null && date > todayKst();
  const save = async () => {
    if (busy || !amount || !kind || !date || future || !nameReady) return;
    setBusy(true);
    try {
      if (rec) {
        await updateMoneyIn(rec.id, {
          amount,
          receivedOn: date,
          kind,
          name: customName ? name.trim() : null,
        });
        track('money_in_edited', { distributed: false });
        await refreshMoneyIn(qc);
        toast(copy.moneyInEdited);
        close();
        return;
      }
      await logMoneyIn({
        amount,
        receivedOn: date,
        kind,
        ...(customName ? { name: name.trim() } : {}),
      });
      track('money_in_logged', {
        kind,
        amount_band: amountBand(amount),
        saving_count: 0,
        payday_none: none,
      });
      await refreshMoneyIn(qc);
      toast(copy.moneyInLogged);
      if (params.has('back')) nav(backOf(params), { replace: true, state: { enter: 'back' } });
      else close();
    } catch (e) {
      toast(
        e instanceof MoneyInBlocked && e.reason === 'future_date'
          ? copy.moneyInFuture
          : copy.failed,
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <FormScreen
        title={title}
        onBack={() => leaveAsk.tryLeave(dirty, close)}
        primary={{
          label: copy.save,
          disabled: !amount || !kind || !date || future || !nameReady,
          loading: busy,
        }}
        onSubmit={() => void save()}
      >
        <FormSection title={copy.moneyInQ}>
          <AmountInput
            label={copy.moneyInQ}
            value={amount}
            onChange={setAmount}
            quick={quickChips.small}
            embedded
            autoFocus
          />
        </FormSection>
        <FormSection title={copy.moneyInKindLabel}>
          <div className="hg-form__chips" role="group" aria-label={copy.moneyInKindLabel}>
            {chips.map((c) => {
              // 칩 안 20px 그림(2026-12-14, core `INCOME_ART`, W-01e 지출 칩과 같은 hg-chip__art 자리). 파일이 없으면 이름만
              const art = incomeArtKey(c.key);
              return (
                <Chip
                  key={c.key}
                  selected={chip === c.key}
                  onClick={() => {
                    // 2026-12-17: ‘직접 정하기’는 누르면 이름 시트(지출·저축·투자 추가와 같은 길)
                    if (c.key === 'etc') return setNameSheet(true);
                    setChip(c.key);
                    setName('');
                  }}
                >
                  {art && <Illustration name={art} className="hg-chip__art" />}
                  {c.key === 'etc' && chip === 'etc' && name.trim() ? name.trim() : c.name}
                </Chip>
              );
            })}
          </div>
        </FormSection>
        <FormSection title={copy.moneyInDate}>
          <DateField
            label={copy.moneyInDate}
            value={date}
            today={todayKst()}
            maxYear={Number(todayKst().slice(0, 4)) + 1}
            max={todayKst()}
            invalid={future}
            onChange={(v) => setDate(v)}
            below={
              future ? (
                <p className="hg-help is-error" role="alert">
                  {copy.moneyInFuture}
                </p>
              ) : undefined
            }
          />
        </FormSection>
      </FormScreen>
      {nameSheet && (
        <NameSheet
          title={copy.moneyInKindLabel}
          placeholder={copy.moneyInNamePlaceholder}
          initial={name}
          onClose={() => setNameSheet(false)}
          onConfirm={(v: string) => {
            setName(v);
            setChip('etc');
            setNameSheet(false);
          }}
        />
      )}
      {leaveAsk.modal}
    </>
  );
}
