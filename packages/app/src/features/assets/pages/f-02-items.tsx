import type { Asset } from '@sweetwo/api';
import { daysBetween, formatDot, investSummary, partnerLabel, todayKst } from '@sweetwo/core';
import {
  AddRow,
  Badge,
  BottomSheet,
  Button,
  ChoiceCards,
  Icon,
  ListRow,
  PageHeader,
  SectionHeader,
} from '@sweetwo/ui';
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { moneyOrDash, useMask } from '../../../shared/mask';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { ownerOf, useAssetsData } from '../data';
import { assetGroupTitleArt } from '../group-art';
import {
  assetGroupOf,
  assetGroupSummaries,
  assetSideOf,
  type AssetGroupSummary,
} from '../groups';

const STALE_DAYS = 92; // 3개월 넘게 안 고친 줄 → “금액이 맞나요?”

type SortKey = 'name' | 'owner' | 'amount' | 'updated';
interface Sort {
  key: SortKey;
  asc: boolean;
}
const SORTS: SortKey[] = ['name', 'owner', 'amount', 'updated'];
// 처음 누르면: 글자는 가나다순, 금액·수정일은 큰·최근 순
const FIRST_ASC: Record<SortKey, boolean> = {
  name: true,
  owner: true,
  amount: false,
  updated: false,
};
const SORT_KEY = 'sweetwo.asset-sort';
const DEFAULT_SORT: Sort = { key: 'amount', asc: false };
const readSort = (): Sort => {
  try {
    const [key, dir] = (localStorage.getItem(SORT_KEY) ?? '').split(':');
    const k = SORTS.find((x) => x === key);
    return k ? { key: k, asc: dir === 'asc' } : DEFAULT_SORT;
  } catch {
    return DEFAULT_SORT;
  }
};
const saveSort = (s: Sort) => {
  try {
    localStorage.setItem(SORT_KEY, `${s.key}:${s.asc ? 'asc' : 'desc'}`);
  } catch {
    /* 이번 화면에만 */
  }
};

// F-02 폴더 열기(23 F-02, 2026-12-20 ‘폴더 재구성’, 예전 2026-11-30 ‘종류 목록’): F-01 폴더 카드를 누르면 그 side(자산/부채) 전체.
// 머리 ‹ + side 이름(“자산”/“부채”). side 안 모든 묶음(grp)을 섹션으로(묶음 머리 + 항목 줄 + ‘+ 파일 추가’).
// 줄 = 이름(+ 공개 범위, 대신 입력, 추정) / 명의, 수정일 / 금액 → F-04. 파트너 ‘총액만’은 한 줄(누를 수 없음).
// 정렬(이름, 명의, 금액, 수정일)은 기기에 기억(섹션 안에서만). 투자 묶음 맨 위 “안 판 수익”.
// `?grp=`는 그 묶음 폴더 하나(머리 제목 = 묶음 이름), `?side=`는 그 쪽 전체. 둘 다 없거나 모르면 F-01로
export function F02Items() {
  const nav = useNavigate();
  const goBack = useBackOr('/assets');
  const [params] = useSearchParams();
  // 2026-12-21 사용자 결정 ‘묶음 폴더’: `?grp=`는 그 묶음 폴더 하나만 연다(캘린더 만기일 등 옛 링크도 같은 화면).
  // `?side=`는 그 쪽 전체(파일을 막 만들었을 때처럼 묶음을 가리지 않고 볼 때)
  const openGrp = assetGroupOf(params.get('grp'));
  const side = assetSideOf(params.get('side')) ?? openGrp?.side ?? null;
  const d = useAssetsData();
  const { masked } = useMask();
  // 2026-12-21 사용자 결정: 자산 관리에서 아직 안 넣은 금액(0원)은 ‘-원’
  const m = (v: number) => moneyOrDash(v, masked);
  const today = todayKst();
  const [sort, setSort] = useState<Sort>(readSort);
  const [sortOpen, setSortOpen] = useState(false);
  if (!side) return <Navigate to="/assets" replace />;
  if (d.loading) return <LoadingFrame sub="detail" current="assets" />;
  const pickSort = (key: SortKey) => {
    const next = { key, asc: sort.key === key ? !sort.asc : FIRST_ASC[key] };
    setSort(next);
    saveSort(next);
  };
  const ko = new Intl.Collator('ko');
  const cmp = (a: Asset, b: Asset) => {
    const v =
      sort.key === 'name'
        ? ko.compare(a.name, b.name)
        : sort.key === 'owner'
          ? ko.compare(ownerOf(a, d).name, ownerOf(b, d).name)
          : sort.key === 'amount'
            ? a.amount - b.amount
            : a.updated_at.localeCompare(b.updated_at);
    return (sort.asc ? v : -v) || b.amount - a.amount;
  };
  // 묶음 폴더를 열었으면 머리 제목은 그 묶음 이름(“예금·적금”), side 전체면 “자산”/“부채”.
  // 파트너 합계 줄의 말은 늘 쪽 이름(“예빈님 자산 2개”)이라 따로 둔다
  const sideWord = side === 'asset' ? copy.assetsLabel : copy.debtsLabel;
  const sideName = openGrp ? openGrp.name : sideWord;
  const all = assetGroupSummaries(d.items, d.sums, side);
  const groups = openGrp ? all.filter((g) => g.key === openGrp.key) : all;
  const rowCount = groups.reduce((t, x) => t + x.rows.length, 0);
  const inv = investSummary(d.items, d.sums);

  const row = (a: Asset) => {
    const o = ownerOf(a, d);
    const mine = a.owner_user_id === d.me?.id;
    const updated = todayKst(new Date(a.updated_at)); // KST 날짜
    const stale = daysBetween(updated, today) > STALE_DAYS;
    return (
      <ListRow
        key={a.id}
        label={
          <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
            {a.name}
            {mine && a.visibility !== 'all' && (
              <Badge kind="temp">{copy.visShort[a.visibility]}</Badge>
            )}
            {a.estimated && <Badge kind="temp">{copy.estimatedTag}</Badge>}
          </span>
        }
        sub={
          stale
            ? copy.checkAmount
            : a.side === 'debt' && a.monthly_payment
              ? `${copy.monthlyRepay(m(a.monthly_payment))}, ${o.name}`
              : `${o.name}, ${copy.updated(formatDot(updated))}`
        }
        value={m(a.amount)}
        onClick={() => nav(`/assets/${a.id}`)}
      />
    );
  };

  // 묶음(grp) 하나 섹션: 묶음 머리(제목 + 대분류 그림 + 합계) → (투자면) 안 판 수익 줄 → 항목 줄 → 파트너 합계 → ‘+ 파일 추가’
  const section = (g: AssetGroupSummary) => {
    const sorted = [...g.rows].sort(cmp);
    return (
      <section key={g.key} className="hg-stack" aria-label={g.name}>
        {/* 묶음 합계(F-01 폴더 합계의 한 부분, 내 ‘숨기기’ 포함 H3). 제목 앞 20px 대분류 그림(2026-12-18) */}
        <SectionHeader lead={assetGroupTitleArt(side, g.key)} title={g.name} count={m(g.total)} />
        <div className="hg-list">
          {g.key === 'invest' && inv.gain !== null && inv.gain !== 0 && (
            // 9번 투자 묶음 줄(누를 수 없음): “안 판 수익 +200만 원(+25%)”. 보조 정보 줄(2026-11-27 강약 기준 2차)
            <div className="hg-gainrow">
              <span>{copy.investGainLabel}</span>
              <span>
                {copy.investGain(`${inv.gain > 0 ? '+' : '−'}${m(Math.abs(inv.gain))}`, inv.gainPct)}
              </span>
            </div>
          )}
          {sorted.map(row)}
          {g.partner && (
            <ListRow
              label={
                <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
                  {copy.partnerSum(partnerLabel(d.couple?.partnerName), sideWord, g.partner.n)}
                  <Badge kind="temp">{copy.partnerPill}</Badge>
                </span>
              }
              value={m(g.partner.total)}
            />
          )}
        </div>
        {/* 폴더 안 ‘+ 파일 추가’: 그 묶음(grp)을 고른 채 F-03(?grp=) */}
        <AddRow
          block
          className="hg-addrow--file"
          label={copy.addFileRow}
          onClick={() => nav(`/assets/new?side=${side}&grp=${g.key}`)}
        />
      </section>
    );
  };

  const body = (
    <div key="g" className="hg-stack hg-detail">
      <PageHeader title={sideName} backLabel={copy.back} onBack={goBack} />
      {/* 못 불러오면 F-01과 같은 오류 카드 + ‘다시 시도’(2026-11-12 QA 8구간 S8-04) */}
      {d.failed && (
        <div className="hg-card hg-stack">
          <p className="hg-card__meta">{copy.loadFailed}</p>
          <Button variant="primary" onClick={d.retry}>
            {copy.retry}
          </Button>
        </div>
      )}
      {/* 2026-11-24 정렬 글자 버튼 “금액순 ⌄” 하나 → 시트(고른 것을 다시 고르면 반대로). 항목이 둘 이상일 때만 */}
      {rowCount > 1 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            variant="link"
            aria-haspopup="dialog"
            aria-label={copy.sortDir(copy.sortName[sort.key], sort.asc)}
            onClick={() => setSortOpen(true)}
          >
            {copy.sortName[sort.key]}
            <Icon name="chevron-down" size={16} />
          </Button>
        </div>
      )}
      {/* side 안 모든 묶음 섹션. 비어 있으면 ‘+ 파일 추가’ 한 줄(F-03 그 side 고른 채) */}
      {groups.length > 0 ? (
        groups.map(section)
      ) : (
        <AddRow
          block
          className="hg-addrow--file"
          label={copy.addFileRow}
          onClick={() => nav(`/assets/new?side=${side}`)}
        />
      )}
      {sortOpen && (
        <BottomSheet title={copy.sortLabel} onClose={() => setSortOpen(false)}>
          <ChoiceCards<SortKey>
            label={copy.sortLabel}
            value={sort.key}
            onChange={pickSort}
            onPick={() => setSortOpen(false)}
            shortcuts={false}
            options={SORTS.map((k) => ({
              value: k,
              label: copy.sortName[k],
              sub: k === sort.key ? copy.sortHow[k][sort.asc ? 'asc' : 'desc'] : undefined,
            }))}
          />
        </BottomSheet>
      )}
    </div>
  );
  return <MainFrame sub="detail" current="assets" columns={[body]} />;
}
