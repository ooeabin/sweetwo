import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { Menu, type MenuAction } from './Menu';

/**
 * 월급 템플릿 한 줄(W-01t, 2026-12-03 ADR 0012. docs/design/components/PlanTemplates.md).
 *
 * 2026-12-03 사용자 결정(레퍼런스 ‘문서 목록 + 왼쪽 축소판’, “UI 적으로 거의 유사하게”):
 * 흰 카드 + 옅은 선 안에 왼쪽 세로 축소판(그 템플릿을 작게 그린 미리보기, 윗부분만 잘려 보임) +
 * 오른쪽 이름·계획 금액·비율. 카드 전체가 ‘열기’ 버튼이고 ⋯만 따로(버튼 안에 버튼을 두지 않는다).
 * 줄 맨 앞은 고르기 원(2026-12-03 사용자 결정 “선택된 템플릿 표시가 있어야 함” + “체크는 앞쪽으로”):
 * 이번 달 쓰는 템플릿은 오렌지 체크 원 + 카드 오렌지 테두리, 나머지는 빈 원이고 누르면 이번 달 템플릿이 된다.
 * 처음 한 벌 ‘기본’이 기본값으로 골라져 있다.
 * ‘카드 테두리 없음’(DESIGN.md 바탕 기준)의 예외 — W-02 빈 상태 예시 판과 같은 ‘실제 화면 조각’ 성격.
 */
export function PlanTemplateRow({
  preview,
  name,
  current,
  currentLabel,
  amount,
  note,
  onOpen,
  openLabel,
  onPick,
  pickLabel,
  menuLabel,
  actions,
}: {
  /** 축소판 안에 그릴 것(그 템플릿 비율의 작은 도넛 등). 없으면 빈 장 */
  preview?: ReactNode;
  name: string;
  /** 이번 달 쓰는 템플릿 */
  current?: boolean;
  /** 이번 달 꼬리표 글자(“이번 달”) */
  currentLabel?: string;
  /** 계획 금액(이름 아래) */
  amount: ReactNode;
  /** 계획 금액 옆 회색 글자(“계획 100%”) */
  note?: string;
  onOpen: () => void;
  /** 화면 읽기 이름(“보너스 달 열기”) */
  openLabel?: string;
  /** 앞 원을 눌러 이번 달 템플릿으로(이번 달 템플릿이거나 고칠 수 없으면 주지 않음) */
  onPick?: () => void;
  /** 앞 원 화면 읽기 이름(“이번 달 보너스 달 쓰기”) */
  pickLabel?: string;
  menuLabel: string;
  actions: MenuAction[];
}) {
  return (
    <li className={cx('hg-tplrow', current && 'is-current')}>
      {/* 맨 앞 고르기 원: 고른 것은 오렌지 체크(표시만), 나머지는 빈 원 버튼 → 이번 달 템플릿으로 */}
      {current ? (
        <span className="hg-tplrow__pick is-on" aria-hidden="true">
          <Icon name="check" size={16} />
        </span>
      ) : onPick ? (
        <button
          type="button"
          className="hg-tplrow__pick"
          aria-label={pickLabel}
          onClick={onPick}
        />
      ) : (
        <span className="hg-tplrow__pick" aria-hidden="true" />
      )}
      <button type="button" className="hg-tplrow__main" aria-label={openLabel} onClick={onOpen}>
        {/* 축소판은 그래픽이라 화면 읽기에서 숨김(뜻은 옆 글자가 전함) */}
        <span className="hg-tplthumb" aria-hidden="true">
          <span className="hg-tplthumb__line hg-tplthumb__line--title" />
          {preview}
          <span className="hg-tplthumb__rows">
            <i />
            <i />
            <i />
          </span>
        </span>
        <span className="hg-tplrow__text">
          <span className="hg-tplrow__name">
            {name}
            {current && currentLabel && <span className="hg-tplrow__now">{currentLabel}</span>}
          </span>
          <span className="hg-tplrow__meta">
            <span className="hg-tplrow__amt">{amount}</span>
            {note && <span className="hg-tplrow__note">{note}</span>}
          </span>
        </span>
      </button>
      {actions.length > 0 && <Menu label={menuLabel} actions={actions} />}
    </li>
  );
}
