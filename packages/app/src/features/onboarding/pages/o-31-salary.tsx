import { MAX_WON, quickChips, formatWon } from '@sweetwo/core';
import { AmountInput, Checkbox, QuestionLayout, QuestionSkeleton, Sentences } from '@sweetwo/ui';
import { useState } from 'react';
import { useConfirmOnce } from '../confirm';
import { copy } from '../copy';
import { saveMe } from '../data';
import { useStep } from '../step';

/** 이상값 한 번 확인(2026-11-10 S2-07, 17 O-31): 10만 원 미만이나 1억 원 초과 */
const LOW = 100_000;
const HIGH = 100_000_000;

// O-31 월급 금액(17 온보딩 ② v2.2) → O-32 월급날. ‘매달 금액이 달라요’면 보통 들어오는 금액(더 들어오면 W-20).
// 주 버튼 위 공개 고지 한 줄(5번)은 없앰(2026-12-01 사용자 결정). 2026-12-31 사용자 확정 시안: 제목 아래 도움말 두 줄
// (“파트너가 합류하면 이 금액을 함께 봐요.” + 0원·매달 달라요·기본에 따라 둘째 줄), 빈 칸 자리표시 “금액 입력”.
// 월급이 없으면 **0원을 입력**한다(2026-12-08 사용자 결정 “0원 입력도 되니 버튼은 없앰”):
// 0원이면 월급날을 묻지 않고(O-32 건너뜀) 0원 월급 계획을 만들고 O-55로. 예전 ‘지금은 월급이 없어요’ 글자 버튼과 확인 대화상자는 없앰.
// 금액 칸에 처음 포커스(S2-12, 기기 숫자 자판), 999억 넘으면 다음 비활성(S2-06)
export function O31Salary() {
  const s = useStep('o-31');
  const me = s.state.me;
  const [amount, setAmount] = useState<number | null | undefined>(undefined);
  const [variable, setVariable] = useState<boolean | undefined>(undefined);
  const ok = useConfirmOnce();
  if (!s.ready)
    return <QuestionSkeleton title={copy.salary} chapter={s.chapter} onBack={s.onBack ?? null} />;
  // 월급 없음(0원)으로 저장했다가 돌아오면 빈 칸(0과 오류를 바로 보이지 않게)
  const saved = me?.monthly_income ? me.monthly_income : null;
  const value = amount === undefined ? saved : amount;
  const isVariable = variable ?? me?.income_variable ?? false;
  // 0원도 답이다(월급 없음). 999억 넘으면 다음 비활성(S2-06)
  const valid = value !== null && value >= 0 && value <= MAX_WON;
  // 제목 아래 두 줄(2026-12-31 사용자 확정 시안): 첫 줄은 늘, 둘째 줄은 0원 입력 > 매달 달라요 > 기본
  const second =
    value === 0 ? copy.salaryZeroHelp : isVariable ? copy.salaryVariableHelp : copy.salaryNoneHelp;
  const help = <Sentences>{`${copy.salaryShared} ${second}`}</Sentences>;

  const save = (income: number) =>
    s.done(
      () =>
        saveMe({
          monthly_income: income,
          income_variable: isVariable,
          // 날짜 없음(O-32)은 ‘매달 금액이 달라요’일 때만
          ...(isVariable ? {} : { payday_none: false }),
        }),
      undefined,
      {
        replan: income !== me?.monthly_income,
      },
    );
  // 월급이 없으면 월급날도 없음: 0원으로 저장하고 O-32를 건너뛰어 O-55로
  const noSalary = () =>
    s.done(
      async () => {
        await saveMe({
          monthly_income: 0,
          income_variable: false,
          payday: null,
          payday_last: false,
          payday_none: false,
        });
        },
      () => 'o-55',
      { answer: 'none' },
    );
  return (
    <QuestionLayout
      chapter={s.chapter}
      title={copy.salary}
      help={help}
      onBack={s.onBack}
      primary={{ label: copy.next, disabled: !valid, loading: s.saving }}
      onSubmit={() => {
        if (!valid) return;
        // 0원은 ‘월급 없음’이라 이상값 확인을 하지 않는다(10만 원 미만 확인은 1원 이상일 때만)
        if (value === 0) return void noSalary();
        if (ok.check(value < LOW || value > HIGH, copy.checkSalary(formatWon(value))))
          void save(value);
      }}
    >
      <AmountInput
        label={copy.salary}
        value={value}
        onChange={(x) => {
          setAmount(x);
          ok.reset();
        }}
        quick={quickChips.small.slice(1)}
        // 빈 칸은 “금액 입력”(본문 크기 stone, 이 화면만). 0원은 답(월 수입 없음)이라 오류 없이 큰 숫자 0
        placeholder={copy.salaryPlaceholder}
        placeholderHint
        allowZero
        embedded
        autoFocus
        extra={<Checkbox label={copy.salaryVariable} checked={isVariable} onChange={setVariable} />}
      />
      {ok.banner}
    </QuestionLayout>
  );
}
