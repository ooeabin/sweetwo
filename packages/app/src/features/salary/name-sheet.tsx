import { BottomSheet, Button, ShortText } from '@sweetwo/ui';
import { useState } from 'react';
import { copy } from './copy';

const NAME_MAX = 20;

/**
 * 이름 직접 정하기 시트(2026-12-02 사용자 결정): 목록에 없는 이름은 시트에서 입력받고 다음 단계로 넘어간다.
 * W-11 저축·투자 추가·W-01e 지출 추가 스테퍼 1단계의 질문 줄 오른쪽 ‘직접 정하기’ 버튼이 엶(W-01d 이름 고치기도).
 * 칩을 고르는 것과 같은 한 번의 동작으로 끝나게(입력 → ‘다음’ → 2단계) 하려고 1단계 안에 이름 칸을 두지 않음.
 * 제목은 그 화면 질문 그대로. 2026-12-09 사용자 결정: 치는 동안 ‘비슷한 이름’ 칩을 보여 주던 것은 없앰
 */
export function NameSheet({
  title,
  placeholder,
  initial = '',
  onClose,
  onConfirm,
  blocked,
}: {
  /** 시트 제목 = 그 화면의 질문(“어떤 저축·투자예요?” / “어떤 지출이에요?”) */
  title: string;
  /** 이름 칸 자리표시(그 화면에 어울리는 보기, 2026-12-02 사용자 결정) */
  placeholder: string;
  /** 이미 직접 정해 둔 이름(이어하기) */
  initial?: string;
  onClose: () => void;
  onConfirm: (name: string) => void;
  /** 이 이름으로는 넘어갈 수 없으면 칸 아래 오류 한 줄(W-11: 종류 칩 이름과 같은 이름, 2026-12-09) */
  blocked?: (name: string) => string | undefined;
}) {
  const [v, setV] = useState(initial);
  const name = v.trim();
  const error = name ? blocked?.(name) : undefined;
  return (
    <BottomSheet
      title={title}
      onClose={onClose}
      closeLabel={copy.close}
      actions={
        <Button
          block
          variant="primary"
          disabled={name === '' || error !== undefined}
          onClick={() => onConfirm(name)}
        >
          {copy.next}
        </Button>
      }
    >
      <div className="hg-stack">
        <ShortText
          label={copy.newLineName}
          value={v}
          onChange={setV}
          max={NAME_MAX}
          placeholder={placeholder}
          error={error}
        />
      </div>
    </BottomSheet>
  );
}
