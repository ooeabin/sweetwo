import { updateAsset, type Asset } from '@sweetwo/api';
import { quickChips } from '@sweetwo/core';
import { AmountInput, BottomSheet, Button } from '@sweetwo/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { money, useMask } from '../../shared/mask';
import { toast } from '../../shared/toast';
import { copy } from './copy';

/**
 * 파일 시트(2026-12-22 사용자 결정 “이미 입력된 파일 클릭했을 때도 화면 넘어가지 않고 바텀 시트로 동일하게”
 * + 같은 날 “추가·빼기 로직을 바꿔야겠다, 자산은 변동될 수 있으니까”):
 * 파일을 누르면 **추가할지 뺄지**를 먼저 묻고, 고른 금액을 지금 금액에 더하거나 뺀다.
 * 지금 금액이 0원이면 뺄 게 없어 ‘빼기’를 막는다. 값을 **고치는 것(수정)은 상세(F-04)에서만** 한다.
 */
type Step = 'pick' | 'add' | 'sub';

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
  const nav = useNavigate();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  const [step, setStep] = useState<Step>('pick');
  const [amount, setAmount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // 뺄 금액이 지금 금액보다 많으면 저장하지 않는다(0원 아래로 내려가지 않게)
  const tooMuch = step === 'sub' && (amount ?? 0) > asset.amount;
  const ready = (amount ?? 0) > 0 && !tooMuch;
  const next = step === 'sub' ? asset.amount - (amount ?? 0) : asset.amount + (amount ?? 0);
  const save = () => {
    if (busy || !ready) return;
    void (async () => {
      setBusy(true);
      try {
        await updateAsset(asset.id, { amount: next, estimated: false });
        await onSaved();
        onClose();
      } catch {
        toast(copy.saveFailed);
      } finally {
        setBusy(false);
      }
    })();
  };
  const quick =
    asset.grp === 'real_estate' || asset.grp === 'housing_loan'
      ? quickChips.big
      : quickChips.small;
  return (
    <BottomSheet
      title={step === 'pick' ? asset.name : step === 'add' ? copy.addAsk : copy.subAsk}
      closeLabel={copy.close}
      onClose={onClose}
      actions={
        step === 'pick' ? undefined : (
          <Button variant="primary" block disabled={!ready} loading={busy} onClick={save}>
            {copy.saveEdit}
          </Button>
        )
      }
    >
      {step === 'pick' ? (
        <div className="hg-stack">
          {/* 지금 금액을 먼저 보여 주고 무엇을 할지 고른다 */}
          <p className="hg-fdhero__amt" style={{ margin: 0 }}>
            {m(asset.amount)}
          </p>
          <div className="hg-row" style={{ gap: 'var(--space-2)' }}>
            <Button variant="secondary" onClick={() => setStep('add')}>
              {copy.addMoney}
            </Button>
            <Button
              variant="secondary"
              disabled={asset.amount <= 0}
              onClick={() => setStep('sub')}
            >
              {copy.subMoney}
            </Button>
          </div>
          <Button variant="link" onClick={() => nav(`/assets/${asset.id}`)}>
            {copy.moreDetail}
          </Button>
        </div>
      ) : (
        <div
          className="hg-stack"
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
          }}
        >
          <div className="hg-amountin">
            <AmountInput
              label={step === 'add' ? copy.addAsk : copy.subAsk}
              value={amount}
              onChange={setAmount}
              quick={quick}
              error={tooMuch ? copy.subTooMuch : undefined}
              autoFocus
            />
          </div>
          {/* 바뀐 뒤 금액을 미리 보여 준다(“2,000,000원 → 2,500,000원”) */}
          {ready && (
            <p className="hg-help" style={{ margin: 0 }}>
              {copy.afterAmount(m(asset.amount), m(next))}
            </p>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
