import {
  AssetForbiddenError,
  trashAsset,
  updateAsset,
  updateIfUnchanged,
  type Asset,
} from '@sweetwo/api';
import { quickChips } from '@sweetwo/core';
import { AmountInput, BottomSheet, Button, Toggle } from '@sweetwo/ui';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changeBand, track } from '../../shared/analytics';
import { useRemoveConfirm } from '../../shared/confirm';
import { sharedCopy } from '../../shared/copy';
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
  start = 'pick',
  links = true,
  partnerName = '',
  canHide = false,
  onRemoved,
}: {
  asset: Asset;
  onClose: () => void;
  /** 저장 뒤 목록을 다시 받는다 */
  onSaved: () => Promise<unknown>;
  /** 바로 ‘늘었어요’·‘줄었어요’ 단계로 열기(상세 F-04에서 버튼으로 열 때) */
  start?: Step;
  /** 1단계 아래 ‘상세 보기 / 파일 지우기’ 줄(상세에서는 이미 그 화면이라 두지 않는다) */
  links?: boolean;
  /** 권한 밖 저장일 때 “{이름}님 항목이라 볼 수만 있어요”에 쓸 이름 */
  partnerName?: string;
  /**
   * 제목 줄 오른쪽에 ‘파트너에게 숨기기’ 스위치(2026-12-22 사용자 결정 “타이틀의 스페이스 비트윈된 위치에 같은 토글”).
   * 내 명의 파일 + 연결됐을 때만
   */
  canHide?: boolean;
  /** 파일을 지운 뒤(폴더를 남겨 두는 일 등 화면이 할 뒷정리) */
  onRemoved?: (asset: Asset) => void;
}) {
  const nav = useNavigate();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  const [step, setStep] = useState<Step>(start);
  const [amount, setAmount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  /**
   * 2026-12-28 사용자 제보 “파트너에게 숨기기 토글 … 데이터는 바뀌는데 토글이 바뀌는 게 안 보임”:
   * 시트가 받은 `asset`은 열 때의 스냅숏이라 저장해도 그 값이 그대로였다 — 켜고 끈 상태를 시트가 들고 있는다
   */
  const [hidden, setHidden] = useState(asset.visibility === 'private');
  useEffect(() => setHidden(asset.visibility === 'private'), [asset.visibility]);
  // 2026-12-22 사용자 결정 ‘상세 보기 옆에 삭제도’: 지우기는 공통 확인창(휴지통으로 간다고 알려 줌)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody, busy });
  const remove = () =>
    removeAsk.ask(asset.name, () => {
      void (async () => {
        if (busy) return;
        setBusy(true);
        try {
          await trashAsset(asset.id);
          onRemoved?.(asset);
          await onSaved();
          toast(copy.removed);
          onClose();
        } catch {
          toast(copy.saveFailed);
        } finally {
          setBusy(false);
        }
      })();
    });
  // 뺄 금액이 지금 금액보다 많으면 저장하지 않는다(0원 아래로 내려가지 않게)
  const tooMuch = step === 'sub' && (amount ?? 0) > asset.amount;
  const ready = (amount ?? 0) > 0 && !tooMuch;
  const next = step === 'sub' ? asset.amount - (amount ?? 0) : asset.amount + (amount ?? 0);
  const save = () => {
    if (busy || !ready) return;
    void (async () => {
      setBusy(true);
      try {
        // 늘고 준 만큼을 **지금 서버 값**에 더한다: 그 사이 상대가 고쳤으면 그 값 위에 얹는다
        // (2026-12-22 ‘늘었어요·줄었어요’로 바뀌며 예전 충돌 고르기 화면은 필요 없어졌다)
        const r = await updateIfUnchanged(
          'asset',
          asset.id,
          { amount: next, estimated: false },
          { amount: asset.amount },
        );
        if (!r.ok) {
          const base = r.current.amount;
          const delta = step === 'sub' ? -(amount ?? 0) : (amount ?? 0);
          await updateAsset(asset.id, {
            amount: Math.max(0, base + delta),
            estimated: false,
          });
        }
        // 32 4-5 fact_value_changed(자산·부채 금액). 금액 원값·이름은 보내지 않는다
        track('fact_value_changed', {
          field: asset.side,
          change_band: changeBand(asset.amount, next),
          source_screen: 'F-04',
        });
        await onSaved();
        onClose();
      } catch (e) {
        // 권한 밖(파트너 명의라 서버가 0행을 돌려줌)은 그 뜻 그대로 알려 준다(13 공통 상태 8번)
        toast(e instanceof AssetForbiddenError ? copy.readOnly(partnerName) : copy.saveFailed);
      } finally {
        setBusy(false);
      }
    })();
  };
  const quick =
    asset.grp === 'real_estate' || asset.grp === 'housing_loan' ? quickChips.big : quickChips.small;
  return (
    <BottomSheet
      title={step === 'pick' ? asset.name : step === 'add' ? copy.addAsk : copy.subAsk}
      closeLabel={copy.close}
      onClose={onClose}
      headAction={
        canHide ? (
          <Toggle
            label={copy.hideLabel}
            checked={hidden}
            onChange={(on) => {
              setHidden(on);
              void (async () => {
                try {
                  await updateAsset(asset.id, { visibility: on ? 'private' : 'all' });
                  await onSaved();
                } catch {
                  setHidden(!on);
                  toast(copy.saveFailed);
                }
              })();
            }}
          />
        ) : undefined
      }
      actions={
        step === 'pick' ? undefined : (
          // 2026-12-28 사용자 결정 ‘확인 버튼 옆에 이전 버튼’: 1단계(지금 금액)로 돌아가는 길
          <div className="hg-sheet__pair">
            {start === 'pick' ? (
              <Button variant="secondary" onClick={() => setStep('pick')}>
                {copy.prev}
              </Button>
            ) : (
              <span />
            )}
            <Button variant="primary" disabled={!ready} loading={busy} onClick={save}>
              {copy.saveEdit}
            </Button>
          </div>
        )
      }
    >
      {step === 'pick' ? (
        // 지금 금액 → 무엇을 할지(한 줄에 둘, 같은 폭) → 상세 보기(가운데 글자 버튼)
        <div className="hg-filesheet">
          <p className="hg-filesheet__amt">{m(asset.amount)}</p>
          <div className="hg-filesheet__acts">
            <Button variant="secondary" block onClick={() => setStep('add')}>
              {copy.addMoney}
            </Button>
            <Button
              variant="secondary"
              block
              disabled={asset.amount <= 0}
              onClick={() => setStep('sub')}
            >
              {copy.subMoney}
            </Button>
          </div>
          {/* 2026-12-22 사용자 결정 ‘상세 보기 옆에 삭제도 넣자’ */}
          {/* 2026-12-22 사용자 결정 ‘숨기기 토글 제어 여기서 하지 말자’: 숨기기는 상세(F-04)에만 둔다 */}
          {links && (
            <div className="hg-filesheet__links">
              <Button variant="link" onClick={() => nav(`/assets/${asset.id}`)}>
                {copy.moreDetail}
              </Button>
              <Button variant="link" className="hg-btn--danger-text" onClick={remove}>
                {copy.fileRemove}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div
          className="hg-filesheet__amount"
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
          }}
        >
          <AmountInput
            label={step === 'add' ? copy.addAsk : copy.subAsk}
            value={amount}
            onChange={setAmount}
            quick={quick}
            error={tooMuch ? copy.subTooMuch : undefined}
            autoFocus
            // 바뀐 뒤 금액 미리 보기(2026-12-29 사용자 결정 ‘변경 후 잔액 줄’): 키패드 아래 회색
            // “2,000,000원 → 2,500,000원” 대신 빠른 금액 칩 아래·키패드 바로 위에 얇은 선 + 한 줄
            // (왼쪽 ‘변경 후 잔액’ 13 slate, 오른쪽 바뀐 뒤 금액 17/700 ink 원 단위). 금액 묶음 안
            // 키패드 위 자리라 `extra`로 넣는다. 넣은 금액이 없거나 지금 금액보다 많으면 줄 없음
            extra={
              ready ? (
                <div className="hg-filesheet__next">
                  <span className="hg-filesheet__nextlabel">{copy.nextLabel}</span>
                  <span className="hg-filesheet__nextvalue">{m(next)}</span>
                </div>
              ) : undefined
            }
          />
        </div>
      )}
      {removeAsk.modal}
    </BottomSheet>
  );
}
