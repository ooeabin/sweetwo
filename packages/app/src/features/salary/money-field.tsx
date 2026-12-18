import { MAX_WON } from '@sweetwo/core';
import { Field } from '@sweetwo/ui';
import type { ReactNode } from 'react';

/** 목록 안 금액 칸(W-10c, W-14, W-20a): 정수 원, 999억 상한. 빈 칸 = null */
export function MoneyField({
  label,
  value,
  onChange,
  help,
  error,
  placeholder,
}: {
  label: ReactNode;
  value: number | null;
  onChange: (v: number | null) => void;
  help?: ReactNode;
  error?: ReactNode;
  placeholder?: string;
}) {
  return (
    <Field
      label={label}
      help={help}
      error={error}
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
      value={value === null ? '' : value.toLocaleString('ko-KR')}
      onChange={(e) => {
        // 앞의 0은 떼고 읽는다(처음 값 0원에서 숫자를 치면 0이 앞에 남지 않게, 2026-12-18)
        const d = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        onChange(d === '' ? null : Math.min(Number(d), MAX_WON));
      }}
    />
  );
}
