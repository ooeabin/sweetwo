import type { AmountBand } from '@sweetwo/core';

// v2.2 같이 모으기와 돈 기록 이벤트(docs/spec/32-success-metrics.md ‘0-4 이벤트 추가·변경’, PR 10).
// analytics.ts AnalyticsEvent에 묶임. 금액은 _band만
type Sign = 'plus' | 'minus';
export type SavingTogetherEvent =
  | {
      name: 'saving_adjusted';
      props: {
        sign: Sign;
        amount_band: AmountBand;
        reason_code: 'fix' | 'used' | 'interest' | 'custom' | 'note_paid';
        from: 'w10b' | 'note_paid';
      };
    }
  | { name: 'adjust_summary_hidden'; props: { on: boolean } }
  | {
      name: 'savings_reconciled';
      props: { count: number; diff_sign: Sign | 'zero'; diff_band: AmountBand | null };
    }
  | {
      name: 'money_in_logged' | 'money_in_distributed';
      props: {
        kind: 'salary' | 'bonus' | 'family' | 'work' | 'refund' | 'etc';
        amount_band: AmountBand;
        saving_count: number;
        payday_none: boolean;
        /** W-20a ‘저금에 안 넣을게요’(2026-11-16 R4-7) */
        skipped?: boolean;
      };
    }
  // 같이 모으기 묶음(bundle_*, bundle_open_answered, bundle_percent_only_toggled)은 2026-11-30 없앰(ADR 0011, 32)
  /** W-20 돈 들어온 기록 지우기·고치기(2026-11-14 M6) */
  | { name: 'money_in_deleted' | 'money_in_edited'; props: { distributed: boolean } }
  /** W-02 수입 카드 기본값(월급)을 고쳐 저장(2026-11-20) */
  | { name: 'payday_income_set'; props: { amount_band: AmountBand; zero: boolean } }
  | {
      name: 'saving_note_saved' | 'saving_note_paid';
      props: { has_due: boolean; subtracted: boolean };
    }
  | {
      name: 'next_saving_prompt_viewed' | 'next_saving_prompt_chosen';
      props: { from: 'achieved' | 'deadline'; chip_code: string | null };
    };
