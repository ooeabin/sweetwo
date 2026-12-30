import type { Asset } from '@sweetwo/api';
import { daysBetween, investSummary, partnerLabel, quickChips, todayKst } from '@sweetwo/core';
import {
  AddRow,
  AmountInput,
  Badge,
  BottomSheet,
  Button,
  Chip,
  ChoiceCards,
  Icon,
  Illustration,
  ListRow,
  Menu,
  PageHeader,
  SectionHeader,
  ShortText,
  Toggle,
} from '@sweetwo/ui';
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { insertAsset, trashAsset } from '@sweetwo/api';
import { PersonDot } from '../../../shared/person';
import { useBackOr } from '../../../shared/back-or';
import { useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { toast } from '../../../shared/toast';
import { money, useMask } from '../../../shared/mask';
import { LoadingFrame, MainFrame } from '../../frame';
import { AssetAmountSheet } from '../amount-sheet';
import { copy } from '../copy';
import { addEmptyFolder, dropEmptyFolder } from '../empty-folders';
import { canEdit, ownerOf, useAssetGroups, useAssetsData, useRefreshAssets } from '../data';
import { assetGroupOf, assetGroupSummaries, assetSideOf, type AssetGroupSummary } from '../groups';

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
  const [params] = useSearchParams();
  // 사람 칩으로 들어왔으면 ‹도 그 칩이 골라진 F-01로(2026-12-21 제보 “폴더 들어갔다 나오면 전체 탭으로 옮겨져 있음”)
  const goBack = useBackOr(params.get('who') ? `/assets?who=${params.get('who')}` : '/assets');
  // 2026-12-21 사용자 결정 ‘묶음 폴더’: `?grp=`는 그 묶음 폴더 하나만 연다(캘린더 만기일 등 옛 링크도 같은 화면).
  // `?side=`는 그 쪽 전체(파일을 막 만들었을 때처럼 묶음을 가리지 않고 볼 때)
  const openGrp = assetGroupOf(params.get('grp'));
  const side = assetSideOf(params.get('side')) ?? openGrp?.side ?? null;
  // 2026-12-21 사용자 결정 “개인 프로필 탭을 통해 들어간 경우에는 프로필 안 보여도 됨”:
  // F-01의 사람 칩으로 들어오면 그 사람 파일만 보이고(아래 filter) 파일 그림 위 프로필 사진은 두지 않는다
  const whoParam = params.get('who');
  const who = whoParam === 'me' || whoParam === 'partner' ? whoParam : null;
  const d = useAssetsData();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  const today = todayKst();
  const [sort, setSort] = useState<Sort>(readSort);
  const [sortOpen, setSortOpen] = useState(false);
  /**
   * 파일 추가 시트(2026-12-22 사용자 결정 “파일 추가 누르면 각 폴더에 해당하는 파일들 카테고리 중에서 고르게 하자,
   * 마찬가지로 바텀 시트, 직접 입력 빼고는 이미 고른 항목들은 없어지고”)
   */
  const [fileSheet, setFileSheet] = useState(false);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  /**
   * 2026-12-22 사용자 결정 “공개 범위가 없으니까 사실상 금액밖에 받는 게 없는데 바텀 시트로 할까, 화면 넘기지 말고”:
   * 종류를 고르면 같은 시트에서 금액까지 받고 그 자리에서 파일을 만든다(화면을 넘기지 않는다)
   */
  const [pick, setPick] = useState<{ kind: string; name: string } | null>(null);
  const [amountDraft, setAmountDraft] = useState<number | null>(null);
  // 새 파일을 만들 때 파트너에게 숨길지(2026-12-22, 기본 꺼짐)
  const [hideNew, setHideNew] = useState(false);
  /**
   * 2026-12-22 사용자 결정 “이미 입력된 파일 클릭했을 때도 화면 넘어가지 않고 바텀 시트로 동일하게”:
   * 파일을 누르면 상세로 넘어가지 않고 같은 금액 시트가 뜬다(이름·종류별 값·지우기는 그 시트의 ‘자세히 보기’)
   */
  const [editing, setEditing] = useState<Asset | null>(null);
  const kinds = useAssetGroups(side ?? 'asset');
  // 2026-12-21 사용자 결정 “폴더 삭제 가능해야 함”: 폴더 안 내 파일을 모두 휴지통으로 보낸다
  const [busy, setBusy] = useState(false);
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody, busy });
  const refresh = useRefreshAssets();
  if (!side) return <Navigate to="/assets" replace />;
  // 2026-12-22: 뼈대도 실제 화면(파일 타일 그리드)과 같은 모양으로
  if (d.loading) return <LoadingFrame sub="detail" current="assets" shape="files" />;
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
  const meId = d.me?.id ?? '';
  const seen =
    who === null
      ? d.items
      : d.items.filter((a) =>
          who === 'me'
            ? a.owner === 'joint' || a.owner_user_id === meId
            : a.owner === 'joint' || (a.owner_user_id !== null && a.owner_user_id !== meId),
        );
  const all = assetGroupSummaries(seen, who === 'me' ? [] : d.sums, side);
  const groups = openGrp ? all.filter((g) => g.key === openGrp.key) : all;
  const rowCount = groups.reduce((t, x) => t + x.rows.length, 0);
  const inv = investSummary(d.items, d.sums);
  // 이 폴더에서 내가 지울 수 있는 파일(파트너 ‘총액만’ 줄은 지울 수 없다)
  const mineInFolder = openGrp
    ? groups.flatMap((g) => g.rows).filter((a) => canEdit(a, d.me?.id))
    : [];
  // 아직 파일이 없는 폴더인가(2026-12-22 ‘폴더만 추가’, 이 기기에 적어 둔 빈 폴더)
  const emptyHere = !!openGrp && groups.every((g) => g.rows.length === 0);

  /** 이 폴더에 이미 있는 종류(직접 입력은 여러 개 만들 수 있어 빼지 않는다) */
  const usedKinds = openGrp
    ? d.items.filter((a) => a.side === side && a.grp === openGrp.key).map((a) => a.kind)
    : [];
  const folderKinds = openGrp
    ? (kinds.find((g) => g.key === openGrp.key)?.kinds ?? []).filter(
        (k) => k.key === 'other' || !usedKinds.includes(k.key),
      )
    : [];
  const openAdd = () => {
    // 묶음을 모아 보는 `?side=`에서는 폴더가 여럿이라 폴더 홈의 폴더 고르기 시트로(2026-12-30 F-03 화면 없앰)
    if (!openGrp) {
      nav(`/assets?add=${side}`);
      return;
    }
    setNameDraft(null);
    setPick(null);
    setAmountDraft(null);
    setHideNew(false);
    setFileSheet(true);
  };
  /** 이미 있는 파일을 누르면 금액 시트로(화면을 넘기지 않는다) */
  const openEdit = (a: Asset) => {
    // 파트너 명의는 보기만이라 예전처럼 상세로(거기서 ‘볼 수만 있어요’를 알려 준다)
    if (!canEdit(a, d.me?.id)) return nav(`/assets/${a.id}`);
    setEditing(a);
  };
  /** 고른 종류·이름·금액으로 파일 하나를 만든다(시트 안에서 끝나고 화면은 그대로) */
  const makeFile = () => {
    if (!openGrp || busy || !pick || !amountDraft) return;
    const clean = pick.name.trim();
    if (!clean) return;
    void (async () => {
      setBusy(true);
      try {
        await insertAsset({
          side,
          grp: openGrp.key,
          kind: pick.kind,
          name: clean,
          amount: amountDraft,
          estimated: false,
          owner: 'person',
          owner_user_id: d.me?.id ?? null,
          // 2026-12-22 ‘만들 때 숨기기 토글’: 켜 두면 파트너 화면에서 안 보인다
          visibility: hideNew ? 'private' : 'all',
        });
        await refresh();
        setFileSheet(false);
      } catch {
        toast(copy.saveFailed);
      } finally {
        setBusy(false);
      }
    })();
  };

  /**
   * 파일 한 장(2026-12-21 사용자 결정 “폴더로 클릭해서 들어가면 항목들이 파일 형태로 보여야 함”):
   * 폴더 타일(F-01)과 같은 리듬의 세로 타일 — 파일 그림 60px + 이름(15/700) + 금액(13 slate) + 꼬리표 한 줄
   */
  const file = (a: Asset) => {
    const o = ownerOf(a, d);
    const updated = todayKst(new Date(a.updated_at)); // KST 날짜
    const stale = daysBetween(updated, today) > STALE_DAYS;
    // 2026-12-22 사용자 결정 ‘숨김 파일은 이 리스트에서 티 나게’: 그림을 흐리게 + ‘숨김’ 배지
    const hidden = a.visibility === 'private' && a.owner_user_id === d.me?.id;
    const tags = [a.estimated ? copy.estimatedTag : null, stale ? copy.checkAmount : null].filter(
      Boolean,
    );
    return (
      <button
        key={a.id}
        type="button"
        className={hidden ? 'hg-file is-hidden' : 'hg-file'}
        aria-label={`${a.name} ${m(a.amount)}, ${o.name}${hidden ? `, ${copy.hiddenTag}` : ''}`}
        onClick={() => openEdit(a)}
      >
        <span className="hg-file__art">
          <Illustration name="hub-file" />
          {/* 2026-12-22 사용자 결정 ‘숨김은 파일 안에 보여 주면 좋을 듯, 아이콘도 좋고 색상을 바꿔도 좋고’:
              파일 그림 왼쪽 아래에 눈 가림 아이콘(이름은 버튼 이름이 함께 읽어 준다) */}
          {hidden && (
            <span className="hg-file__hide" aria-hidden="true">
              <Icon name="eye-off" size={16} />
            </span>
          )}
          {/* 2026-12-21 사용자 결정 “파일 내에서 구분해 줘도 될 듯”: 누구 것인지 파일 그림 위에 작은 프로필 사진
              (공동 명의는 둘 다). 글 줄은 늘리지 않는다 */}
          {who === null && (
            <span className="hg-file__who hg-avatars" aria-hidden="true">
              {(a.owner === 'joint' || a.owner_user_id === d.me?.id) && (
                <PersonDot
                  name={d.couple?.myName ?? ''}
                  starter={d.me?.id === d.space?.created_by}
                  userId={d.me?.id ?? ''}
                  size="sm"
                />
              )}
              {(a.owner === 'joint' ||
                (a.owner_user_id !== null && a.owner_user_id !== d.me?.id)) && (
                <PersonDot
                  name={partnerLabel(d.couple?.partnerName)}
                  starter={d.partnerProfile?.id === d.space?.created_by}
                  userId={d.partnerProfile?.id ?? ''}
                  size="sm"
                />
              )}
            </span>
          )}
        </span>
        <span className="hg-file__name">{a.name}</span>

        <span className="hg-file__value">{m(a.amount)}</span>
        {tags.length > 0 && <span className="hg-file__tag">{tags.join(', ')}</span>}
      </button>
    );
  };

  // 묶음(grp) 하나 섹션: 묶음 머리(제목 + 대분류 그림 + 합계) → (투자면) 안 판 수익 줄 → 항목 줄 → 파트너 합계 → ‘+ 파일 추가’
  const section = (g: AssetGroupSummary) => {
    const sorted = [...g.rows].sort(cmp);
    return (
      <section key={g.key} className="hg-stack" aria-label={g.name}>
        {/* 2026-12-21 사용자 결정 “이모지는 없애자 / 제목이 헤더에 있는 제목이랑 반복됨”:
            폴더 하나를 열었으면 묶음 머리를 두지 않는다(머리 제목이 곧 폴더 이름, 합계는 머리 보조 줄).
            여러 묶음을 모아 보는 `?side=`에서만 묶음 머리를 두고, 대분류 그림은 두지 않는다 */}
        {!openGrp && <SectionHeader title={g.name} count={m(g.total)} />}
        <div className="hg-files">
          {sorted.map(file)}
          {/* 폴더 안 ‘+ 파일 추가’(2026-12-22 사용자 결정): 그 폴더의 종류를 바텀 시트로 고른다.
              묶음을 모아 보는 `?side=`에서는 폴더가 여럿이라 폴더 홈의 폴더 고르기 시트로(2026-12-30 F-03 화면 없앰) */}
          <AddRow
            className="hg-folderadd"
            art="hub-file"
            label={copy.addFileRow}
            expanded={openGrp ? fileSheet : undefined}
            onClick={openGrp ? openAdd : () => nav(`/assets?add=${side}`)}
          />
        </div>
        <div className="hg-list">
          {g.key === 'invest' && inv.gain !== null && inv.gain !== 0 && (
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
      </section>
    );
  };

  const body = (
    <div key="g" className="hg-stack hg-detail">
      <PageHeader
        title={
          // 2026-12-21 사용자 결정 “헤더 제목 옆에 폴더 이모지 넣어 줘”(자산 노랑 / 부채 하늘색)
          openGrp ? (
            <span className="hg-headfolder">
              <Illustration name={side === 'debt' ? 'hub-debts-folder' : 'hub-assets-folder'} />
              {sideName}
            </span>
          ) : (
            sideName
          )
        }
        backLabel={copy.back}
        onBack={goBack}
        action={
          // 2026-12-21 사용자 결정 “폴더 삭제 가능해야 함”: 묶음 폴더를 열었고 내가 지울 수 있는 파일이 있을 때만
          // 2026-12-22 ‘폴더만 추가’: 파일이 없는 폴더(이 기기에 적어 둔 빈 폴더)도 지울 수 있다
          openGrp && (mineInFolder.length > 0 || emptyHere) ? (
            <Menu
              label={copy.menu}
              actions={[
                {
                  label: copy.folderRemove,
                  danger: true,
                  onSelect: () =>
                    // 2026-12-22 ‘추가·삭제 흐름 정리’: 폴더를 지우면 그 안 파일이 다 사라지니 제목에 개수를 적는다
                    removeAsk.ask(
                      emptyHere
                        ? copy.folderName(openGrp.name)
                        : copy.folderRemoveName(openGrp.name, mineInFolder.length),
                      () => {
                        void (async () => {
                          if (busy) return;
                          setBusy(true);
                          try {
                            for (const a of mineInFolder) await trashAsset(a.id);
                            // 빈 폴더(이 기기 기록)도 함께 지운다
                            dropEmptyFolder(d.space?.id, { side, grp: openGrp.key });
                            await refresh();
                            toast(copy.folderRemoved(openGrp.name));
                            nav('/assets', { replace: true });
                          } catch {
                            toast(copy.saveFailed);
                          } finally {
                            setBusy(false);
                          }
                        })();
                      },
                    ),
                },
              ]}
            />
          ) : undefined
        }
      />
      {removeAsk.modal}
      {/* 못 불러오면 F-01과 같은 오류 카드 + ‘다시 시도’(2026-11-12 QA 8구간 S8-04) */}
      {d.failed && (
        <div className="hg-card hg-stack">
          <p className="hg-card__meta">{copy.loadFailed}</p>
          <Button variant="primary" onClick={d.retry}>
            {copy.retry}
          </Button>
        </div>
      )}
      {/* 폴더 합계(왼쪽 13 slate) + 정렬 글자 버튼(오른쪽, 항목이 둘 이상일 때만).
          2026-12-21 사용자 결정 “헤더에 금액 넣는 건 이상하다”: 합계는 머리가 아니라 이 줄에 둔다 */}
      {(openGrp || rowCount > 1) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 32,
          }}
        >
          {openGrp ? (
            <span className="hg-sechead__count">{m(groups[0]?.total ?? 0)}</span>
          ) : (
            <span />
          )}
          {rowCount > 1 && (
            <Button
              variant="link"
              aria-haspopup="dialog"
              aria-label={copy.sortDir(copy.sortName[sort.key], sort.asc)}
              onClick={() => setSortOpen(true)}
            >
              {copy.sortName[sort.key]}
              <Icon name="chevron-down" size={16} />
            </Button>
          )}
        </div>
      )}
      {/* side 안 모든 묶음 섹션. 비어 있으면 ‘+ 파일 추가’ 한 줄(F-03 그 side 고른 채) */}
      {groups.length > 0 ? (
        groups.map(section)
      ) : (
        // 2026-12-22 ‘폴더만 추가’: 방금 만든 빈 폴더를 열면 여기서 첫 파일을 넣는다(그 묶음을 고른 채 F-03)
        <div className="hg-files">
          <AddRow
            className="hg-folderadd"
            art="hub-file"
            label={copy.addFileRow}
            expanded={fileSheet}
            onClick={openAdd}
          />
        </div>
      )}
      {editing && (
        <AssetAmountSheet
          asset={editing}
          onClose={() => setEditing(null)}
          onSaved={refresh}
          // 2026-12-23 사용자 결정 “하나 남은 파일을 지웠는데 폴더도 같이 지워지네”: 폴더는 그대로 남긴다
          onRemoved={(gone) => {
            if (d.items.some((x) => x.id !== gone.id && x.side === gone.side && x.grp === gone.grp))
              return;
            addEmptyFolder(d.space?.id, { side: gone.side, grp: gone.grp });
          }}
          partnerName={d.couple?.partnerName ?? ''}
          canHide={
            !!d.couple?.joined && editing.owner !== 'joint' && editing.owner_user_id === d.me?.id
          }
        />
      )}
      {fileSheet && openGrp && (
        <BottomSheet
          // 한 시트 안에서 종류 → (직접 입력이면 이름) → 금액 순서로 받는다(2026-12-22 ‘화면 넘기지 말고’)
          // 2026-12-29 사용자 결정: 금액 단계 제목은 “{고른 칩 이름 또는 입력한 이름} 금액”(“여행 준비 펀드 금액”)
          title={
            pick
              ? copy.fileAmountTitle(pick.name.trim())
              : nameDraft === null
                ? copy.fileQ
                : copy.nameTitle
          }
          closeLabel={copy.close}
          onClose={() => setFileSheet(false)}
          // 2026-12-22 사용자 결정 “얼마 입력할까요? 타이틀이 스페이스 비트윈된 위치에 숨기기 토글”:
          // 만들 때 바로 파트너에게 숨길지 정한다(기본 꺼짐)
          headAction={
            pick ? (
              <Toggle label={copy.hideLabel} checked={hideNew} onChange={setHideNew} />
            ) : undefined
          }
          actions={
            // 2026-12-28 사용자 결정 ‘확인 버튼 옆에 이전 버튼’: 종류 고르기로 돌아가는 길
            pick ? (
              <div className="hg-sheet__pair">
                <Button
                  variant="secondary"
                  onClick={() => {
                    // 2026-12-29 사용자 결정: 직접 입력이면 이름 단계로 돌아가 이름만 고쳐도 금액은 그대로 둔다.
                    // 칩으로 고른 종류는 종류 고르기로 돌아가니 금액을 비운다(다른 종류로 새지 않게)
                    if (pick.kind !== 'other') setAmountDraft(null);
                    setPick(null);
                  }}
                >
                  {copy.prev}
                </Button>
                {/* 2026-12-22 사용자 결정 ‘파일 추가할 때 0원 추가는 막자’ */}
                <Button
                  variant="primary"
                  disabled={!amountDraft}
                  loading={busy}
                  onClick={makeFile}
                >
                  {copy.saveEdit}
                </Button>
              </div>
            ) : nameDraft !== null ? (
              <div className="hg-sheet__pair">
                <Button
                  variant="secondary"
                  onClick={() => {
                    // 종류 고르기로 돌아가면 직접 입력 때 넣어 둔 금액도 버린다
                    setNameDraft(null);
                    setAmountDraft(null);
                  }}
                >
                  {copy.prev}
                </Button>
                <Button
                  variant="primary"
                  disabled={!nameDraft.trim()}
                  onClick={() => setPick({ kind: 'other', name: nameDraft })}
                >
                  {copy.next}
                </Button>
              </div>
            ) : undefined
          }
        >
          {pick ? (
            // 금액만 받는 마지막 단계: 다른 금액 화면과 같은 한 벌(빠른 칩 + 칸 아래 한글 읽기)
            <div
              className="hg-amountin"
              onKeyDown={(e) => {
                if (e.key === 'Enter') makeFile();
              }}
            >
              <AmountInput
                label={copy.amountLabel}
                value={amountDraft}
                onChange={setAmountDraft}
                quick={
                  openGrp.key === 'real_estate' || openGrp.key === 'housing_loan'
                    ? quickChips.big
                    : quickChips.small
                }
                allowZero
                autoFocus
              />
            </div>
          ) : nameDraft === null ? (
            <div className="hg-form__chips" role="group" aria-label={copy.fileQ}>
              {folderKinds.map((k) => (
                <Chip
                  key={k.id ?? k.key}
                  small
                  onClick={() => {
                    // 종류를 새로 고르면 늘 빈 금액에서 시작한다
                    setAmountDraft(null);
                    if (k.key === 'other') setNameDraft('');
                    else setPick({ kind: k.key, name: k.name });
                  }}
                >
                  {k.name}
                </Chip>
              ))}
            </div>
          ) : (
            <div
              className="hg-stack"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && nameDraft.trim())
                  setPick({ kind: 'other', name: nameDraft });
              }}
            >
              <ShortText
                label={copy.formNameQ}
                value={nameDraft}
                onChange={setNameDraft}
                max={20}
                autoFocus
              />
            </div>
          )}
        </BottomSheet>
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
