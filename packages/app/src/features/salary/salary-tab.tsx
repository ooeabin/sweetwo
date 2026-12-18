import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { LoadErrorCard, MainFrame, SkelBody, type SkelShape } from '../frame';
import { copy } from './copy';
import {
  useCheckRealtime,
  useGoalRealtime,
  useSpace,
  useSplitRealtime,
} from './data';
import { useTogetherRealtime } from './together';
import { W01Receipt } from './pages/w-01-receipt';
import { W01tTemplates } from './pages/w-01t-templates';
import { W02PaydayConfirm } from './pages/w-02-payday-confirm';
import { planPath, salaryPaths } from './paths';
import { activePlanTemplate } from '@sweetwo/core';
import { useSplits } from './data';

/** 상대가 월급 계획·체크를 바꾸면 Realtime으로 바로 다시 읽음(W-01·W-02 같이) */
function useSalaryRealtime() {
  const space = useSpace();
  useSplitRealtime(space.data?.id);
  useCheckRealtime(space.data?.id);
  useGoalRealtime(space.data?.id);
  // 저축·투자 묶음(2026-11-18 W-13을 합침): 상대가 묶음을 고치면 바로 다시 읽음(저금·체크·월급 계획은 위 셋이 이미)
  useTogetherRealtime(space.data?.id);
}

/**
 * W-02 이번 달 월급 체크(/salary, 월급 탭 첫 화면). 옛 구간 탭 주소 `/salary?view=plan`(알림·위젯·딥링크)은
 * 쿼리(who, line)를 살려 W-01 `/salary/plan`으로 넘김(2026-11-18 구간 탭 없앰)
 */
export function SalaryTab() {
  const [params] = useSearchParams();
  useSalaryRealtime();
  if (params.get('view') === 'plan')
    return <Navigate to={planPath({ who: params.get('who'), line: params.get('line') })} replace />;
  return <W02PaydayConfirm />;
}

/**
 * W-01 월급 계획 영수증(/salary/plan/:id, 2026-12-03 ADR 0012).
 * 보관함에서 고른 템플릿 하나를 그린다(없는 id면 보관함으로)
 */
export function SalaryPlanTab() {
  const { id } = useParams();
  useSalaryRealtime();
  return <W01Receipt templateId={id} />;
}

/** W-01t 월급 템플릿(/salary/plan). 옛 링크(쿼리·해시가 붙은 /salary/plan)는 이번 달 템플릿으로 넘김 */
export function SalaryTemplatesTab() {
  const loc = useLocation();
  useSalaryRealtime();
  if (loc.search || loc.hash)
    return <Navigate to={`${salaryPaths.plan}${loc.search}${loc.hash}`} replace />;
  return <W01tTemplates />;
}

/**
 * /salary/plan/current → 이번 달 쓰는 템플릿 영수증(쿼리·해시 그대로, 2026-12-03 ADR 0012).
 * 아직 템플릿이 없으면(첫 사용) 보관함(W-01t)으로 — 첫 템플릿은 W-02 빈 상태에서 둘이 같이 만든다
 * (2026-12-07 ADR 0013 결정 3, 예전 ‘그 자리에서 추천값 한 벌 자동 생성’은 없앰)
 */
export function PlanCurrentRedirect() {
  const loc = useLocation();
  const splits = useSplits();
  useSalaryRealtime();
  const joints = splits.data?.filter((x) => x.owner_user_id === null) ?? [];
  const active = activePlanTemplate(joints);
  // 못 불러오면 오류 카드 + 다시 시도(13 공통 상태 7번, S5-02)
  if (splits.isError && !splits.data)
    return <SalaryLoadError value="plan" onRetry={() => void splits.refetch()} />;
  if (!splits.data) return <SalaryLoading value="plan" />;
  return (
    <Navigate
      to={
        active
          ? `${salaryPaths.planOf(active.id)}${loc.search}${loc.hash}`
          : `${salaryPaths.templates}`
      }
      replace
    />
  );
}

/**
 * 머리 제목(2026-11-18): 서랍 줄 이름과 같게. W-02 = ‘이번 달 월급 체크’, 월급 계획 쪽 = ‘월급 템플릿’
 * (2026-12-03 ADR 0012. 영수증 W-01은 그 템플릿 이름을 쓰고, 여기 제목은 뼈대·오류 화면용)
 */
export function useSalaryTitle(view: 'month' | 'plan') {
  // 화면 이름 = 서랍 줄 이름(2026-11-18), 날짜 없는 사람 W-02도 같은 개편 모양이라 같은 제목(2026-11-19)
  return view === 'plan' ? copy.planTitle : copy.monthTitle;
}

/**
 * 월급 탭 불러오는 중(13 공통 상태 5번, 2026-11-12 QA 5구간 S5-11): 구간 탭은 그대로 두고 본문 자리만 뼈대
 */
/**
 * 월급 탭 불러오는 중. 뼈대 모양·바탕은 **실제 화면과 같게**(2026-12-08 뼈대 모양 점검):
 * W-02는 흰 바탕 위 버터 옐로 포스트잇 한 장, W-01t 템플릿 목록은 회색 바탕, 영수증(W-01)은 흰 바탕.
 */
export function SalaryLoading({
  value,
  tone,
  shape = 'cards',
}: {
  value: 'month' | 'plan';
  /** 회색 바탕 화면(W-01t 템플릿 목록). W-02 뼈대에는 상자 간격을 자동으로 적용한다 */
  tone?: 'alt';
  shape?: SkelShape;
}) {
  const title = useSalaryTitle(value);
  const month = value === 'month';
  return (
    <MainFrame
      current="salary"
      page={{ title }}
      tone={month ? 'alt' : tone}
      columns={[
        <div key="l" className="hg-stack">
          <SkelBody shape={month ? 'paper' : shape} />
        </div>,
      ]}
    />
  );
}

/**
 * 월급 탭을 못 불러옴(13 공통 상태 7번, 2026-11-12 QA 5구간 S5-02): 구간 탭 + 오류 카드 “잠시 문제가 생겼어요” + ‘다시 시도’.
 * 홈 큰 상자 오류 카드(H-03)와 같은 모양.
 */
export function SalaryLoadError({
  value,
  onRetry,
}: {
  value: 'month' | 'plan';
  onRetry: () => void;
}) {
  const title = useSalaryTitle(value);
  return (
    <MainFrame
      current="salary"
      page={{ title }}
      columns={[
        <div key="l" className="hg-stack">
          <LoadErrorCard onRetry={onRetry} />
        </div>,
      ]}
    />
  );
}

/**
 * 옛 W-02 끝 주소 /salary/done(2026-11-12 화면 없앰, 옛 링크·알림) → W-02(/salary, who는 그대로).
 * 다 끝난 달은 W-02 막대 아래 한 줄로 보임
 */
export function DoneRedirect() {
  const [params] = useSearchParams();
  const who = params.get('who');
  return <Navigate to={who ? `/salary?who=${encodeURIComponent(who)}` : '/salary'} replace />;
}

/** 옛 주소 /salary/split(알림 링크 등) → /salary/plan(who는 그대로) */
export function SplitRedirect() {
  const [params] = useSearchParams();
  return <Navigate to={planPath({ who: params.get('who') })} replace />;
}

/** 옛 W-13 저금 목록 주소 /salary/items(2026-11-18 없앰) → W-01 저축·투자 묶음(/salary/plan#saving) */
export function SavingListRedirect() {
  const [params] = useSearchParams();
  const from = params.get('from');
  return (
    <Navigate
      to={`/salary/plan${from ? `?from=${encodeURIComponent(from)}` : ''}#saving`}
      replace
    />
  );
}
