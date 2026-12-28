import { insertCareDays, qk, trashCareDay, updateCareDay, type CareDay } from '@sweetwo/api';
import { CARE_ART_KEYS, careArtKey, quickChips, type CareArtKey } from '@sweetwo/core';
import {
  AmountInput,
  ArtPick,
  BottomSheet,
  Button,
  ShortText,
  Toggle,
  hasIllustration,
  illustrations,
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
  const [art, setArt] = useState<CareArtKey>(care ? careArtKey(care) : 'gift');
  const [name, setName] = useState(care?.name ?? '');
  const [yearly, setYearly] = useState(care ? care.date_rule !== 'once' : false);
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
        // 매년 돌아오면 양력 매년, 아니면 그 날 한 번
        const rule = yearly
          ? { date_rule: 'solar_yearly' as const, month: m, day: d, leap: false, once_on: null }
          : {
              date_rule: 'once' as const,
              month: null,
              day: null,
              leap: false,
              once_on: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
            };
        if (care) {
          await updateCareDay(care.id, {
            name: name.trim(),
            art_key: art,
            budget: amount ?? 0,
            ...rule,
          });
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
            ...rule,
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

  if (amountOpen)
    return (
      <BottomSheet
        title={copy.amountQ}
        closeLabel={copy.back}
        onClose={() => setAmountOpen(false)}
        actions={
          <Button variant="primary" block onClick={() => setAmountOpen(false)}>
            {copy.ok}
          </Button>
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
      <div className="hg-stack" style={{ gap: 'var(--space-5)' }}>
        <ArtPick
          round
          columns={6}
          label={copy.artLabel}
          items={artKeys.map((k) => ({ key: k, src: illustrations[k] }))}
          itemLabel={(i) => copy.artNames[artKeys[i] ?? ''] ?? ''}
          value={art}
          onPick={(k) => setArt(k as CareArtKey)}
        />
        <ShortText
          label={copy.nameQ}
          placeholder={copy.namePlaceholder}
          value={name}
          onChange={setName}
          max={NAME_MAX}
        />
        <Toggle label={copy.yearly} checked={yearly} onChange={setYearly} />
        {/* 금액은 적는 사람만: 작은 글자 버튼 → 다음 시트 */}
        <div className="hg-row" style={{ justifyContent: 'space-between' }}>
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
