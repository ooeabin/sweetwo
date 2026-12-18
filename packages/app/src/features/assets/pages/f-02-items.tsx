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
import { money, useMask } from '../../../shared/mask';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { ownerOf, useAssetsData } from '../data';
import { assetGroupTitleArt } from '../group-art';
import { assetGroupOf, assetGroupSummaries } from '../groups';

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

// F-02 종류 목록(23 F-02, 2026-11-30 ‘A안 한 장 목록’): F-01 종류 줄을 누르면 그 종류(grp) 항목만. 머리 ‹ + 종류 이름.
// 줄 = 이름(+ 공개 범위, 대신 입력, 추정) / 명의, 수정일 / 금액 → F-04. 파트너 ‘총액만’은 한 줄(누를 수 없음).
// 정렬(이름, 명의, 금액, 수정일)은 기기에 기억. 투자 종류 맨 위 “안 판 수익”. 끝 ‘+ 자산 추가’ / ‘+ 부채 추가’(그 종류를 고른 채 F-03).
// 옛 주소(/assets/items, ?side=)와 모르는 종류·빈 종류는 F-01로
export function F02Items() {
  const nav = useNavigate();
  const goBack = useBackOr('/assets');
  const [params] = useSearchParams();
  const grp = assetGroupOf(params.get('grp'));
  const d = useAssetsData();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  const today = todayKst();
  const [sort, setSort] = useState<Sort>(readSort);
  const [sortOpen, setSortOpen] = useState(false);
  if (!grp) return <Navigate to="/assets" replace />;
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
  const side = grp.side;
  const sideName = side === 'asset' ? copy.assetsLabel : copy.debtsLabel;
  const g = assetGroupSummaries(d.items, d.sums, side).find((x) => x.key === grp.key);
  // 마지막 항목을 지웠거나 옮겨 빈 종류가 되면 한 장 목록으로(F-01이 빈 종류 줄을 그리지 않음)
  if (!d.failed && !g) return <Navigate to="/assets" replace />;
  const rows = g ? [...g.rows].sort(cmp) : [];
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

  const body = (
    <div key="g" className="hg-stack hg-detail">
      <PageHeader title={grp.name} backLabel={copy.back} onBack={goBack} />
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
      {g && rows.length > 1 && (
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
      {g && (
        <section className="hg-stack" aria-label={grp.name}>
          {/* 종류 합계(F-01 줄 금액과 같음, 내 ‘숨기기’ 포함 H3). 제목 앞 20px 대분류 그림(2026-12-18, 항목 줄은 같은 종류라 그림 없이) */}
          <SectionHeader
            lead={assetGroupTitleArt(side, grp.key)}
            title={grp.name}
            count={m(g.total)}
          />
          <div className="hg-list">
            {grp.key === 'invest' && inv.gain !== null && inv.gain !== 0 && (
              // 9번 투자 묶음 줄(누를 수 없음): “안 판 수익 +200만 원(+25%)”. 보조 정보 줄(2026-11-27 강약 기준 2차)
              <div className="hg-gainrow">
                <span>{copy.investGainLabel}</span>
                <span>
                  {copy.investGain(
                    `${inv.gain > 0 ? '+' : '−'}${m(Math.abs(inv.gain))}`,
                    inv.gainPct,
                  )}
                </span>
              </div>
            )}
            {rows.map(row)}
            {g.partner && (
              <ListRow
                label={
                  <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
                    {copy.partnerSum(partnerLabel(d.couple?.partnerName), sideName, g.partner.n)}
                    <Badge kind="temp">{copy.partnerPill}</Badge>
                  </span>
                }
                value={m(g.partner.total)}
              />
            )}
          </div>
          {/* 끝 ‘+ 자산 추가’ / ‘+ 부채 추가’: 그 종류를 고른 채 F-03(?grp=) */}
          <AddRow
            block
            label={side === 'debt' ? copy.addDebtRow : copy.addAssetRow}
            onClick={() => nav(`/assets/new?side=${side}&grp=${grp.key}`)}
          />
        </section>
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
