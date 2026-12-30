import { insertAsset } from '@sweetwo/api';
import { amountBand, MAX_WON, readWon, type AssetSide } from '@sweetwo/core';
import { Field, FormScreen, FormSection, QuestionSkeleton, Toggle } from '@sweetwo/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { useBackOr } from '../../../shared/back-or';
import { copy } from '../copy';
import { useAssetsData, useRefreshAssets } from '../data';

type QuickKey = keyof typeof copy.quickFields;

/** 5칸 = 묶음 + 기본 세부 항목(이름은 칸 이름, F-04에서 고침). 23 v2.2 ‘F-03a, F-03q 빠르게 입력하기’ */
const QUICK: { key: QuickKey; side: AssetSide; grp: string; kind: string }[] = [
  { key: 'cash', side: 'asset', grp: 'cash', kind: 'bank' },
  { key: 'invest', side: 'asset', grp: 'invest', kind: 'other' },
  { key: 'home', side: 'asset', grp: 'real_estate', kind: 'other' },
  { key: 'pension', side: 'asset', grp: 'pension', kind: 'other' },
  { key: 'loan', side: 'debt', grp: 'other_loan', kind: 'other' },
];

/**
 * F-03q 빠르게 입력하기(2026-11-13): 5칸 금액. 2026-12-30 승인 시안: 질문 화면 대신 한 화면 입력(FormScreen 머리 ‹ + “빠르게 입력하기”,
 * 묶음 “큰 항목 금액”). 보조 “적금 통장도 여기에 입력해요”·“모은 금액은 …”(없앤 개념)은 뺌. 빈 칸은 저장하지 않음, 명의 ‘나’.
 * 입력한 칸마다 숨김 여부를 따로 저장한다.
 * 주 버튼 “저장하기” → F-01. 분석 quick_assets_saved.
 * 빠르게 입력하기 표시 asset.quick = true(서버 20261208090000)
 */
export function F03qQuick() {
  const nav = useNavigate();
  // ‹는 온 곳으로. 바로 열렸으면(알림·딥링크) 아래 자리로(shared/back-or.ts)
  const goBack = useBackOr('/assets');
  const d = useAssetsData();
  const refresh = useRefreshAssets();
  const [vals, setVals] = useState<Partial<Record<QuickKey, number>>>({});
  const [hidden, setHidden] = useState<Partial<Record<QuickKey, boolean>>>({});
  const [saving, setSaving] = useState(false);

  if (d.loading || !d.space || !d.me) return <QuestionSkeleton onBack={goBack} />;
  const filled = QUICK.filter((q) => (vals[q.key] ?? 0) > 0);

  const save = async () => {
    if (saving || !filled.length || !d.me) return;
    setSaving(true);
    try {
      for (const q of filled) {
        await insertAsset({
          side: q.side,
          grp: q.grp,
          kind: q.kind,
          name: copy.quickFields[q.key],
          amount: vals[q.key] ?? 0,
          estimated: false,
          owner: 'person',
          owner_user_id: d.me.id,
          visibility: hidden[q.key] ? 'private' : 'all',
          quick: true,
        });
      }
      track('quick_assets_saved', {
        count: filled.length,
        has_debt: filled.some((q) => q.side === 'debt'),
        total_band: amountBand(filled.reduce((t, q) => t + (vals[q.key] ?? 0), 0)),
        share: 'all',
      });
      await refresh();
      toast(copy.quickSaved(filled.length));
      nav('/assets', { replace: true });
    } catch {
      toast(copy.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScreen
      title={copy.quickTitle}
      onBack={goBack}
      primary={{
        label: copy.quickSave,
        disabled: !filled.length,
        loading: saving,
      }}
      onSubmit={() => {
        if (!filled.length) return;
        void save();
      }}
    >
      <FormSection title={copy.quickSection}>
        <div className="hg-stack" role="group" aria-label={copy.quickSection}>
          {QUICK.map((q) => {
            const v = vals[q.key];
            return (
              <div key={q.key}>
                <Field
                  label={copy.quickFields[q.key]}
                  inputMode="numeric"
                  placeholder={copy.quickPlaceholder}
                  value={v === undefined ? '' : v.toLocaleString('ko-KR')}
                  help={v ? readWon(v) : undefined}
                  onChange={(e) => {
                    const t = e.target.value.replace(/\D/g, '');
                    setVals((o) => ({
                      ...o,
                      [q.key]: t === '' ? undefined : Math.min(Number(t), MAX_WON),
                    }));
                  }}
                />
                {!!v && (
                  <Toggle
                    label={copy.quickHide(copy.quickFields[q.key])}
                    checked={!!hidden[q.key]}
                    disabled={saving}
                    onChange={(on) => setHidden((prev) => ({ ...prev, [q.key]: on }))}
                  />
                )}
              </div>
            );
          })}
        </div>
      </FormSection>
    </FormScreen>
  );
}
