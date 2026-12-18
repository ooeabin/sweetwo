import { Chip, Illustration, LineTabs, Sentences } from '@sweetwo/ui';
import { useState, type ReactNode } from 'react';
import { sharedCopy } from './copy';

export interface NameChip {
  key: string;
  name: string;
  /** 칩 안 작은 그림 키(없거나 파일이 없으면 이름만, DESIGN ‘그림 원칙’) */
  art?: string;
}

/**
 * 이름 칩 묶음(2026-11-27 사용자 결정, docs/spec/19 ‘이름 칩 표’·20 W-01e·23 ‘자산·부채 칩 표’): 추가 화면 W-11a 저축·투자, W-01e 지출,
 * 자산 관리 빈 상태 F-01·F-02(2026-11-29, 같은 칩 표 하나).
 * 맨 위 묶음(‘추천’ / ‘자주 쓰는 것’) 칩 + 끝 칩(‘직접 정하기’ 등)은 늘 보이고, 나머지 주제 묶음은 ‘더 보기’로 펼침.
 * 묶음 제목 13/400 slate(`hg-chipgroups__title`). 고른 칩이 접힌 묶음에 있으면 처음부터 펼침.
 *
 * `tabs`(2026-12-02 사용자 결정 ‘주제 탭 + 그림 칩’, W-11·W-01e 스테퍼 1단계): 선택지가 35개라 묶음을 모두 펼치면
 * 스크롤이 너무 길어, 주제를 밑줄 탭(`LineTabs`, 목록 위 거르기 규칙)으로 넘겨 보고 그 주제 칩만 아래에 보여 준다.
 * 끝 칩(‘직접 정하기’)은 탭과 상관없이 칩 줄 아래에 늘 보인다.
 * 칩마다 `art`를 주면 칩 안 왼쪽에 20px 그림(파일이 없으면 이름만)
 */
export function NameChipGroups({
  label,
  topTitle,
  top,
  groups,
  selected,
  onPick,
  tail,
  tabs = false,
  empty,
}: {
  /** 화면 읽기 이름(칩 묶음 전체) */
  label: string;
  topTitle: string;
  top: NameChip[];
  /** 주제 묶음. `art`를 주면 펼친 묶음 제목 앞에 20px 대분류 그림(2026-12-18 자산·부채 F-03, 칩은 글자만) */
  groups: { title: string; chips: NameChip[]; art?: string }[];
  /** 지금 고른 칩 key(없으면 null) */
  selected: string | null;
  onPick: (c: NameChip) => void;
  /** 맨 위 줄 끝에 붙는 칩(‘같이 쓰는 통장’, ‘직접 정하기’, 자산 ‘직접 고르기’). 탭 모양에서는 칩 줄 아래 */
  tail?: ReactNode;
  /** 주제를 밑줄 탭으로 넘겨 보기(고르는 것만 묻는 화면) */
  tabs?: boolean;
  /**
   * 고른 주제에 남은 칩이 하나도 없을 때의 설명 한 줄(2026-12-17 사용자 결정 “지출에서 빈 탭일 때도
   * 문구 적어 줘야 할 듯”): 지금 보고 있는 주제 이름을 받아 “{주제} 항목이 모두 추가되었어요.”로 알려 준다
   */
  empty?: (topic: string) => ReactNode;
}) {
  const shown = groups.filter((g) => g.chips.length > 0);
  const [open, setOpen] = useState(
    () => selected !== null && shown.some((g) => g.chips.some((c) => c.key === selected)),
  );
  // 탭 모양: 고른 칩이 있는 주제부터(없으면 맨 위 묶음)
  const [tab, setTab] = useState(
    () => shown.find((g) => g.chips.some((c) => c.key === selected))?.title ?? '',
  );
  const chip = (c: NameChip) => (
    <Chip key={c.key} small selected={selected === c.key} onClick={() => onPick(c)}>
      {/* 그림 파일이 없으면 Illustration이 null이라 자리째 없어짐(회색 빈 자리를 만들지 않음) */}
      {c.art && <Illustration name={c.art} className="hg-chip__art" />}
      {c.name}
    </Chip>
  );
  if (tabs) {
    const chips = tab === '' ? top : (shown.find((g) => g.title === tab)?.chips ?? []);
    return (
      <div className="hg-chipgroups" role="group" aria-label={label}>
        <LineTabs
          wrap
          label={sharedCopy.chipTopics}
          value={tab}
          onChange={setTab}
          items={[
            { value: '', label: topTitle },
            ...shown.map((g) => ({ value: g.title, label: g.title })),
          ]}
        />
        {chips.length === 0 && empty ? (
          <p className="hg-chipgroups__empty">
            <Sentences>{empty(tab === '' ? topTitle : tab)}</Sentences>
          </p>
        ) : (
          <div className="hg-form__chips">{chips.map(chip)}</div>
        )}
        {tail && <div className="hg-form__chips hg-chipgroups__last">{tail}</div>}
      </div>
    );
  }
  return (
    <div className="hg-chipgroups" role="group" aria-label={label}>
      <p className="hg-chipgroups__title">{topTitle}</p>
      <div className="hg-form__chips">
        {top.map(chip)}
        {tail}
      </div>
      {open &&
        shown.map((g) => (
          <div key={g.title} role="group" aria-label={g.title}>
            <p className="hg-chipgroups__title" aria-hidden="true">
              {/* 대분류 그림(파일이 없으면 Illustration이 null이라 제목만) */}
              {g.art && <Illustration name={g.art} className="hg-form__qart" />}
              {g.title}
            </p>
            <div className="hg-form__chips">{g.chips.map(chip)}</div>
          </div>
        ))}
      {shown.length > 0 && (
        <button
          type="button"
          className="hg-btn hg-btn--link hg-chipgroups__more"
          aria-expanded={open}
          onClick={() => setOpen((x) => !x)}
        >
          {open ? sharedCopy.chipLess : sharedCopy.chipMore}
        </button>
      )}
    </div>
  );
}
