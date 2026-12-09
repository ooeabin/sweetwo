import { nameChipLike } from '@sweetwo/core';
import { BottomSheet, Button, Chip, Illustration, ShortText } from '@sweetwo/ui';
import { useState } from 'react';
import type { NameChip } from '../../shared/name-chips';
import { copy } from './copy';

const NAME_MAX = 20;
/** 비슷한 이름은 몇 개만(시트가 길어지지 않게) */
const SUGGEST_MAX = 6;

/**
 * 이름 직접 정하기 시트(2026-12-02 사용자 결정): 목록에 없는 이름은 시트에서 입력받고 다음 단계로 넘어간다.
 * W-11 저축·투자 추가·W-01e 지출 추가 스테퍼 1단계의 질문 줄 오른쪽 ‘직접 정하기’ 버튼이 엶.
 * 칩을 고르는 것과 같은 한 번의 동작으로 끝나게(입력 → ‘다음’ → 2단계) 하려고 1단계 안에 이름 칸을 두지 않음.
 *
 * 2026-12-02 사용자 제보 “바텀시트가 너무 허전한데”: 제목을 그 화면 질문 그대로 쓰고, 치는 동안 비슷한 이름을
 * 칩으로 보여 준다(‘여행비’를 치면 ‘여행’ — 같은 뜻을 다른 이름으로 또 만들지 않게. 누르면 그 칩으로 바로 2단계)
 */
export function NameSheet({
  title,
  placeholder,
  initial = '',
  chips,
  onClose,
  onPickChip,
  onConfirm,
  blocked,
}: {
  /** 시트 제목 = 그 화면의 질문(“어떤 저축·투자예요?” / “어떤 지출이에요?”) */
  title: string;
  /** 이름 칸 자리표시(그 화면에 어울리는 보기, 2026-12-02 사용자 결정) */
  placeholder: string;
  /** 이미 직접 정해 둔 이름(이어하기) */
  initial?: string;
  /** 고를 수 있는 칩 모두(이미 있는 이름은 부르는 쪽에서 뺌) */
  chips: readonly NameChip[];
  onClose: () => void;
  /** 비슷한 이름 칩을 눌렀을 때 */
  onPickChip: (c: NameChip) => void;
  onConfirm: (name: string) => void;
  /** 이 이름으로는 넘어갈 수 없으면 칸 아래 오류 한 줄(W-11: 종류 칩 이름과 같은 이름, 2026-12-09) */
  blocked?: (name: string) => string | undefined;
}) {
  const [v, setV] = useState(initial);
  const name = v.trim();
  // 친 글자가 들어 있거나, 친 이름 안에 칩 이름이 들어 있는 것(‘여행비’ → ‘여행’, core nameChipLike:
  // 한 글자 칩 ‘금’은 띄어쓰기 낱말로만, 2026-12-09). 같은 칩이 ‘추천’과 제 주제 묶음 양쪽에 있어 key로 한 번만
  const like = name
    ? [...new Map(chips.map((c) => [c.key, c])).values()]
        .filter((c) => nameChipLike(name, c.name))
        .slice(0, SUGGEST_MAX)
    : [];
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
        {/* 2026-12-02 사용자 결정: 안내 한 줄(‘목록에 없는 이름을 직접 입력해요’)은 뺌 — 자리표시가 이미 보기를 보여 줌 */}
        {like.length > 0 && (
          <div className="hg-chipgroups">
            <p className="hg-chipgroups__title">{copy.nameLike}</p>
            <div className="hg-form__chips">
              {like.map((c) => (
                <Chip key={c.key} small onClick={() => onPickChip(c)}>
                  {c.art && <Illustration name={c.art} className="hg-chip__art" />}
                  {c.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
