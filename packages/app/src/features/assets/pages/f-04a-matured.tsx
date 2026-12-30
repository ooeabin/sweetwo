import { AssetForbiddenError, settleMatured } from '@sweetwo/api';
import { todayKst } from '@sweetwo/core';
import { assetGroupPath } from '../groups';
import {
  Button,
  Chip,
  DateField,
  FormHero,
  FormScreen,
  FormSection,
  QuestionSkeleton,
  SegChoice,
} from '@sweetwo/ui';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { money, useMask } from '../../../shared/mask';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { canEdit, useAssetsData, useRefreshAssets } from '../data';

// F-04a 만기 금액 정리(23 F-04 아래 ‘만기일 당일’, 2026-11-24 한 화면 입력 FormScreen): 만기일 당일 알림·홈 할 일에서 들어옴.
// 맨 위 요약 문장(“청년 적금 / 960만 원 정리할까요?”) + “만기 금액은 어디로 옮겼어요?”(다른 통장으로 / 다시 가입했어요)
//   + 해당 섹션: 다른 통장으로 → “어느 통장으로 옮겼어요?” 통장 칩(그 통장 + 만기 금액, 이 항목은 ‘만기 완료’로 보관)
//   / 다시 가입했어요 → “새 만기일” 날짜 한 줄 + 달력 시트(F-03f와 같음). 아래 “정리하기”. 고칠 수 있는 사람만, 만기 전이면 F-04로(옛 주소로 들어온 경우)
type How = 'to' | 'date';

export function F04aMatured() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  // 바로 열렸을 때만 쓰는 자리라 상세 id가 아닌 목록으로(그 id는 아직 못 받았을 수 있음)
  const goBack = useBackOr('/assets');
  const d = useAssetsData();
  const refresh = useRefreshAssets();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  const [how, setHow] = useState<How>('to');
  const [toSel, setToSel] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();

  if (d.loading) return <QuestionSkeleton />;
  const a = d.items.find((x) => x.id === id);
  if (!a || !canEdit(a, d.me?.id) || a.side !== 'asset') return <Navigate to="/assets" replace />;
  const today = todayKst();
  if (!a.maturity_date || a.maturity_date > today)
    return <Navigate to={`/assets/${a.id}`} replace />;
  const targets = d.items.filter(
    (x) =>
      x.id !== a.id &&
      x.side === 'asset' &&
      (x.grp === 'cash' || x.grp === 'deposit') &&
      canEdit(x, d.me?.id),
  );
  const sel = toSel ?? targets[0]?.id ?? null;
  const target = targets.find((x) => x.id === sel);
  const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const picked = date ?? nextYear;
  const dateOk = picked > today;
  const ready = how === 'to' ? !!target : dateOk;

  const save = async () => {
    if (busy || !ready) return;
    setBusy(true);
    try {
      await settleMatured(a.id, how === 'to' && target ? { to: target.id } : { newDate: picked });
      // 옮긴 뒤 새로 읽기(만기 완료 항목이 목록에서 빠져도 이 화면의 확인에 걸리지 않게)
      toast(copy.maturedDone);
      nav(how === 'to' && target ? `/assets/${target.id}` : `/assets/${a.id}`, { replace: true });
      await refresh();
    } catch (e) {
      // 13 공통 상태 10번·8번(2026-11-12 S8-16)
      toast(
        e instanceof AssetForbiddenError
          ? copy.readOnly(d.couple?.partnerName ?? '')
          : copy.saveFailed,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormScreen
      title={copy.maturedSettle}
      onBack={() => leaveAsk.tryLeave(toSel !== null || date !== null, goBack)}
      hero={
        <FormHero
          lines={[
            [{ text: a.name }],
            [{ text: m(a.amount), tone: 'accent' }, { text: ` ${copy.maturedHero}` }],
          ]}
        />
      }
      primary={{ label: copy.maturedDo, disabled: !ready, loading: busy }}
      onSubmit={() => void save()}
    >
      <FormSection title={copy.maturedTitle}>
        <SegChoice<How>
          label={copy.maturedTitle}
          items={[
            { value: 'to', label: copy.maturedMoved },
            { value: 'date', label: copy.maturedRejoin },
          ]}
          value={how}
          onChange={setHow}
        />
      </FormSection>
      {how === 'to' ? (
        <FormSection title={copy.maturedPick}>
          {targets.length ? (
            <>
              <div className="hg-form__chips" role="group" aria-label={copy.maturedPick}>
                {targets.map((x) => (
                  <Chip key={x.id} small selected={sel === x.id} onClick={() => setToSel(x.id)}>
                    {x.name}
                  </Chip>
                ))}
              </div>
              {target && (
                <p className="hg-form__hint">
                  {copy.soldToLine(target.name, m(target.amount), m(target.amount + a.amount))}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="hg-form__hint">{copy.maturedNoAccount}</p>
              {/* 2026-11-26 사용자 결정(‘빈 상태 A안’ 보충): 화면 일부만 빈 상태 → 글자 버튼 대신 회색 보조 버튼(보통 크기) */}
              <Button
                variant="secondary"
                className="hg-form__emptyact"
                onClick={() => nav(assetGroupPath('cash'))}
              >
                {copy.maturedAddAccount}
              </Button>
            </>
          )}
        </FormSection>
      ) : (
        <FormSection title={copy.maturedDateQ}>
          {/* 2026-11-24 날짜는 한 줄 + 달력 시트(처음 보이는 달은 1년 뒤 오늘) */}
          <DateField
            label={copy.maturedDateQ}
            value={picked}
            today={today}
            initial={nextYear}
            minYear={Number(today.slice(0, 4))}
            maxYear={Number(today.slice(0, 4)) + 40}
            invalid={!!date && !dateOk}
            onChange={(v) => setDate(v)}
          />
          {date && !dateOk && <p className="hg-help is-error">{copy.maturedDateError}</p>}
        </FormSection>
      )}
      {leaveAsk.modal}
    </FormScreen>
  );
}
