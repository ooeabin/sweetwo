import { invitePreview } from '@sweetwo/api';
import { CodeInput, QuestionLayout } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { paths } from '../../auth';
import { copy } from '../copy';
import { backScreen } from '../../frame';

// 초대 코드: 영문 대문자와 숫자 6자(헷갈리는 I, O, 0, 1은 안 씀). DB 검사와 같은 규칙
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

// P-01 합류 시작, 코드 직접 입력(2026-11-03 질문 화면 틀: 제목 위, 코드 칸 바로 아래)(O-01 ‘코드 입력하기’로 들어온 길). 링크로 오면 코드가 이미 있어 /i/:code로 바로 간다.
// 2026-11-11 D4: 로그인 뒤에도 O-06·S-12 ‘받은 초대 코드가 있어요 ›’, 합류 불가 ‘코드 다시 입력하기’로 옴.
// 2026-11-11 칸: 한 글자씩 6칸(CodeInput, O-07·S-12 코드 상자와 같은 모양). 붙여넣기·자동 채우기는 그대로
// 뒤로는 들어온 곳(state.from)으로, 없으면 O-01(S3-28: 합류 불가 화면으로 돌아가던 것)
export function P01CodeEntry() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const from = (useLocation().state as { from?: string } | null)?.from ?? paths.start;
  const [code, setCode] = useState('');
  const valid = CODE.test(code);
  // 헷갈리는 글자(0, 1, I, O)는 넣는 즉시 이유를 알려 줌(2026-11-15 3차 검토), 6자인데 틀리면 다시 확인
  const confusable = /[01IO]/.test(code);
  const bad = confusable || (code.length === 6 && !valid);
  /**
   * 2026-12-11 사용자 제보 “초대 받아서 코드 입력할 때 화면 전환에 번쩍거림이 있음”:
   * 넘어가자마자 초대 확인을 받느라 빈 뼈대(줄 세 개)가 잠깐 떴다가 초대 카드(그림 + 제목 + 버튼)로
   * 바뀌어 모양이 서로 달라 튀었다. 13 공통 상태 5번 ‘화면을 지우지 않는 로딩’대로 **이 화면을 그대로 두고
   * 버튼 안에서 기다렸다가** 넘어간다. 못 받아도(끊긴 초대 등) 그냥 넘어가 다음 화면이 안내한다
   */
  const go = async () => {
    if (!valid || busy) return;
    setBusy(true);
    await qc
      .ensureQueryData({ queryKey: ['invite-preview', code], queryFn: () => invitePreview(code) })
      .catch(() => undefined);
    setBusy(false);
    nav(`/i/${code}`, { state: { typed: true } });
  };

  return (
    <QuestionLayout
      title={copy.codeTitle}
      help={copy.codeHelp}
      onBack={() => nav(from, backScreen(true))}
      primary={{ label: copy.next, disabled: !valid, loading: busy }}
      onSubmit={() => void go()}
    >
      <div className="hg-field">
        <label className="hg-sr" htmlFor="p-01-code-input">
          {copy.codeLabel}
        </label>
        <CodeInput
          id="p-01-code-input"
          value={code}
          error={bad}
          autoFocus
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby={bad ? 'p-01-code-error' : undefined}
          onValue={(v) =>
            setCode(
              v
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
                .slice(0, 6),
            )
          }
        />
        {bad && (
          <p id="p-01-code-error" className="hg-help is-error" role="alert">
            {confusable ? copy.codeConfusable : copy.errors.invalid}
          </p>
        )}
      </div>
    </QuestionLayout>
  );
}
