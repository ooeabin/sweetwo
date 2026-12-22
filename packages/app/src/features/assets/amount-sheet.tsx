import { updateAsset, type Asset } from '@sweetwo/api';
import { quickChips } from '@sweetwo/core';
import { AmountInput, BottomSheet, Button } from '@sweetwo/ui';
import { useState } from 'react';
import { toast } from '../../shared/toast';
import { copy } from './copy';

/**
 * 파일 금액 시트(2026-12-22 사용자 결정 “이미 입력된 파일 클릭했을 때도 화면 넘어가지 않고 바텀 시트로 동일하게”):
 * 파일을 누르면 상세로 넘어가지 않고 추가할 때와 같은 금액 시트가 뜬다.
 * 이름 바꾸기·종류별 값(만기일·금리…)·지우기는 시트 안 ‘자세히 보기’로 상세(F-04)에서.
 */
export function AssetAmountSheet({
  asset,
  onClose,
  onSaved,
}: {
  asset: Asset;
  onClose: () => void;
  /** 저장 뒤 목록을 다시 받는다 */
  onSaved: () => Promise<unknown>;
}) {
  const [amount, setAmount] = useState<number | null>(asset.amount);
  const [busy, setBusy] = useState(false);
  const save = () => {
    if (busy) return;
    const next = amount ?? 0;
    void (async () => {
      setBusy(true);
      try {
        if (next !== asset.amount) await updateAsset(asset.id, { amount: next, estimated: false });
        await onSaved();
        onClose();
      } catch {
        toast(copy.saveFailed);
      } finally {
        setBusy(false);
      }
    })();
  };
  return (
    <BottomSheet
      title={copy.formAsk}
      closeLabel={copy.close}
      onClose={onClose}
      actions={
        <Button variant="primary" block loading={busy} onClick={save}>
          {copy.saveEdit}
        </Button>
      }
    >
      <div
        className="hg-stack"
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
        }}
      >
        {/* 어떤 파일을 고치는지 한 줄(시트 제목은 추가할 때와 같게) */}
        <p className="hg-text hg-text--strong" style={{ margin: 0 }}>
          {asset.name}
        </p>
        <div className="hg-amountin">
          <AmountInput
            label={copy.amountLabel}
            value={amount}
            onChange={setAmount}
            quick={
              asset.grp === 'real_estate' || asset.grp === 'housing_loan'
                ? quickChips.big
                : quickChips.small
            }
            allowZero
            autoFocus
          />
        </div>
        {/* 2026-12-22 사용자 결정 ‘자세히 보기도 없애’: 시트에는 금액만 둔다 */}
      </div>
    </BottomSheet>
  );
}
