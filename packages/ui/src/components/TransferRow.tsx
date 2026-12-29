import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { shownLead } from './ListRow';

/** 자동 줄 알약(hg-autopill, ListRow ‘자동 표시’, 2026-11-13): 회색 판 + arrows-clockwise 12px + 글자 */
export function AutoPill({ text }: { text: string }) {
  return (
    <span className="hg-autopill">
      <Icon name="arrows-clockwise" size={16} />
      {text}
    </span>
  );
}

// 월급 체크리스트 줄(docs/design/components/TransferRow.md). 은행 앱에서 보낸 뒤 체크하면 한 것으로 기록.
// 체크 = button role="checkbox" + aria-checked, aria-label “{줄 이름} 체크”. 체크한 줄은 글자를 stone으로.
// ‘못 함’ 줄은 부르는 쪽이 done=false(빈 원, 취소선 없음) + 보조 줄 “이번 달은 못 했어요”, 이름 “{줄 이름} 못 함”(2026-11-12 D2)
export function TransferRow({
  label,
  meta,
  amount,
  done,
  checkLabel,
  onToggle,
  disabled,
  badge,
  actions,
  onOpen,
  lead,
  keepCheck,
  justDone,
  viewOnly = false,
  busy = false,
  changed = false,
  auto,
  status,
}: {
  label: ReactNode;
  /** 담당·월급일, 자동 줄이면 꺼내는 통장 */
  meta?: ReactNode;
  amount: ReactNode;
  done: boolean;
  checkLabel: string;
  onToggle?: () => void;
  /** 볼 수만(파트너 탭) */
  disabled?: boolean;
  /** 자동 줄 영역 배지 */
  badge?: ReactNode;
  /** 줄 아래 글자 링크(취소, 다른 금액) */
  actions?: ReactNode;
  /** 줄(이름·금액)을 누르면 여는 선택 시트(W-02 ‘다른 금액’, W-05 ‘못 했어요’, 2026-11-03) */
  onOpen?: () => void;
  /** 줄 앞 아이콘 칸(홈 이번 달 체크리스트, 2026-11-03) */
  lead?: ReactNode;
  /** 체크할 수 없는 줄에도 빈 체크 칸을 남겨 줄을 맞춤(‘전체’ 칩, 2026-12-18) */
  keepCheck?: boolean;
  /** 방금 이 화면에서 확인한 줄(가로줄을 한 번 그어 보임, 2026-12-18) */
  justDone?: boolean;
  /** 남의 줄 보기만(2026-11-03 대신 체크 없앰): 체크 칸 대신 상태 표시(한 줄은 작은 체크, 안 한 줄은 비움) */
  viewOnly?: boolean;
  /** 체크를 서버에 저장하는 중(2026-11-06): 두 번 누르기 막음, aria-busy. 체크 모양은 부르는 쪽이 바로 바꿔 보여 줌 */
  busy?: boolean;
  /** 상대가 방금 바꾼 줄(30 동기화 ‘바뀐 칸 2초 강조’, 2026-11-12): 2초 옅은 판. 부르는 쪽이 2초 뒤 끔 */
  changed?: boolean;
  /** 자동 줄 알약(2026-11-13 ListRow ‘자동 표시’, hg-autopill): “자동 26일”, “자동 확인”. 이름 아래 보조 줄 자리 */
  auto?: string;
  /**
   * 체크 원 대신 줄 상태(W-02, 2026-11-23 사용자 결정 C안): 줄 전체가 버튼(`onOpen`)이고 오른쪽은 금액 + 모양.
   * go 할 일(이름 앞 오렌지 점 + ›), done 끝남(slate 흐림 + ✓), skipped 건너뜀(취소선 + slate + –),
   * wait 아직 때가 아님(점·모양 없이 보통 글자). `viewOnly`면 점·›를 그리지 않고 상태만 흐리게.
   */
  status?: {
    tone: 'go' | 'done' | 'skipped' | 'wait';
    /** 화면 읽기 이름(“생활비 10만 원, 확인할 것”). 점은 그래픽이라 뜻을 늘 글자로도 전함 */
    ariaLabel: string;
    busy?: boolean;
    /** 월급 체크 종이에서는 왼쪽 체크와 상세 열기를 각각 누를 수 있다. */
    paper?: boolean;
  };
}) {
  // 그림이 없는 종류 자리는 그리지 않고 칸도 비우지 않음(2026-11-15 3차 검토)
  const shown = shownLead(lead);
  const body = (
    <>
      <span className="hg-stack" style={{ gap: 0 }}>
        <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
          <span className="hg-transfer__label">{label}</span>
          {badge}
        </span>
        {auto && (
          <span className="hg-transfer__meta">
            <AutoPill text={auto} />
          </span>
        )}
        {meta && <span className="hg-transfer__meta">{meta}</span>}
        {actions && (
          <span className="hg-row" style={{ gap: 'var(--space-3)' }}>
            {actions}
          </span>
        )}
      </span>
      <span className="hg-transfer__amount">{amount}</span>
    </>
  );
  if (status) {
    const tone = status.tone;
    const paper = status.paper;
    const dot = !paper && tone === 'go' && !viewOnly;
    const trail =
      // 2026-12-29 사용자 결정 ‘이 목록들에서 › 제거해도 되지 않을까’: 종이 체크 줄(W-02)은 ›를 두지 않는다
      // (줄 전체가 체크 시트를 여는 버튼이라 꺾쇠가 없어도 누를 수 있다)
      !paper && tone === 'go' && onOpen && !viewOnly ? (
        <Icon name="chevron-right" size={20} />
      ) : !paper && tone === 'done' ? (
        <Icon name="check" size={20} />
      ) : !paper && tone === 'skipped' ? (
        <Icon name="minus" size={20} />
      ) : null;
    const inner = (
      <>
        {!paper && <span className={cx('hg-transfer__dot', dot && 'is-on')} aria-hidden="true" />}
        <span className="hg-stack" style={{ gap: 0 }}>
          {/* 2026-12-18 사용자 결정 “각 항목들 앞에 템플릿에서 쓰는 이모지”: 이름 앞 칩 그림(글자 흐름 안) */}
          <span className="hg-transfer__label">
            {shown}
            {label}
          </span>
          {meta && <span className="hg-transfer__meta">{meta}</span>}
        </span>
        <span className="hg-transfer__amount">{amount}</span>
        <span className="hg-transfer__trail" aria-hidden="true">
          {trail}
        </span>
      </>
    );
    return (
      <div
        className={cx(
          'hg-transfer hg-transfer--act',
          paper && 'hg-transfer--paper',
          paper &&
            !(onToggle && !viewOnly && !disabled) &&
            !keepCheck &&
            !done &&
            tone !== 'skipped' &&
            'hg-transfer--nocheck',
          `is-${tone}`,
          viewOnly && 'is-view',
          changed && 'is-changed',
          justDone && 'is-just',
        )}
      >
        {paper &&
          // 2026-12-18 사용자 결정 “파트너 체크리스트에서 체크박스 자리 비어 있는 것 같은데 안 비워지게”:
          // 내가 체크할 수 없는 줄은 표시할 게 있을 때만 칸을 둔다(빈 네모가 줄 앞에 남지 않게)
          (onToggle && !viewOnly && !disabled ? (
            <button
              type="button"
              role="checkbox"
              aria-label={checkLabel}
              aria-checked={done}
              aria-busy={busy || undefined}
              className={cx('hg-check', done && 'is-on')}
              onClick={busy ? undefined : onToggle}
            />
          ) : keepCheck ? (
            // 2026-12-18 사용자 결정 “전체 탭에서는 파트너도 체크박스 비활성화된 채로(정렬 때문에)”
            <span className="hg-check hg-check--off" aria-hidden="true" />
          ) : done || tone === 'skipped' ? (
            <span className="hg-transfer__state" aria-hidden="true">
              {done && <Icon name="check" size={20} />}
              {tone === 'skipped' && <Icon name="minus" size={20} />}
            </span>
          ) : null)}
        {onOpen ? (
          <button
            type="button"
            className="hg-transfer__open"
            aria-haspopup="dialog"
            aria-label={status.ariaLabel}
            aria-busy={status.busy || undefined}
            onClick={status.busy ? undefined : onOpen}
          >
            {inner}
          </button>
        ) : (
          <div className="hg-transfer__body" role="group" aria-label={status.ariaLabel}>
            {inner}
          </div>
        )}
      </div>
    );
  }
  return (
    <div
      className={cx(
        'hg-transfer',
        done && 'is-done',
        viewOnly && 'is-view',
        changed && 'is-changed',
        !!shown && 'hg-transfer--lead',
      )}
    >
      {shown}
      {viewOnly ? (
        <span className="hg-transfer__state" role="img" aria-label={checkLabel}>
          {done && <Icon name="check" size={20} />}
        </span>
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={checkLabel}
          className={cx('hg-check', done && 'is-on')}
          disabled={disabled}
          aria-busy={busy || undefined}
          onClick={busy ? undefined : onToggle}
        />
      )}
      {onOpen ? (
        <button type="button" className="hg-transfer__open" aria-haspopup="dialog" onClick={onOpen}>
          {body}
        </button>
      ) : (
        body
      )}
    </div>
  );
}
