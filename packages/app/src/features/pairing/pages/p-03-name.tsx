import { sameNickname } from '@sweetwo/core';
import { QuestionLayout, QuestionSkeleton, ShortText } from '@sweetwo/ui';
import { useState } from 'react';
import { copy } from '../copy';
import { saveMe, saveSpace } from '../data';
import { useJoinStep } from '../join-step';

// P-03 내 이름(Q5, O-03과 같음): 1~10자, 시작한 사람이 입력해 둔 이름(또는 소셜 로그인 이름)이 채워짐. 앱 전체의 {나}.
export function P03Name() {
  const s = useJoinStep('p-03');
  const d = s.d;
  const [v, setV] = useState<string | null>(null);
  if (!d.ready || !d.me)
    return (
      <QuestionSkeleton title={copy.nameTitle} chapter={s.chapter} onBack={s.onBack ?? null} />
    );
  const saved = d.me.nickname ?? '';
  const value = v ?? saved;
  const name = value.trim();
  // 2026-12-11 사용자 제보: 초대한 사람과 같은 이름은 막는다(core sameNickname, 앞뒤·가운데 공백과 영문 대소문자 무시)
  const taken = sameNickname(name, d.starterName);
  const error = !name && v !== null ? copy.nameRequired : taken ? copy.nameTaken(d.starterName) : undefined;
  return (
    <QuestionLayout
      chapter={s.chapter}
      title={copy.nameTitle}
      help={d.starterName ? copy.nameHelpWith(d.starterName) : copy.nameHelp}
      onBack={s.onBack}
      primary={{ label: copy.next, disabled: !name || taken, loading: s.saving }}
      onSubmit={() =>
        name &&
        !taken &&
        void s.done(async () => {
          if (name === saved) return;
          await saveMe({ nickname: name });
          await saveSpace({ partner_nickname: name }); // 시작한 사람 화면의 파트너 이름
        })
      }
    >
      <ShortText
        label={copy.nameTitle}
        value={value}
        onChange={setV}
        max={10}
        placeholder={copy.namePlaceholder}
        error={error}
      />
    </QuestionLayout>
  );
}
