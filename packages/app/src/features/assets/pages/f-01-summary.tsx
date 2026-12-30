import { assetOwnership, partnerLabel, type AssetSide } from '@sweetwo/core';
import {
  AddRow,
  BottomSheet,
  Button,
  Chip,
  FolderCard,
  IconButton,
  ListRow,
  SectionHeader,
} from '@sweetwo/ui';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PersonDot } from '../../../shared/person';
import { track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { SkelBody } from '../../frame';
import { AssetsFrame } from '../assets-frame';
import { copy } from '../copy';
import { ownerOf, useAssetGroups, useAssetsData } from '../data';
import { useEmptyFolders } from '../empty-folders';
import { assetGroupPath, assetGroupSummaries } from '../groups';

// F-01 폴더 홈(23 F-01, 2026-12-20 사용자 결정 ‘폴더 재구성’, 예전 2026-11-30 ‘A안 한 장 목록’): 하위 탭 없이 한 화면에
// 순자산(이름표 13 → 큰 값 28/700, 늘 평가금액 기준 → 지난달 대비 문장) → 달마다 순자산 막대(MonthBars, 보기만)
// → 큰 폴더 카드 둘(📁 자산 / 📁 부채, 합계 + 항목 수 + ›, 누르면 그 side의 F-02 폴더 열기) (순위 줄은 2026-12-21 사용자 결정으로 없앰 — 홈 티저로만 간다).
// 빈 상태는 안내 판(제목 + 번호 3줄 + 예시 판 + 아래 고정 주 버튼 ‘자산 입력하기’, 2026-12-03 사용자 결정).
// 합계·항목 수는 서버가 공개 단계대로 거른 값(내 ‘숨기기’ 포함, 파트너 ‘총액만’ 합계 포함, 파트너 ‘숨기기’ 없음) 그대로
/**
 * 누구 것만 볼지(2026-12-21 사용자 결정 “이번 달 체크와 동일하게 자산 관리도 이렇게 나눠 주자”).
 * 2026-12-22 사용자 결정 “자산 관리에서는 전체 탭 없애자”: 칩은 두 사람뿐이고,
 * 한눈에 보는 목록은 칩 줄 오른쪽 끝 버튼(보기 바꾸기)으로 연다
 */
type AssetWho = 'me' | 'partner';

export function F01Summary() {
  const nav = useNavigate();
  const d = useAssetsData();
  /**
   * 고른 칩은 주소에 둔다(2026-12-21 제보 “내 프로필 탭에서 폴더 들어갔다 나오면 전체 탭으로 옮겨져 있음”):
   * 폴더를 열었다 ‹로 돌아와도 보던 칩 그대로다
   */
  const [params, setParams] = useSearchParams();
  const param = params.get('who');
  // 2026-12-21 제보 “자산 관리에 들어가면 전체 탭이 보임, 내 탭부터 보이는 게 자연스러움”: 주소에 없으면 내 것부터
  const who: AssetWho = param === 'partner' ? 'partner' : 'me';
  // 보기(폴더 ↔ 목록, 2026-12-22 ‘전체 탭 대신 리스트로도 확인’). 주소에 남겨 폴더를 다녀와도 그대로
  const list = params.get('view') === 'list';
  const setParamsKeep = (next: { who?: AssetWho; list?: boolean }) => {
    const w = next.who ?? who;
    const l = next.list ?? list;
    const q: Record<string, string> = {};
    if (w !== 'me') q.who = w;
    if (l) q.view = 'list';
    setParams(q, { replace: true });
  };
  const setWho = (next: AssetWho) => setParamsKeep({ who: next });
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  /**
   * 폴더 추가(2026-12-22 사용자 결정 “자산 추가·부채 추가를 누르면 바텀 시트로 어떤 폴더를 추가할지만 묻고
   * 바로 폴더만 추가되게 하자”): 어떤 쪽 시트를 열었는지
   */
  const [addSide, setAddSide] = useState<AssetSide | null>(null);
  // 2026-12-30 사용자 결정 ‘안 쓰이는 화면 정리’: 전체 화면 F-03(/assets/new)을 없애고, 밖에서 들어오던 입구
  // (자산 순위·홈 티저 ‘자산 입력하기’, 넓은 창 ‘+ 추가’, 검색 명령)는 `?add=asset|debt`로 이 시트를 바로 연다
  const addParam = params.get('add');
  useEffect(() => {
    if (addParam !== 'asset' && addParam !== 'debt') return;
    setAddSide(addParam);
    const next = new URLSearchParams(params);
    next.delete('add');
    setParams(next, { replace: true });
  }, [addParam]); // eslint-disable-line react-hooks/exhaustive-deps
  // 고른 폴더(확인을 눌러야 만들어진다, 2026-12-22)
  const [pickedGrp, setPickedGrp] = useState<string | null>(null);
  // 2026-12-22 ‘전체 탭은 목록’: 줄을 누르면 화면을 넘기지 않고 금액 시트
  const assetGroups = useAssetGroups('asset');
  const debtGroups = useAssetGroups('debt');
  // 이미 파일이 있는 폴더(쪽:묶음)는 다시 만들 수 없다
  const filledKeys = d.items
    .map((a) => `${a.side}:${a.grp}`)
    .concat(d.sums.map((x) => `${x.side}:${x.grp}`));
  const empty = useEmptyFolders(d.space?.id, filledKeys);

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
    /**
     * 누구 몫 칩(2026-12-21 사용자 결정, W-02와 같은 모양): 사람 칩은 그 사람 명의 + 공동 명의,
     * ‘전체’는 모두. 파트너 칩에는 파트너가 ‘총액만’으로 보여 준 묶음 합계도 함께 든다
     */
    const meId = d.me?.id ?? '';
    const partnerId = d.partnerProfile?.id ?? '';
    const mineOf = (a: (typeof d.items)[number]) => a.owner === 'joint' || a.owner_user_id === meId;
    const partnersOf = (a: (typeof d.items)[number]) =>
      a.owner === 'joint' || (a.owner_user_id !== null && a.owner_user_id !== meId);
    // 2026-12-23 사용자 결정 “리스트로 보여질 때도 프로필 별로 따로 보여져야 함”:
    // 목록 보기도 폴더 보기와 똑같이 **고른 사람 것만** 본다(보기 모양만 다르다)
    const items = d.items.filter(who === 'me' ? mineOf : partnersOf);
    // 파트너가 ‘총액만’으로 준 합계는 파트너 칩에서만(내 것 칩에는 내 명의·공동만)
    const sums = who === 'me' ? [] : d.sums;
    // 2026-12-21 사용자 결정 “자산 관리에서 항목이 하나도 없을 때도 폴더 화면이 제일 먼저 보이게 해”:
    // 예전 빈 상태(안내 판 GuideEmpty + 주 버튼 ‘자산 입력하기’, 2026-12-03)는 없앴다. 비어 있어도 폴더 홈을
    // 그대로 보여 주고(쪽 합계 0원, 폴더 없음), 추가는 ‘+ 자산 추가’·‘+ 부채 추가’로 한다
    /**
     * 묶음 폴더 하나(2026-12-21 사용자 결정 ‘묶음 폴더 + 자산/부채 머리글’): 그 묶음 합계 + 항목 수.
     * 누르면 그 묶음만 연다(F-02 `?grp=`). 예전 ‘자산/부채 폴더 카드 둘’은 폴더가 둘뿐이라 폴더답지 않고
     * 파일까지 두 번 들어가야 했다 — 이제 묶음이 폴더고, 자산·부채는 머리글로 가른다
     */
    const chips = d.couple?.joined && partnerId && (
      <div className="hg-whorow">
        <div className="hg-form__chips hg-whochips" role="group" aria-label={copy.whoQ}>
        {(
          [
            { value: 'me' as const, label: d.couple?.myName ?? '', id: meId },
            {
              value: 'partner' as const,
              label: partnerLabel(d.couple?.partnerName),
              id: partnerId,
            },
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
        {/* 2026-12-22 사용자 결정 “전체 탭 없애고 … 스페이스 비트윈된 위치에 버튼을 하나 두어서 리스트 형태로도” */}
        {/* 2026-12-23 사용자 결정 ‘전환 버튼을 좀 더 클리커블해 보이게’: 투명 고스트 대신 테두리 있는 둥근 버튼 */}
        <IconButton
          icon={list ? 'folder' : 'list'}
          label={list ? copy.viewFolder : copy.viewList}
          onClick={() => setParamsKeep({ list: !list })}
        />
      </div>
    );
    const folder = (
      s: AssetSide,
      g: { key: string; name: string; total: number; count: number },
    ) => (
      <FolderCard
        key={`${s}-${g.key}`}
        art={s === 'debt' ? 'hub-debts-folder' : 'hub-assets-folder'}
        tone={s}
        title={g.name}
        value={m(g.total)}
        // 2026-12-22 사용자 결정 “파일 몇 개 들어 있는지는 폴더 안에서, 폴더가 꾸며진 느낌으로”
        filled={g.count > 0}
        count={g.count}
        ariaLabel={copy.folderOpen(g.name, g.count)}
        onClick={() => {
          track('asset_folder_opened', { side: s });
          // 2026-12-21 사용자 결정: 사람 칩으로 들어간 폴더는 그 사람 파일만 보이고 프로필 사진은 숨긴다
          nav(`${assetGroupPath(g.key)}&who=${who}`);
        }}
      />
    );
    /** 한 쪽(자산/부채) 묶음: 머리글 + 폴더들 + ‘+ 파일 추가’ */
    const sideBlock = (s: AssetSide) => {
      const real = assetGroupSummaries(items, sums, s);
      // 아직 파일이 없는 폴더(이 기기에 적어 둔 것)도 같이 보여 준다 — 0개, 0원
      const names = s === 'asset' ? assetGroups : debtGroups;
      const blanks =
        who === 'partner'
          ? []
          : empty.list
              .filter((f) => f.side === s && !real.some((g) => g.key === f.grp))
              .map((f) => ({
                key: f.grp,
                name: names.find((g) => g.key === f.grp)?.name ?? f.grp,
                total: 0,
                count: 0,
              }));
      const groups = [...real, ...blanks];
      /**
       * 목록 보기(2026-12-29 사용자 승인 ‘목록 보기 개선안’)는 서버가 준 **실제로 보이는 줄**만 센다:
       * 내 ‘숨기기’는 나에게만 들어 있고, 파트너가 보여 주지 않은 것은 줄·개수·합계 어디에도 없다.
       * 옛 ‘총액만’ 합계(sums)는 목록에 넣지 않는다 — 0개인데 금액만 보이는 묶음이 생기지 않게
       */
      const rowsOnly = list ? assetGroupSummaries(items, [], s) : real;
      const total = rowsOnly.reduce((t, g) => t + g.total, 0);
      const title = s === 'asset' ? copy.assetsLabel : copy.debtsLabel;
      return (
        <section
          className={list ? 'hg-stack hg-side hg-side--list' : 'hg-stack hg-side'}
          aria-label={title}
        >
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
          {/* 2026-12-22 사용자 결정 “전체 탭에서는 폴더·파일 개념 말고 엑셀이나 리스트같이 한눈에 보기 쉽게”:
              ‘전체’에서는 폴더 타일 대신 **한 줄씩 목록**(이름 + 묶음 + 금액). 누르면 금액 시트가 바로 뜬다 */}
          {list ? (
            /* 2026-12-23 사용자 결정 “목록은 보기 전용, 추가·수정·삭제는 폴더 파일 구조에서만”:
               목록 보기에는 ‘+ 추가’ 칸이 없고 줄을 눌러도 금액 시트가 뜨지 않는다 — 그 파일 상세로만 간다
               (고치는 길은 폴더 → 파일 시트·상세 하나로 둔다) */
            <>
              {rowsOnly.map((g) => (
                <div key={g.key} className="hg-asetgrp">
                  <div className="hg-asetgrp__head">
                    <span className="hg-asetgrp__name">
                      {g.name}
                      <span className="hg-asetgrp__n">{copy.folderCount(g.rows.length)}</span>
                    </span>
                    {/* 2026-12-29 ‘목록 보기 개선안’: 줄이 하나뿐이면 소계가 그 줄 금액과 같아 되풀이하지 않는다
                        (묶음 이름·개수는 그대로). 여러 줄이면 소계를 둔다 */}
                    {g.rows.length > 1 && (
                      <span className="hg-asetgrp__sum">{m(g.total)}</span>
                    )}
                  </div>
                  <div className="hg-list hg-list--plain">
                    {g.rows.map((a) => (
                      <ListRow
                        key={a.id}
                        label={a.name}
                        // 내 것은 이름을 되풀이하지 않고, 공동·파트너 것만 누구 것인지 밝힌다
                        sub={
                          a.owner !== 'joint' && a.owner_user_id === d.me?.id
                            ? undefined
                            : ownerOf(a, d).name
                        }
                        value={m(a.amount)}
                        onClick={() => nav(`/assets/${a.id}`)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : (
          <div className="hg-folders">
            {groups.map((g) => folder(s, g))}
            {who !== 'partner' && (
              <AddRow
                className="hg-folderadd"
                art={s === 'debt' ? 'hub-debts-folder' : 'hub-assets-folder'}
                label={copy.addSideRow(s)}
                expanded={addSide === s}
                onClick={() => {
                  setPickedGrp(null);
                  setAddSide(s);
                }}
              />
            )}
          </div>
          )}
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
        {/* 2026-12-22 사용자 결정 “순자산 보여 주는 영역은 빼자, 자산과 부채 각각 액수만 보여 줘도 충분할 듯”:
            순자산 큰 금액·지난달 문장·달마다 순자산 막대를 모두 없앴다(쪽 합계는 자산·부채 머리글에 있다) */}
        <div className="hg-sides">
          {sideBlock('asset')}
          {sideBlock('debt')}
        </div>
      </>
    );
  }
  /**
   * 폴더 고르기 시트(2026-12-22 사용자 결정): 어떤 폴더를 추가할지만 묻고 고르면 바로 그 폴더가 생긴다.
   * 파일은 폴더에 들어가 ‘+ 파일 추가’로 넣는다(F-03). 이미 있는 폴더는 칩에 두지 않는다
   */
  const sheetGroups = (addSide === 'debt' ? debtGroups : assetGroups).filter(
    (g) =>
      !filledKeys.includes(`${addSide ?? 'asset'}:${g.key}`) &&
      !empty.list.some((f) => f.side === addSide && f.grp === g.key),
  );
  const pickedGroup = sheetGroups.find((g) => g.key === pickedGrp);
  /**
   * 폴더 고르기 시트(2026-12-22 사용자 결정 “확인 버튼을 두어서 칩 클릭하자마자 넘어가지 않게 하자,
   * 그리고 각 칩 클릭할 때 아래에 어떤 파일들 있는지 목록 간단하게 보여 주자”)
   */
  const sheet = addSide && (
    <BottomSheet
      title={copy.folderQ}
      closeLabel={copy.close}
      onClose={() => setAddSide(null)}
      actions={
        <Button
          variant="primary"
          block
          disabled={!pickedGroup}
          onClick={() => {
            if (!pickedGroup) return;
            empty.add({ side: addSide, grp: pickedGroup.key });
            track('asset_folder_added', { side: addSide });
            setAddSide(null);
            // 2026-12-28 사용자 결정 “자산이나 부채 추가하면 폴더 내부로 이동시키는 게 자연스럽겠다”:
            // 만든 폴더를 바로 열어 준다(그 안에서 ‘+ 파일 추가’로 이어진다)
            nav(`${assetGroupPath(pickedGroup.key)}&who=${who}`);
          }}
        >
          {copy.ok}
        </Button>
      }
    >
      <div className="hg-stack">
        <div className="hg-form__chips" role="group" aria-label={copy.folderQ}>
          {sheetGroups.map((g) => (
            <Chip key={g.key} small selected={g.key === pickedGrp} onClick={() => setPickedGrp(g.key)}>
              {g.name}
            </Chip>
          ))}
        </div>
        {/* 2026-12-23 사용자 결정 “칩 클릭했을 때 내부 항목들 하나도 빠짐없이, 서술형으로 쓰지 마” +
            같은 날 “파일로 보여 주지 말고 간략하게” + “칩이랑 잘 구분이 안 됨, 클리커블하지 않게”:
            그 폴더에 넣는 종류를 **점 + 글자 목록**으로만 빠짐없이(‘직접 입력’까지) 보여 준다 */}
        {pickedGroup && (
          <div className="hg-foldpeek" aria-label={pickedGroup.name}>
            {pickedGroup.kinds.map((k) => (
              <span key={k.id ?? k.key} className="hg-foldpeek__item">
                {k.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );

  return (
    <>
      <AssetsFrame>{body}</AssetsFrame>
      {sheet}
    </>
  );
}
