import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { Menu, type MenuAction } from './Menu';

/**
 * 템플릿 보관함 한 줄(W-01t, 2026-12-03 ADR 0012. docs/design/components/PlanTemplates.md).
 * 줄 전체가 ‘열기’ 버튼이고 오른쪽 ⋯만 따로(버튼 안에 버튼을 두지 않는다).
 * 왼쪽 = 이름 + 이번 달 꼬리표, 오른쪽 = 계획 금액. 줄 높이 64(값이 주인공인 줄 규칙).
 */
export function PlanTemplateRow({
  name,
  current,
  currentLabel,
  amount,
  note,
  onOpen,
  openLabel,
  menuLabel,
  actions,
}: {
  name: string;
  /** 이번 달 쓰는 템플릿 */
  current?: boolean;
  /** 이번 달 꼬리표 글자(“이번 달”) */
  currentLabel?: string;
  /** 계획 금액(오른쪽) */
  amount: ReactNode;
  /** 이름 아래 회색 한 줄(“줄 5개”) */
  note?: string;
  onOpen: () => void;
  /** 화면 읽기 이름(“보너스 달 템플릿 열기”) */
  openLabel?: string;
  menuLabel: string;
  actions: MenuAction[];
}) {
  return (
    <li className={cx('hg-tplrow', current && 'is-current')}>
      <button type="button" className="hg-tplrow__main" aria-label={openLabel} onClick={onOpen}>
        <span className="hg-tplrow__text">
          <span className="hg-tplrow__name">
            {name}
            {current && currentLabel && <span className="hg-tplrow__now">{currentLabel}</span>}
          </span>
          {note && <span className="hg-tplrow__note">{note}</span>}
        </span>
        <span className="hg-tplrow__amt">{amount}</span>
        <Icon name="chevron-right" size={16} className="hg-tplrow__go" />
      </button>
      {actions.length > 0 && <Menu label={menuLabel} actions={actions} />}
    </li>
  );
}
