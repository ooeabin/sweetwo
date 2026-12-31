import { LoadErrorCard, MainFrame } from '../frame';
import { copy } from './copy';

/** 설정 화면을 불러오지 못했을 때(빈 화면 대신, 2026-11-03): 2026-12-31부터 다른 화면과 같은 공통 못 불러옴 카드 + ‘다시 시도’ */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <MainFrame
      current={null}
      page={{ title: copy.title }}
      columns={[<LoadErrorCard key="l" onRetry={onRetry} />]}
    />
  );
}
