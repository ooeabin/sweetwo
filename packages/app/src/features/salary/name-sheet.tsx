import { pickArtSet, suggestPickArt, type PickArtKey, type PickArtSet } from '@sweetwo/core';
import { BottomSheet, Button, IconPick, ShortText } from '@sweetwo/ui';
import { useState } from 'react';
import { copy } from './copy';

const NAME_MAX = 20;

/**
 * 이름 직접 정하기 시트(2026-12-02 사용자 결정): 목록에 없는 이름은 시트에서 입력받고 다음 단계로 넘어간다.
 * W-11 저축·투자 추가·W-01e 지출 추가 스테퍼 1단계의 질문 줄 오른쪽 ‘직접 정하기’ 버튼이 엶(W-01d 이름 고치기도).
 * 칩을 고르는 것과 같은 한 번의 동작으로 끝나게(입력 → ‘다음’ → 2단계) 하려고 1단계 안에 이름 칸을 두지 않음.
 * 제목은 그 화면 질문 그대로. 2026-12-09 사용자 결정: 치는 동안 ‘비슷한 이름’ 칩을 보여 주던 것은 없앰.
 *
 * 2026-12-18 사용자 결정 ‘직접 정하기 아이콘’(20 W-11·W-01e·W-01d): `artSet`을 주면 이름 칸 아래 아이콘 고르기
 * (ui `IconPick`, 세트 12개 = core `pickArtSet`). 기본값은 `pick-default`이고 ‘안 고름’은 없다.
 * 이름을 치면 core `suggestPickArt`가 키워드로 미리 고르고, 사람이 한 번 직접 바꾸면 이름을 고쳐도 덮어쓰지 않는다.
 * W-20 수입 ‘직접 정하기’는 아이콘을 고르지 않는다(`artSet` 없음)
 */
export function NameSheet({
  title,
  placeholder,
  initial = '',
  initialArt,
  artSet,
  chipArt,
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
  /** 이미 고른 아이콘(W-01d 줄 고치기·이어하기). 없으면 이름으로 미리 고름 */
  initialArt?: PickArtKey;
  /** 아이콘 세트(저축·투자 / 지출). 없으면 아이콘 고르기를 그리지 않음 */
  artSet?: PickArtSet;
  /**
   * 이름이 칩 이름과 같으면 그 칩 그림(W-01e·W-01d 지출). 아이콘을 직접 바꾸지 않았으면 아이콘을 보내지 않아
   * 줄은 지금처럼 칩 그림을 쓴다(칩 이름으로 만든 줄을 고칠 때 풍선으로 바뀌지 않게)
   */
  chipArt?: (name: string) => string | undefined;
  onClose: () => void;
  /** art: 고른 아이콘(artSet이 없거나 칩 그림을 그대로 쓸 때는 undefined) */
  onConfirm: (name: string, art?: PickArtKey) => void;
  /** 이 이름으로는 넘어갈 수 없으면 칸 아래 오류 한 줄(W-11: 종류 칩 이름과 같은 이름, 2026-12-09) */
  blocked?: (name: string) => string | undefined;
}) {
  const [v, setV] = useState(initial);
  // 처음 아이콘: 고른 적 있으면 그것, 아니면 이름으로 추천. 저장된 값이 이름 추천과 다르면 사람이 고른 것으로 본다
  const [art, setArt] = useState<PickArtKey>(
    () => initialArt ?? (artSet ? suggestPickArt(artSet, initial) : 'pick-default'),
  );
  const [touched, setTouched] = useState(
    () => !!artSet && !!initialArt && initialArt !== suggestPickArt(artSet, initial),
  );
  const name = v.trim();
  const error = name ? blocked?.(name) : undefined;
  const onName = (next: string) => {
    setV(next);
    if (artSet && !touched) setArt(suggestPickArt(artSet, next));
  };
  const confirm = () => {
    if (!artSet) return onConfirm(name);
    onConfirm(name, !touched && chipArt?.(name) ? undefined : art);
  };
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
          onClick={confirm}
        >
          {copy.next}
        </Button>
      }
    >
      {/* 2026-12-28 사용자 제보 ‘영역 간 간격도 수정 필요’: 이름 칸 ↔ 아이콘 묶음은 다른 질문이라 24 */}
      <div className="hg-stack" style={{ gap: 'var(--space-6)' }}>
        <ShortText
          label={copy.newLineName}
          value={v}
          onChange={onName}
          max={NAME_MAX}
          placeholder={placeholder}
          error={error}
        />
        {artSet && (
          <div className="hg-field">
            {/* 보이는 질문 글자(화면 읽기는 IconPick 그룹 이름이 같은 말을 읽음) */}
            <span className="hg-field__label" aria-hidden="true">
              {copy.pickArtQ}
            </span>
            <IconPick
              label={copy.pickArtQ}
              items={pickArtSet(artSet).map((k) => ({ key: k, label: copy.pickArtLabels[k] }))}
              value={art}
              onChange={(k) => {
                setArt(k);
                setTouched(true);
              }}
            />
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
