import {
  assetOwnership,
  formatWon,
  formatYm,
  partnerLabel,
  type AssetSide,
} from '@sweetwo/core';
import { AddRow, Band, Button, Chip, FolderCard, MonthBars, SectionHeader } from '@sweetwo/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PersonDot } from '../../../shared/person';
import { track } from '../../../shared/analytics';
import { moneyOrDash, moneyShort, useMask } from '../../../shared/mask';
import { netWorthTrend, SkelBody } from '../../frame';
import { AssetsFrame } from '../assets-frame';
import { copy } from '../copy';
import { useAssetsData } from '../data';
import { assetGroupPath, assetGroupSummaries } from '../groups';

// F-01 폴더 홈(23 F-01, 2026-12-20 사용자 결정 ‘폴더 재구성’, 예전 2026-11-30 ‘A안 한 장 목록’): 하위 탭 없이 한 화면에
// 순자산(이름표 13 → 큰 값 28/700, 늘 평가금액 기준 → 지난달 대비 문장) → 달마다 순자산 막대(MonthBars, 보기만)
// → 큰 폴더 카드 둘(📁 자산 / 📁 부채, 합계 + 항목 수 + ›, 누르면 그 side의 F-02 폴더 열기) (순위 줄은 2026-12-21 사용자 결정으로 없앰 — 홈 티저로만 간다).
// 빈 상태는 안내 판(제목 + 번호 3줄 + 예시 판 + 아래 고정 주 버튼 ‘자산 입력하기’, 2026-12-03 사용자 결정).
// 합계·항목 수는 서버가 공개 단계대로 거른 값(내 ‘숨기기’ 포함, 파트너 ‘총액만’ 합계 포함, 파트너 ‘숨기기’ 없음) 그대로
/** 누구 것만 볼지(2026-12-21 사용자 결정 “이번 달 체크와 동일하게 자산 관리도 이렇게 나눠 주자”) */
type AssetWho = 'me' | 'partner' | 'all';

export function F01Summary() {
  const nav = useNavigate();
  const d = useAssetsData();
  const [who, setWho] = useState<AssetWho>('all');
  const { masked } = useMask();
  // 2026-12-21 사용자 결정: 자산 관리에서 아직 안 넣은 금액(0원)은 ‘-원’
  const m = (v: number) => moneyOrDash(v, masked);

  let body;
  if (d.failed) {
    body = (
      <div className="hg-card hg-stack">
        <p className="hg-card__meta">{copy.loadFailed}</p>
        <Button variant="primary" onClick={d.retry}>
          {copy.retry}
        </Button>
      </div>
    );
  } else if (d.loading) {
    body = <SkelBody shape="networth" />;
  } else {
    const nw = d.nw;
    /**
     * 누구 몫 칩(2026-12-21 사용자 결정, W-02와 같은 모양): 사람 칩은 그 사람 명의 + 공동 명의,
     * ‘전체’는 모두. 파트너 칩에는 파트너가 ‘총액만’으로 보여 준 묶음 합계도 함께 든다
     */
    const meId = d.me?.id ?? '';
    const partnerId = d.partnerProfile?.id ?? '';
    const mineOf = (a: (typeof d.items)[number]) =>
      a.owner === 'joint' || a.owner_user_id === meId;
    const partnersOf = (a: (typeof d.items)[number]) =>
      a.owner === 'joint' || (a.owner_user_id !== null && a.owner_user_id !== meId);
    const items =
      who === 'all' ? d.items : d.items.filter(who === 'me' ? mineOf : partnersOf);
    const sums = who === 'me' ? [] : d.sums;
    const any = d.items.length > 0 || d.sums.length > 0;
    // 2026-12-21 사용자 결정 “자산 관리에서 항목이 하나도 없을 때도 폴더 화면이 제일 먼저 보이게 해”:
    // 예전 빈 상태(안내 판 GuideEmpty + 주 버튼 ‘자산 입력하기’, 2026-12-03)는 없앴다. 비어 있어도 폴더 홈을
    // 그대로 보여 주고(순자산 0원, 막대는 기록이 없어 숨김, 폴더 카드 둘은 ‘항목 0개’), 추가는 폴더를 열어 ‘+ 파일 추가’로 한다
    const trend = any ? netWorthTrend(d.history, nw) : null;
    const change = trend?.change ?? null;
    const series = trend ? trend.series.slice(-6) : [];
    const now = series[series.length - 1];
    // 끝 값은 폭이 좁아 짧은 표기(11 공통 6장 예외 표, 막대 위 값과 같은 자리): “8,780만”
    const short = (v: number) => moneyShort(v, masked).replace(/\u00a0원$/, '');
    /**
     * 묶음 폴더 하나(2026-12-21 사용자 결정 ‘묶음 폴더 + 자산/부채 머리글’): 그 묶음 합계 + 항목 수.
     * 누르면 그 묶음만 연다(F-02 `?grp=`). 예전 ‘자산/부채 폴더 카드 둘’은 폴더가 둘뿐이라 폴더답지 않고
     * 파일까지 두 번 들어가야 했다 — 이제 묶음이 폴더고, 자산·부채는 머리글로 가른다
     */
    const chips = d.couple?.joined && partnerId && (
      <div className="hg-form__chips hg-whochips" role="group" aria-label={copy.whoQ}>
        {(
          [
            { value: 'me' as const, label: d.couple?.myName ?? '', id: meId },
            {
              value: 'partner' as const,
              label: partnerLabel(d.couple?.partnerName),
              id: partnerId,
            },
            { value: 'all' as const, label: copy.whoAll },
          ] satisfies { value: AssetWho; label: string; id?: string }[]
        ).map(({ value, label, id }) => (
          <Chip key={value} selected={who === value} onClick={() => setWho(value)}>
            {id && (
              <PersonDot
                name={label}
                starter={id === d.space?.created_by}
                userId={id}
                size="sm"
                plain
              />
            )}
            {label}
          </Chip>
        ))}
      </div>
    );
    /**
     * 폴더에 누구 것이 들었는지(2026-12-21 사용자 결정 “전체 탭에서는 내가 추가한 건지 파트너가 한 건지
     * 같이 한 건지 구분이 있어야 할 듯”): 작은 프로필 사진으로 보여 준다. 공동 명의는 둘 다 든 것으로 본다
     */
    const whoDots = (g: ReturnType<typeof assetGroupSummaries>[number]) => {
      if (who !== 'all' || !partnerId) return undefined;
      const mine = g.rows.some(mineOf);
      const theirs = g.rows.some((a) => a.owner_user_id !== null && a.owner_user_id !== meId);
      const joint = g.rows.some((a) => a.owner === 'joint');
      const showMine = mine || joint;
      const showTheirs = theirs || joint || !!g.partner;
      if (!showMine && !showTheirs) return undefined;
      return (
        <span className="hg-folder__who" aria-hidden="true">
          {showMine && (
            <PersonDot
              name={d.couple?.myName ?? ''}
              starter={meId === d.space?.created_by}
              userId={meId}
              size="sm"
              plain
            />
          )}
          {showTheirs && (
            <PersonDot
              name={partnerLabel(d.couple?.partnerName)}
              starter={partnerId === d.space?.created_by}
              userId={partnerId}
              size="sm"
              plain
            />
          )}
        </span>
      );
    };
    const folder = (s: AssetSide, g: ReturnType<typeof assetGroupSummaries>[number]) => (
      <FolderCard
        who={whoDots(g)}
        key={`${s}-${g.key}`}
        art={s === 'debt' ? 'hub-debts-folder' : 'hub-assets-folder'}
        tone={s}
        title={g.name}
        value={m(g.total)}
        ariaLabel={copy.folderOpen(g.name)}
        onClick={() => {
          track('asset_folder_opened', { side: s });
          nav(assetGroupPath(g.key));
        }}
      />
    );
    /** 한 쪽(자산/부채) 묶음: 머리글 + 폴더들 + ‘+ 파일 추가’ */
    const sideBlock = (s: AssetSide) => {
      const groups = assetGroupSummaries(items, sums, s);
      const total = groups.reduce((t, g) => t + g.total, 0);
      const title = s === 'asset' ? copy.assetsLabel : copy.debtsLabel;
      return (
        <section className="hg-stack hg-side" aria-label={title}>
          {/* 2026-12-21 사용자 결정 “한 줄로”: 쪽 이름 왼쪽 + 합계 오른쪽 한 줄 */}
          {/* 쪽 이름 왼쪽 + 합계 오른쪽 끝 한 줄(2026-12-21) */}
          <SectionHeader title={title} count={m(total)} />
          {/* 2026-12-21 사용자 결정 “진짜 폴더들이 있는 것처럼”: 폴더 타일 그리드.
              마지막 칸은 ‘+ 폴더 추가’(종류를 고르면 그 폴더가 생기고 그 안에 파일이 들어간다).
              같은 날 “파트너 자산은 수정·추가·삭제 안 되게 보는 것만”: 파트너 칩에서는 추가 칸을 두지 않는다 */}
          {/* 2026-12-21 사용자 결정 “파트너만 비어 있는 부분 문구 넣어 주고 가운데 정렬”:
              내 것·전체에는 ‘+ 폴더 추가’ 칸이 있어 빈 자리가 아니다 */}
          {who === 'partner' && groups.length === 0 && (
            <p className="hg-help hg-sideempty">
              {copy.sideEmptyPartner(partnerLabel(d.couple?.partnerName), s)}
            </p>
          )}
          <div className="hg-folders">
            {groups.map((g) => folder(s, g))}
            {who !== 'partner' && (
            <AddRow
              className="hg-folderadd"
              art={s === 'debt' ? 'hub-debts-folder' : 'hub-assets-folder'}
              label={copy.addFolderRow}
              onClick={() => nav(`/assets/new?side=${s}`)}
            />
            )}
          </div>
        </section>
      );
    };
    // 2026-11-18 파트너 소식 줄: 내 것이 하나도 없고 파트너가 ‘모두’·‘총액만’으로 입력했으면 맨 위 회색 한 줄(금액은 말하지 않음)
    const own = assetOwnership(d.items, d.sums, d.me?.id);
    const partnerNews = own.mine === 0 && !!d.couple?.joined && own.partner > 0;
    body = (
      <>
        {partnerNews && (
          <p className="hg-q__help" style={{ margin: 0 }}>
            {copy.partnerWrote(partnerLabel(d.couple?.partnerName))}
          </p>
        )}
        {/* 2026-12-21 사용자 결정 “누구 몫 칩은 순자산 위에 있어야지”(W-02와 같은 자리) */}
        {chips}
        <section className="hg-stack hg-networth" aria-label={copy.ourNetWorth}>
          <span className="hg-networth__label">{copy.ourNetWorth}</span>
          <span className="hg-networth__value">{any ? m(nw.net) : formatWon(0)}</span>
          {change !== null && change !== 0 && (
            // 증감 금액만 invest-ink(늘면 초록, 줄면 살구, 2026-11-27 ‘버튼·색 정리’ 자산 그래프 증감 예외)
            <span className={change > 0 ? 'hg-networth__delta' : 'hg-networth__delta is-down'}>
              {copy.lastMonth} <b>{m(Math.abs(change))}</b> {change > 0 ? copy.grew : copy.shrank}
            </span>
          )}
          {/* 달마다 순자산 막대(23 F-01 4번 MonthBars 그대로, 최근 6달, 이번 달만 진하게 + 값). 기록이 2달 미만이면 없음.
              보기만(2026-11-30 사용자 결정: 첫 화면에 예전 막대, 따로 보는 F-01b는 없앰) */}
          {now && series.length >= 2 && (
            <MonthBars
              label={`${copy.monthly}, ${formatYm(now.month)} ${m(now.net)}`}
              nowText={short(now.net)}
              bars={series.map((x, i) => ({
                key: x.month,
                label: `${Number(x.month.slice(5, 7))}월`,
                value: x.net,
                tip: `${formatYm(x.month)} ${m(x.net)}`,
                now: i === series.length - 1,
              }))}
            />
          )}
        </section>
        {/* 2026-12-21 사용자 결정 “순자산 영역 아래에 굵은 디바이더, 자산/부채는 얇은 디바이더로” */}
        <Band />
        <div className="hg-sides">
          {sideBlock('asset')}
          {sideBlock('debt')}
        </div>
      </>
    );
  }
  return <AssetsFrame>{body}</AssetsFrame>;
}
