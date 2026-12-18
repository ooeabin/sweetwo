import { Modal } from '@sweetwo/ui';
import { useState, type ReactNode } from 'react';
import { sharedCopy } from './copy';

/**
 * 확인창 기준(2026-12-04 사용자 결정 “항목 지우거나 화면 떠나면 항상 확인. 토스트에서 되돌리기 하는 기능은
 * 공통적으로 전부 없애고 컨펌창에서 해결하도록”, 13 공통 상태 14·15번, design Modal.md):
 *
 * - 지우기(휴지통으로 보내기도 포함)는 늘 Modal로 묻는다 → `useRemoveConfirm`
 * - 입력하던 화면을 떠날 때(머리 ‹·✕)는 입력한 게 있으면 묻는다 → `useLeaveConfirm`
 * - 값 수정은 묻지 않고 바로 저장하고, 되돌리기 Toast는 두지 않는다
 *
 * 두 훅 모두 화면 맨 위(다른 훅들과 같은 자리)에서 부르고, 지울 것은 누를 때 넘긴다
 * (불러오는 중 early return 뒤에서 훅을 부르지 않도록).
 */

/** 입력하다 떠날 때 묻기(머리 ‹·✕). 입력한 게 없으면(dirty 거짓) 바로 떠난다 */
export function useLeaveConfirm(): {
  /** 머리 ‹·✕에 연결: 입력한 게 있으면 묻고, 없으면 바로 떠남 */
  tryLeave: (dirty: boolean, leave: () => void) => void;
  /** ✕ 화면 읽기 이름 */
  label: string;
  modal: ReactNode;
} {
  const [ask, setAsk] = useState<{ leave: () => void } | null>(null);
  return {
    tryLeave: (dirty, leave) => (dirty ? setAsk({ leave }) : leave()),
    label: sharedCopy.leaveLabel,
    modal: ask ? (
      <Modal
        title={sharedCopy.leaveTitle}
        body={sharedCopy.leaveBody}
        confirmLabel={sharedCopy.leaveYes}
        cancelLabel={sharedCopy.leaveNo}
        // 저장된 것을 지우는 게 아니라 쓰던 입력만 버리는 확인이라 빨강이 아닌 주 버튼 색(Modal.md)
        tone="primary"
        onConfirm={() => {
          setAsk(null);
          ask.leave();
        }}
        onCancel={() => setAsk(null)}
      />
    ) : null,
  };
}

/**
 * 지우기 전에 묻기. 지우기 버튼에서 `ask(이름, 지우는 일)`을 부르고 `modal`을 화면에 둔다.
 * `body`는 휴지통으로 가면 `sharedCopy.removeTrashBody`, 되돌릴 수 없으면 `removeForeverBody`
 */
export function useRemoveConfirm(o?: {
  body?: string;
  confirmLabel?: string;
  busy?: boolean;
}): {
  /** 이름이 빈 문자열이면 이름 없이 “지울까요?”. 줄마다 더 세게 알려야 하면 `warn`으로 본문을 덮어쓴다 */
  ask: (name: string, remove: () => void, warn?: string) => void;
  modal: ReactNode;
} {
  const [target, setTarget] = useState<{
    name: string;
    remove: () => void;
    warn?: string;
  } | null>(null);
  return {
    ask: (name, remove, warn) => setTarget({ name, remove, warn }),
    modal: target ? (
      <Modal
        title={target.name ? sharedCopy.removeQ(target.name) : sharedCopy.removeQPlain}
        body={target.warn ?? o?.body}
        // 이미 체크한 줄을 지울 때만 본문을 오류 색으로(2026-12-18 사용자 결정)
        bodyTone={target.warn ? 'danger' : undefined}
        confirmLabel={o?.confirmLabel ?? sharedCopy.removeYes}
        cancelLabel={sharedCopy.removeNo}
        busy={o?.busy}
        onConfirm={() => {
          setTarget(null);
          target.remove();
        }}
        onCancel={() => setTarget(null)}
      />
    ) : null,
  };
}
