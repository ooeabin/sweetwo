import { insertCareDays, qk, trashCareDay, updateCareDay, type CareDay } from '@sweetwo/api';
import { CARE_ART_KEYS, careArtKey, quickChips, type CareArtKey } from '@sweetwo/core';
import {
  AmountInput,
  BottomSheet,
  Button,
  IconPick,
  Illustration,
  ShortText,
  hasIllustration,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useRemoveConfirm } from '../../shared/confirm';
import { sharedCopy } from '../../shared/copy';
import { money, useMask } from '../../shared/mask';
import { toast } from '../../shared/toast';
import { copy } from './copy';
import { trackCareShared } from './data';

const NAME_MAX = 20;

/**
 * 날짜를 눌러 바로 넣는 일정 시트(24 Y-04 3번, 2026-12-28 사용자 결정 “일자를 누르면 바텀 시트로
 * 아이콘과 무슨 일정인지, 매년 돌아오는지를 입력받아… 언제인지는 받을 필요 없음 지정된 날짜로 들어온 거니까”).
 *
 * - 날짜는 누른 그 날(`date`)이라 묻지 않는다.
 * - ‘매년 돌아와요’는 **기본 꺼짐**(같은 날 결정, 예전 추가 화면은 켜짐이 기본이었다).
 * - 금액은 작은 글자 버튼 → 다음 시트에서만 받는다(대부분은 적지 않는다).
 * 2026-12-28 사용자 결정 ‘추가 삭제 수정은 캘린더에서 일자 클릭했을 때 나오는 바텀 시트로 모두 해결’:
 * `care`를 주면 고치기 모드(값이 채워지고 주 버튼 ‘저장하기’, 아래 ‘일정 지우기’). 화면을 옮기지 않는다
 */
export function CareAddSheet({
  date,
  title,
  care,
  onClose,
  onAdded,
}: {
  /** 넣을 날(YYYY-MM-DD, 누른 날짜) */
  date: string;
  /** 시트 제목(“10월 20일 화요일”) */
  title: string;
  /** 주면 고치기 모드(그 일정) */
  care?: CareDay;
  onClose: () => void;
  onAdded?: () => void;
}) {
  const qc = useQueryClient();
  const { masked } = useMask();
  const artKeys = CARE_ART_KEYS.filter((k) => hasIllustration(k));
  const [art, setArt] = useState<CareArtKey>(care ? careArtKey(care) : 'heart');
  /** 이모지 고르는 둘째 시트(2026-12-28 사용자 결정 ‘이모지 변경 버튼을 두어서 전체 이모지 따로’) */
  const [artOpen, setArtOpen] = useState(false);
  const [name, setName] = useState(care?.name ?? '');
  const [amount, setAmount] = useState<number | null>(
    care && care.budget > 0 ? care.budget : null,
  );
  /** 금액은 글자 버튼을 눌렀을 때만 받는 둘째 시트 */
  const [amountOpen, setAmountOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // 2026-12-04 ‘확인창 기준’: 지우기는 늘 확인창(휴지통으로 가니 되살릴 수 있다고 알려 준다)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody, busy: saving });
  const ready = name.trim().length > 0 && !saving;

  const save = () => {
    if (!ready) return;
    void (async () => {
      setSaving(true);
      try {
        const [y, m, d] = date.split('-').map(Number) as [number, number, number];
        // 2026-12-28 사용자 결정 ‘매년 돌아와요는 그냥 기능 자체를 없애자’: 일정은 그 날 한 번이다
        // (예전에 매년으로 넣은 일정은 고칠 때 그 규칙을 건드리지 않는다)
        const once = {
          date_rule: 'once' as const,
          month: null,
          day: null,
          leap: false,
          once_on: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        };
        if (care) {
          // 고칠 때는 날짜 규칙을 건드리지 않는다(예전 ‘매년’ 일정도 그대로)
          await updateCareDay(care.id, { name: name.trim(), art_key: art, budget: amount ?? 0 });
          await qc.invalidateQueries({ queryKey: qk.careDays });
          toast(copy.edited);
          onAdded?.();
          onClose();
          return;
        }
        await insertCareDays([
          {
            category: 'couple',
            kind: 'custom',
            art_key: art,
            name: name.trim(),
            budget: amount ?? 0,
            ...once,
          },
        ]);
        await qc.invalidateQueries({ queryKey: qk.careDays });
        trackCareShared(true);
        toast(copy.saved);
        onAdded?.();
        onClose();
      } catch {
        toast(copy.loadFailed);
      } finally {
        setSaving(false);
      }
    })();
  };

  if (artOpen)
    return (
      <BottomSheet
        title={copy.artLabel}
        closeLabel={copy.close}
        onClose={() => setArtOpen(false)}
        actions={
          // 2026-12-28 사용자 결정 ‘확인 버튼 옆에 이전 버튼’: 시트 안 한 겹 들어간 자리의 되돌아가는 길
          <div className="hg-sheet__pair">
            <Button variant="secondary" onClick={() => setArtOpen(false)}>
              {copy.prev}
            </Button>
            <Button variant="primary" onClick={() => setArtOpen(false)}>
              {copy.ok}
            </Button>
          </div>
        }
      >
        <IconPick
          label={copy.artLabel}
          items={artKeys.map((k) => ({ key: k, label: copy.artNames[k] ?? '' }))}
          value={art}
          onChange={(k) => setArt(k as CareArtKey)}
        />
      </BottomSheet>
    );
  if (amountOpen)
    return (
      <BottomSheet
        title={copy.amountQ}
        closeLabel={copy.close}
        onClose={() => setAmountOpen(false)}
        actions={
          <div className="hg-sheet__pair">
            <Button variant="secondary" onClick={() => setAmountOpen(false)}>
              {copy.prev}
            </Button>
            <Button variant="primary" onClick={() => setAmountOpen(false)}>
              {copy.ok}
            </Button>
          </div>
        }
      >
        <AmountInput
          label={copy.amountQ}
          value={amount}
          onChange={setAmount}
          quick={quickChips.small}
          embedded
        />
      </BottomSheet>
    );

  return (
    <BottomSheet
      title={title}
      closeLabel={copy.back}
      onClose={onClose}
      actions={
        <Button variant="primary" block disabled={!ready} loading={saving} onClick={save}>
          {care ? copy.save : copy.addDone}
        </Button>
      }
    >
      <div className="hg-stack" style={{ gap: 'var(--space-4)' }}>
        {/* 2026-12-28 사용자 결정 ‘이모지 변경 버튼을 두어서 전체 이모지 따로 뜨고 고르는 구조로’ */}
        <div className="hg-row hg-careart">
          <Illustration name={art} className="hg-careart__now" />
          <Button variant="outline" size="sm" onClick={() => setArtOpen(true)}>
            {copy.artChange}
          </Button>
        </div>
        <ShortText
          label={copy.nameQ}
          placeholder={copy.namePlaceholder}
          value={name}
          onChange={setName}
          max={NAME_MAX}
        />
        {/* 금액은 적는 사람만: 작은 글자 버튼 → 다음 시트 */}
        <div className="hg-row hg-careamount" style={{ justifyContent: 'space-between' }}>
          <Button variant="link" size="sm" onClick={() => setAmountOpen(true)}>
            {copy.amountLink}
          </Button>
          {amount !== null && <span className="hg-help">{copy.amountPicked(money(amount, masked))}</span>}
        </div>
        {/* 고치기 모드에서만: 이 일정 지우기(화면을 옮기지 않는다) */}
        {care && (
          <Button
            variant="link"
            size="sm"
            onClick={() =>
              removeAsk.ask(care.name, () => {
                void (async () => {
                  try {
                    await trashCareDay(care.id);
                    await qc.invalidateQueries({ queryKey: qk.careDays });
                    toast(copy.removed);
                    onAdded?.();
                    onClose();
                  } catch {
                    toast(copy.loadFailed);
                  }
                })();
              })
            }
          >
            {copy.removeLine}
          </Button>
        )}
      </div>
      {removeAsk.modal}
    </BottomSheet>
  );
}
