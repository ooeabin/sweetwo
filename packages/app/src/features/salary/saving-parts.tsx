import {
  Badge,
  BottomSheet,
  Button,
  Lead,
  leadOf,
  ListRow,
  PageHeader,
  QuestionLayout,
} from '@sweetwo/ui';
import { useNavigate } from 'react-router-dom';
import { sharedCopy } from '../../shared/copy';
import { money, useMask } from '../../shared/mask';
import { LoadErrorCard, MainFrame } from '../frame';
import { copy } from './copy';
import { savingPaths } from './paths';
import { useFirstSaving, type SavingItem } from './saving';

/**
 * 저금 항목 줄(GoalRow, 홈 H-02와 저금 목록): 저금통 그림 + 이름(파트너 항목은 이름 칩) + “모은 금액 300만 원”.
 * 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 진행 %·‘달성’ 배지·막대는 없앴다
 */
export function SavingGoalRow({
  item: i,
  masked,
  onClick,
}: {
  item: SavingItem;
  masked: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="hg-goalrow" onClick={onClick}>
      <Lead {...leadOf('line', 'saving')} />
      <span className="hg-goalrow__name">
        {i.goal.name}
        {i.owner === 'partner' && i.ownerName && <Badge kind="temp">{i.ownerName}</Badge>}
      </span>
      <span className="hg-goalrow__sub">{copy.listSaved(money(i.saved, masked))}</span>
    </button>
  );
}

/**
 * 첫 저금 빈 줄(2026-11-09, 20 ‘첫 저금’): 내 저금이 없을 때 체크리스트 저금 묶음 자리에 “+ 저금 추가 (여유 자금 {n})” → W-11a.
 * 홈 H-03과 W-02에서 씀(H-02 회색 제안 문장 대신). 보여 줄 때가 아니면 null
 */
export function FirstSavingRow({
  from,
  go,
}: {
  from: 'home' | 'salary';
  go: (to: string) => void;
}) {
  const f = useFirstSaving();
  const { masked } = useMask();
  if (!f.show) return null;
  const left = money(f.left, masked);
  return (
    <div className="hg-list">
      <ListRow
        icon="plus"
        label={from === 'home' ? copy.firstSaving(left) : copy.firstSavingIn(left)}
        chevron={false}
        onClick={() => go(`${savingPaths.add}?from=${from}`)}
      />
    </div>
  );
}

/**
 * 저금 화면을 못 불러옴(13 공통 상태 7번, 2026-11-12 QA 7구간 S7-04): W-10·W-13 = ‘‹ 저금’ 머리 + 오류 카드
 * “잠시 문제가 생겼어요” + ‘다시 시도’(월급 탭 SalaryLoadError와 같은 모양)
 */
export function SavingLoadError({ onBack, onRetry }: { onBack: () => void; onRetry: () => void }) {
  return (
    <MainFrame
      sub="detail"
      current="salary"
      columns={[
        <div key="l" className="hg-stack">
          <PageHeader
            title={copy.listTitle}
            backLabel={copy.back}
            backTo={copy.tabTitle}
            onBack={onBack}
          />
          <LoadErrorCard onRetry={onRetry} />
        </div>,
      ]}
    />
  );
}

/** 질문 화면(W-10a)을 못 불러옴(S7-04): W-05와 같은 오류 질문 화면 + ‘다시 시도’ */
export function SavingQuestionError({
  onBack,
  onRetry,
}: {
  onBack: () => void;
  onRetry: () => void;
}) {
  return (
    <QuestionLayout
      title={sharedCopy.errorTitle}
      onBack={onBack}
      primary={{ label: sharedCopy.retry }}
      onSubmit={onRetry}
    />
  );
}

/**
 * W-11 끝 물음(20 W-11 고친 점): 미합류면 초대(S-12). ‘같이 모을까요?’(→ W-15)는 2026-11-30 없앰(ADR 0011).
 * 2026-11-18 W-11 끝이 W-01로 바뀌어 W-01과 W-10 어느 쪽에서든 엶
 */
export function SavingAskSheet({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  return (
    <BottomSheet
      title={copy.inviteAskQ}
      onClose={onClose}
      actions={
        <div className="hg-stack" style={{ gap: 'var(--space-2)' }}>
          <Button
            block
            variant="primary"
            onClick={() => nav('/settings/couple?invite=1', { replace: true })}
          >
            {copy.inviteAskYes}
          </Button>
          <Button block variant="ghost" onClick={onClose}>
            {copy.laterAnswer}
          </Button>
        </div>
      }
    />
  );
}
