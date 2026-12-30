import { insertCareDays, qk, updateCareDay, type CareDay } from '@sweetwo/api';
import { CARE_ART_KEYS, careArtKey, quickChips, type CareArtKey } from '@sweetwo/core';
import {
  AmountInput,
  BottomSheet,
  Button,
  Icon,
  SegChoice,
  IconPick,
  Illustration,
  ShortText,
  hasIllustration,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { money, useMask } from '../../shared/mask';
import { PersonDot } from '../../shared/person';
import { toast } from '../../shared/toast';
import { copy } from './copy';
import { trackCareShared, useMe, usePartner, useSpace } from './data';

const NAME_MAX = 20;

/**
 * 날짜를 눌러 바로 넣는 일정 시트(24 Y-04 3번, 2026-12-28 사용자 결정 “일자를 누르면 바텀 시트로
 * 아이콘과 무슨 일정인지, 매년 돌아오는지를 입력받아… 언제인지는 받을 필요 없음 지정된 날짜로 들어온 거니까”).
 *
 * - 날짜는 누른 그 날(`date`)이라 묻지 않는다.
 * - ‘매년 돌아와요’는 **기본 꺼짐**(같은 날 결정, 예전 추가 화면은 켜짐이 기본이었다).
 * - 금액은 작은 글자 버튼 → 다음 시트에서만 받는다(대부분은 적지 않는다).
 * 2026-12-28 사용자 결정 ‘추가 삭제 수정은 캘린더에서 일자 클릭했을 때 나오는 바텀 시트로 모두 해결’:
 * `care`를 주면 고치기 모드(값이 채워지고 주 버튼 ‘저장하기’). 화면을 옮기지 않는다
 * (지우기는 그 날 목록의 줄 오른쪽 ✕ 하나뿐이다 — 2026-12-28 사용자 결정 ‘항목 지우기 제거’)
 */
export function CareAddSheet({
  date,
  title,
  titleLabel,
  care,
  onClose,
  onBack,
  onAdded,
}: {
  /** 넣을 날(YYYY-MM-DD, 누른 날짜) */
  date: string;
  /** 시트 보이는 제목(“10/20(화)”, core `formatSlashDow`, 2026-12-29 날짜 표기 통일) */
  title: string;
  /** 시트 화면 읽기 이름(“10월 20일 화요일”, aria는 긴 꼴) */
  titleLabel?: string;
  /** 주면 고치기 모드(그 일정) */
  care?: CareDay;
  onClose: () => void;
  /** 앞 시트(그 날 일정)에서 들어왔으면 되돌아가는 길(아래 ‘이전’ 버튼, 2026-12-28 앱 공통) */
  onBack?: () => void;
  onAdded?: () => void;
}) {
  const qc = useQueryClient();
  const { masked } = useMask();
  const artKeys = CARE_ART_KEYS.filter((k) => hasIllustration(k));
  const [art, setArt] = useState<CareArtKey>(care ? careArtKey(care) : 'heart');
  /** 이모지 고르는 둘째 시트(2026-12-28 사용자 결정 ‘이모지 변경 버튼을 두어서 전체 이모지 따로’) */
  const [artOpen, setArtOpen] = useState(false);
  const [name, setName] = useState(care?.name ?? '');
  const [amount, setAmount] = useState<number | null>(care && care.budget > 0 ? care.budget : null);
  /** 금액은 글자 버튼을 눌렀을 때만 받는 둘째 시트 */
  const [amountOpen, setAmountOpen] = useState(false);
  /**
   * 2026-12-28 사용자 결정 ‘파트너 일정인지 내 일정인지 구분하는 게 없는 듯’:
   * 일정에도 주인을 둔다(`care_day.carer`: 내 쪽 / 파트너 쪽 / 같이, 기본 ‘같이’).
   * 고르기는 줄 주인(W-01e)과 같은 순서·모양 — 본인 → 파트너 → 같이, 이름 앞 프로필 사진
   */
  const me = useMe();
  const partner = usePartner();
  const space = useSpace();
  const mySide = me.data?.side === 'bride' ? 'bride' : 'groom';
  const theirSide = mySide === 'bride' ? 'groom' : 'bride';
  // 기본은 본인(2026-12-28 사용자 결정 ‘냥 댕 같이에서 디폴트는 본인으로’, 줄 주인 기본값과 같음)
  const [carer, setCarer] = useState<'groom' | 'bride' | 'together'>(
    care?.carer ?? (me.data?.side === 'bride' ? 'bride' : 'groom'),
  );
  const [saving, setSaving] = useState(false);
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
          await updateCareDay(care.id, {
            name: name.trim(),
            art_key: art,
            budget: amount ?? 0,
            carer,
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
            carer,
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
      titleLabel={titleLabel}
      closeLabel={copy.back}
      onClose={onClose}
      // 2026-12-28 사용자 결정 ‘금액 메모하기는 바텀 시트 제목 줄 오른쪽에 금액 아이콘으로’.
      // 2026-12-30 승인 시안: 동전 그림이 먼저, 비어 있으면 “금액 메모” 글자, 정했으면 금액(가림 그대로)
      headAction={
        <button
          type="button"
          className="hg-careamount__btn"
          aria-label={copy.amountLink}
          onClick={() => setAmountOpen(true)}
        >
          <Illustration name="coin-won" />
          {amount !== null ? <b>{money(amount, masked)}</b> : <span>{copy.amountMemo}</span>}
        </button>
      }
      actions={
        // 2026-12-28 사용자 결정 ‘시트 안에서 들어온 자리에는 이전 버튼’(앱 공통): 확인 버튼 옆에 둔다
        onBack ? (
          <div className="hg-sheet__pair">
            <Button variant="secondary" onClick={onBack}>
              {copy.prev}
            </Button>
            <Button variant="primary" disabled={!ready} loading={saving} onClick={save}>
              {care ? copy.save : copy.addDone}
            </Button>
          </div>
        ) : (
          <Button variant="primary" block disabled={!ready} loading={saving} onClick={save}>
            {care ? copy.save : copy.addDone}
          </Button>
        )
      }
    >
      {/* 2026-12-28 사용자 결정 ‘각 항목마다 소제목’ + ‘영역 간 거리 다른 곳이랑 맞춰 줘’:
          시트 영역 사이 24, 소제목과 내용 사이 12(바탕 기준·FormScreen과 같게) */}
      <div className="hg-stack" style={{ gap: 'var(--space-6)' }}>
        <div className="hg-stack" style={{ gap: 'var(--space-3)' }}>
          <p className="hg-form__qtitle">{copy.nameQ}</p>
          {/* 그림은 이름 칸 앞에 붙인 네모 버튼(따로 떠 있던 ‘그림 바꾸기’ 버튼 대신) */}
          <div className="hg-careart">
            <button
              type="button"
              className="hg-careart__btn"
              aria-label={copy.artChange}
              onClick={() => setArtOpen(true)}
            >
              <Illustration name={art} />
              {/* 2026-12-30 승인 시안: 바꿀 수 있는 자리라는 표시 — 오른쪽 아래 작은 원 안 연필 */}
              <span className="hg-careart__pencil" aria-hidden="true">
                <Icon name="pencil" size={16} />
              </span>
            </button>
            <ShortText
              label={copy.nameQ}
              placeholder={copy.namePlaceholder}
              value={name}
              onChange={setName}
              max={NAME_MAX}
            />
          </div>
        </div>
        {/* 누구 일정인지(2026-12-28). 합류한 두 사람일 때만 고른다 */}
        {space.data?.couple_state === 'connected' && (
          <div className="hg-stack" style={{ gap: 'var(--space-3)' }}>
            <p className="hg-form__qtitle">{copy.carerQ}</p>
            <SegChoice
              label={copy.carerQ}
              variant="buttons"
              items={[
                {
                  value: mySide,
                  label: me.data?.nickname || copy.carerMeFallback,
                  art: (
                    <PersonDot
                      name={me.data?.nickname || copy.carerMeFallback}
                      starter={!!me.data?.id && space.data?.created_by === me.data.id}
                      userId={me.data?.id}
                      size="sm"
                    />
                  ),
                },
                {
                  value: theirSide,
                  label: partner.data?.nickname || copy.carerPartnerFallback,
                  art: (
                    <PersonDot
                      name={partner.data?.nickname || copy.carerPartnerFallback}
                      starter={!!partner.data?.id && space.data?.created_by === partner.data.id}
                      userId={partner.data?.id}
                      size="sm"
                    />
                  ),
                },
                { value: 'together' as const, label: copy.carerTogether },
              ]}
              value={carer}
              onChange={(v) => setCarer(v)}
            />
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
