import { insertAsset, qk, setAssetShareDefault } from '@sweetwo/api';
import {
  assetChip,
  assetChipGroupArt,
  assetChipsOf,
  type AssetSide,
} from '@sweetwo/core';
import {
  BottomSheet,
  Chip,
  FormHero,
  FormScreen,
  FormSection,
  LineTabs,
  ListRow,
  QuestionSkeleton,
  SegChoice,
  ShortText,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { useLeaveConfirm } from '../../../shared/confirm';
import { money, useMask } from '../../../shared/mask';
import { NameChipGroups } from '../../../shared/name-chips';
import { toast } from '../../../shared/toast';
import { useBackOr } from '../../../shared/back-or';
import { copy } from '../copy';
import { assetSidePath } from '../groups';
import { useAssetGroups, useAssetsData, useRefreshAssets } from '../data';
import { assetFormReady, assetHero } from '../form-logic';
import { shareOptions, type ShareVis } from './f-03e-share';

type Owner = 'me' | 'partner' | 'joint';
type Sheet = 'visibility';

// F-03 자산·부채 추가 한 화면 입력(23, 2026-11-24 FormScreen). 예전 단계형(F-03a 유형 → b 이름 → c 금액 → d 명의 → e 공개 범위 → f~h 유형별)을 한 화면으로:
// 맨 위 요약 문장(“여행 적금 / 1,200만 원 입력할까요?”) + 자산·부채 밑줄 탭 + 종류 칩(묶음 → 세부 종류) + 이름 + 지금 금액(‘잘 모르겠어요’) + 명의
// + 접힌 선택 줄(파트너에게 보이기, 만기일, 월 납입액, 납입 회차, 금리) + 아래 “추가하기”.
// 공개 범위는 처음 한 번 직접 고름(asset_share_default 없음, 미리 고른 값 없음): 그때는 필수 섹션으로 펼쳐 보이고, 고른 값이 내 기본값이 되면 이후는 접힌 줄.
// 들어오는 곳이 종류를 미리 고른 채로 엶: F-01·F-02 빈 상태 칩(core 칩 표 하나, 2026-11-29)과 F-04a ‘통장 추가하기’ ?chip=(분석 entry chip), 탭 쪽 ?side=, 묶음 ?grp=
export function F03AssetAdd() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  // ‹는 온 곳으로. 바로 열렸으면(알림·딥링크) 아래 자리로(shared/back-or.ts)
  const goBack = useBackOr('/assets');
  const d = useAssetsData();
  const refresh = useRefreshAssets();
  const qc = useQueryClient();
  const { masked } = useMask();
  const chip = assetChip(params.get('chip'));
  const [side, setSide] = useState<AssetSide>(
    chip ? chip.side : params.get('side') === 'debt' ? 'debt' : 'asset',
  );
  const [grp, setGrp] = useState<string | null>(chip?.grp ?? params.get('grp'));
  const [kind, setKind] = useState<string | null>(chip?.kind ?? null);
  const [name, setName] = useState(chip?.name ?? '');
  // 칩 표(23 ‘자산·부채 칩 표’, 2026-11-30 F-01 빈 묶음 ‘+ … 추가’가 여는 자리): 고른 칩 key, ‘직접 고르기’로 묶음·세부 종류 칩을 펼쳤는지.
  // 묶음을 고른 채로 열면(?grp=, F-02 종류 목록 끝 ‘+ … 추가’) 처음부터 펼침
  const [chipKey, setChipKey] = useState<string | null>(chip?.key ?? null);
  const [manual, setManual] = useState(!chip && !!params.get('grp'));
  const [owner] = useState<Owner>('me');
  const [picked, setPicked] = useState<ShareVis | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [dupOk, setDupOk] = useState(false);
  const [saving, setSaving] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  const groups = useAssetGroups(side);
  const chipTable = assetChipsOf(side);
  // 분석 asset_added entry(홈 ‘추가’ 메뉴 ?from=home, 검색 ‘바로 하기’ ?from=palette, 종류 칩 ?chip=, 그 밖 자산 관리)
  const [entry, setEntry] = useState<'home' | 'assets' | 'palette' | 'chip'>(() => {
    if (params.get('chip')) return 'chip';
    const f = params.get('from');
    return f === 'home' || f === 'palette' ? f : 'assets';
  });

  if (d.loading || !d.couple || !d.space) return <QuestionSkeleton />;
  const solo = d.space.couple_state === 'solo';
  const defaultVis = d.me?.asset_share_default ?? null;
  const vis: ShareVis | null = picked ?? defaultVis;
  // 공개 범위는 내 명의일 때만(혼자 쓰기는 늘 모두). 처음이면(기본값 없음) 필수 섹션으로 펼침
  const showVis = !solo && owner === 'me';
  const firstVis = showVis && defaultVis === null;
  const g = grp ? groups.find((x) => x.key === grp) : undefined;
  const m = (v: number) => money(v, masked);
  const sameName = d.items.some((a) => a.name === name.trim());
  // 2026-12-21 사용자 결정 ‘파일 먼저 만들기’: 종류와 이름만 받는다(금액·명의·보조 값은 F-04 상세에서)
  const ready = assetFormReady({
    grp,
    kind,
    name,
    askVisibility: firstVis,
    visibility: vis,
    rateText: '',
    countText: '',
  });
  const close = () => setSheet(null);
  // 입력한 게 있는지(‹로 나갈 때 묻는 기준, 2026-12-04): 칩으로 열어 미리 채워진 값은 센 것에서 뺌
  const dirty =
    name.trim() !== (chip?.name ?? '') ||
    (grp ?? null) !== (chip?.grp ?? params.get('grp')) ||
    (kind ?? null) !== (chip?.kind ?? null);

  const pickSide = (s: AssetSide) => {
    if (s === side) return;
    setSide(s);
    setChipKey(null);
    setManual(false);
    setGrp(null);
    setKind(null);
    setName('');
  };
  const pickGroup = (key: string) => {
    setChipKey(null);
    setGrp(key);
    setKind(null);
    setName('');
    setDupOk(false);
  };
  const pickKind = (k: { key: string; name: string }) => {
    setChipKey(null);
    setKind(k.key);
    setName(k.key === 'other' ? '' : k.name);
    setDupOk(false);
  };

  const save = async () => {
    if (saving || !ready || !grp || !kind) return;
    if (sameName && !dupOk) return setDupOk(true); // 같은 이름이면 한 번 확인
    setSaving(true);
    try {
      const isFirst = d.items.length === 0 && d.sums.length === 0;
      // 명의는 ‘나’로 시작하고(상세에서 공동으로 바꿀 수 있다) 공개 범위는 전에 고른 기본값
      const v = solo ? 'all' : (vis ?? 'all');
      // 처음 고른 공개 범위 = 내 새 항목 기본값(서버도 첫 저장 행으로 정하지만 명시)
      if (!solo && defaultVis === null && vis) {
        await setAssetShareDefault(vis);
        void qc.invalidateQueries({ queryKey: qk.me });
      }
      await insertAsset({
        side,
        grp,
        kind,
        name: name.trim(),
        // 2026-12-21 사용자 결정 ‘파일 먼저 만들기’: 금액·만기 같은 상세는 F-04에서 넣는다(0원으로 시작)
        amount: 0,
        estimated: false,
        owner: 'person',
        owner_user_id: d.me?.id ?? null,
        visibility: v,
      });
      // 32 4-5 asset_added(2026-11-12 S8-07)
      track('asset_added', {
        kind:
          side === 'debt'
            ? 'debt'
            : grp === 'cash' || grp === 'deposit' || grp === 'subscription'
              ? 'account'
              : grp === 'invest' ||
                  grp === 'pension' ||
                  grp === 'insurance' ||
                  grp === 'real_estate'
                ? grp
                : 'other',
        entry,
        is_first: isFirst,
      });
      await refresh();
      toast(copy.fileMade(name.trim()));
      // 2026-12-21: 만든 파일이 있는 폴더(F-02)로 — 그 파일을 누르면 F-04에서 상세를 넣는다
      nav(assetSidePath(side), { replace: true });
    } catch {
      // 13 공통 상태 10번 저장 실패(2026-11-12 S8-16). 입력값은 그대로라 다시 누르면 됨
      toast(copy.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <FormScreen
        title={copy.formTitle[side]}
        onBack={() => leaveAsk.tryLeave(dirty, goBack)}
        hero={
          <FormHero
            lines={assetHero({
              name,
              money: m,
              what: copy.formWhat,
              ask: copy.formAddAsk,
              verb: copy.formVerb,
            })}
          />
        }
        primary={{ label: copy.save, disabled: !ready, loading: saving }}
        onSubmit={() => void save()}
      >
        <LineTabs<AssetSide>
          label={copy.sideLabel}
          value={side}
          onChange={pickSide}
          items={[
            { value: 'asset', label: copy.assetsLabel },
            { value: 'debt', label: copy.debtsLabel },
          ]}
        />
        {/* 2026-11-13 F-03q 입구: “큰 항목만 빠르게 입력하기 ›”. 2026-11-27 ‘버튼·색 정리’ 결정 6: 이동만 하는 한 줄은 목록 줄(ListRow nav, 15/400 ink-2 + ›) */}
        <div className="hg-list hg-list--plain">
          <ListRow label={copy.quickEntry} nav onClick={() => nav('/assets/quick')} />
        </div>
        <FormSection title={copy.formKindQ}>
          {/* 칩 표: 맨 위 ‘자주 쓰는 것’ 6개 + 끝 ‘직접 고르기’(묶음·세부 종류 칩을 펼침) + ‘더 보기’ 주제 묶음.
              칩을 고르면 그 묶음·종류·이름을 채움(F-04에서 고침, 분석 entry chip) */}
          <NameChipGroups
            label={copy.chipGroupLabel[side]}
            topTitle={copy.chipTopTitle}
            top={chipTable.top}
            groups={chipTable.groups.map((g) => ({ ...g, art: assetChipGroupArt(g.key) }))}
            selected={chipKey}
            onPick={(c) => {
              const picked = assetChip(c.key);
              if (!picked) return;
              setChipKey(picked.key);
              setManual(false);
              setGrp(picked.grp);
              setKind(picked.kind);
              setName(picked.name);
              setDupOk(false);
              setEntry('chip');
            }}
            tail={
              <Chip
                small
                selected={manual}
                aria-expanded={manual}
                onClick={() => {
                  setManual(true);
                  if (chipKey) {
                    setChipKey(null);
                    setGrp(null);
                    setKind(null);
                    setName('');
                  }
                }}
              >
                {copy.firstChipPick}
              </Chip>
            }
          />
          {manual && (
            <div className="hg-form__chips" role="group" aria-label={copy.groupLabel}>
              {groups.map((x) => (
                <Chip key={x.key} small selected={grp === x.key} onClick={() => pickGroup(x.key)}>
                  {x.name}
                </Chip>
              ))}
            </div>
          )}
          {manual && g && (
            <div className="hg-form__chips" role="group" aria-label={g.name}>
              {g.kinds.map((k) => (
                <Chip
                  key={k.id ?? k.key}
                  small
                  selected={kind === k.key && (k.key === 'other' || name === k.name)}
                  onClick={() => pickKind(k)}
                >
                  {k.name}
                </Chip>
              ))}
            </div>
          )}
        </FormSection>
        <FormSection title={copy.formNameQ}>
          <ShortText
            label={copy.formNameQ}
            value={name}
            onChange={(v) => {
              setName(v);
              setDupOk(false);
            }}
            max={20}
            autoFocus={false}
          />
          {sameName && dupOk && (
            <p className="hg-banner hg-banner--info" role="alert" style={{ margin: 0 }}>
              <span>{copy.sameName}</span>
            </p>
          )}
        </FormSection>
        {firstVis && (
          <FormSection title={copy.formVisQ}>
            <SegChoice<ShareVis>
              label={copy.formVisQ}
              items={shareOptions()}
              value={vis}
              onChange={setPicked}
            />
          </FormSection>
        )}
      </FormScreen>
      {leaveAsk.modal}
      {sheet === 'visibility' && (
        <BottomSheet title={copy.formVisQ} closeLabel={copy.close} onClose={close}>
          <SegChoice<ShareVis>
            label={copy.formVisQ}
            items={shareOptions()}
            value={vis}
            onChange={(v) => {
              setPicked(v);
              close();
            }}
          />
        </BottomSheet>
      )}
    </>
  );
}

