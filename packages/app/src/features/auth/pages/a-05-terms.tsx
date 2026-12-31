import { completeSignup, fetchMe, fetchSocialName, qk } from '@sweetwo/api';
import { formatDateFull, todayKst } from '@sweetwo/core';
import { ConsentGroup, QuestionLayout } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { sharedCopy } from '../../../shared/copy';
import { spaceQuery } from '../../../shared/space-query';
import { toast } from '../../../shared/toast';
import { useHardwareBack } from '../back';
import { ConsentDocSheet, openPolicy, type ConsentDocKey } from '../consent-doc';
import { copy } from '../copy';
import { paths, pendingInvitePath } from '../flow';
import { prefs } from '../prefs';
import { signOut } from '../sign-out';
import { useAuthStore } from '../store';

// 필수 4개: 만 18세 확인(보기 없음, 묶음 맨 위) + 약관 3개(15 A-05 2a, 4번)
const REQUIRED = ['adult', 'terms', 'privacy', 'spaceSharing'] as const;

// A-05 약관 동의. ‘동의하고 계속하기’ = 계정 생성(A-04 이메일 함께).
// 뒤로(꺾쇠, Esc, Android 하드웨어 뒤로) = 가입 취소: 로그아웃하고 A-02(계정은 만들지 않음, 2026-11-10)
export function A05Terms() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const clearSignup = useAuthStore((s) => s.clearSignup);
  // 화면에 들어올 때의 가입 값. 가입이 끝나 store를 비워도 이 화면이 A-02로 튀지 않게.
  const [signup] = useState(() => useAuthStore.getState().signup);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [doc, setDoc] = useState<ConsentDocKey | null>(null);
  const cancel = (via: 'back' | 'hardware_back' = 'back') => {
    if (saving) return;
    track('signup_cancelled', { screen_id: 'A-05', via });
    void signOut().finally(() => nav(paths.login, { replace: true }));
  };
  useHardwareBack(() => cancel('hardware_back'), !!signup && !doc);
  if (!signup) return <Navigate to={paths.login} replace />;

  const ready = REQUIRED.every((k) => checked[k]);
  const submit = async () => {
    setSaving(true);
    try {
      await completeSignup({
        provider: signup.provider,
        notifyEmail: signup.notifyEmail,
        marketing: !!checked.marketing,
      });
      clearSignup();
      // 마케팅 받기에 동의했으면 처리 결과(날짜, 동의, 보낸 곳)를 알림(31 5-1). 알림 센터에도 남음(서버)
      if (checked.marketing)
        toast(sharedCopy.marketingResult(true, formatDateFull(todayKst())));
      // 온보딩 O-03(2026-11-10 O-10 없앰). 앱 잠금(A-06)은 2026-11-13부터 가입 직후가 아니라 온보딩 마지막 화면(O-55) 뒤·합류 뒤에 권장.
      // 초대 링크(P-01)에서 왔으면 그리로 돌아가 합류를 이어 간다
      // 앱을 다시 열어 sessionStorage가 비었어도 이 기기에 남긴 초대로(2026-11-14 R2)
      const back = prefs.returnTo() ?? pendingInvitePath();
      prefs.setReturnTo(null);
      // 2026-12-10 사용자 제보 “약관 동의 → 이름 화면으로 넘어갈 때 깜빡거림”: 홈(`/`)으로 보내면
      // 게이트가 계정을 받는 동안 홈 틀을 그렸다가 온보딩으로 되돌렸다. 갓 만든 계정이라 캐시가 비어 있으니
      // 버튼이 아직 로딩인 동안 계정과 공간을 미리 받아 두고 **온보딩 첫 화면으로 바로** 간다(뼈대도 안 보임)
      await Promise.all([
        qc.fetchQuery({ queryKey: qk.me, queryFn: fetchMe }),
        qc.fetchQuery(spaceQuery),
        // O-03이 미리 채우는 소셜 이름도 같이(나중에 들어오면 빈 칸이 뒤늦게 채워지며 움직인다)
        qc.fetchQuery({
          queryKey: ['social-name'],
          queryFn: fetchSocialName,
          staleTime: Infinity,
        }),
      ]).catch(() => undefined); // 못 받아도 화면에서 다시 받는다
      // 뒤로 돌아갈 수 없는 이동이라 replace지만 사람이 ‘다음’을 누른 흐름이라 전환은 앞으로(2026-12-10)
      nav(back ?? paths.onboarding, { replace: true, state: { enter: 'fwd' } });
    } catch {
      setSaving(false);
      toast(copy.signupFailed, { label: copy.retry, onClick: () => void submit() });
    }
  };

  return (
    <>
      <QuestionLayout
        title={copy.termsTitle}
        help={copy.termsHelp}
        onBack={() => cancel()}
        primary={{ label: copy.agreeContinue, disabled: !ready, loading: saving }}
        onSubmit={() => void submit()}
      >
        <ConsentGroup
          allLabel={copy.agreeAll}
          checked={checked}
          onChange={setChecked}
          viewLabel={copy.view}
          requiredLabel={copy.requiredAll}
          foldLabel={copy.foldRequired}
          items={[
            { key: 'adult', label: copy.adult, required: true },
            {
              key: 'terms',
              label: copy.terms,
              required: true,
              onView: () => openPolicy(copy.termsUrl.terms),
            },
            {
              key: 'privacy',
              label: copy.privacy,
              required: true,
              onView: () => setDoc('privacy'),
            },
            {
              key: 'spaceSharing',
              label: copy.spaceSharing,
              required: true,
              onView: () => setDoc('spaceSharing'),
            },
            {
              key: 'marketing',
              label: copy.marketing,
              required: false,
              onView: () => setDoc('marketing'),
            },
          ]}
        />
      </QuestionLayout>
      {doc && <ConsentDocSheet doc={doc} onClose={() => setDoc(null)} />}
    </>
  );
}
