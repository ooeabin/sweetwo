import { Navigate, useParams, type RouteObject } from 'react-router-dom';
import type { QueryClient } from '@tanstack/react-query';
import { screenLoader, type ScreenData } from './shared/screen-load';
import {
  A01Launch,
  A02Login,
  A03BrowserWait,
  A04NotifyEmail,
  A05Terms,
  A06LockSetup,
  A08SessionExpired,
  A08NewDevice,
  A05rReconsent,
  A02Restore,
  AuthCallback,
  O01Start,
  RequireAccount,
  paths,
} from './features/auth';
import {
  assetsData,
  rankData,
  F03AssetAdd,
  F01Summary,
  F02Items,
  F03qQuick,
  F03eShareConnect,
  F04Item,
  F08Rank,
  F08cRankConsent,
  F04aMatured,
  F04bSold,
} from './features/assets';
import { DevUiGallery } from './features/dev';
import {
  calendarData,
  Y04Calendar,
  Y05Budget,
  Y05CareDay,
  Y07CareAdd,
  Y08Record,
  Y09GiftLog,
} from './features/calendar';
import {
  S10Settings,
  S11Me,
  S12Couple,
  S12aUnlinkIntro,
  S12cUnlinkConfirm,
  S12dUnlinkReview,
  S12gReconnect,
  S13Sharing,
  S15Security,
  S18Data,
  S18bDelete,
  S19About,
  S19aInquiry,
  S19aInquiries,
  S19bAccess,
  S20Help,
  S21Trash,
  S12hUnlinked,
  S11aNickname,
  S11bNotifyEmail,
  S11ePhoto,
  S01Guides,
  S02ChecklistItem,
  S03Guide,
  S11dPlanDay,
  S11cSalary,
  S11gMarriage,
  S11hWeddingDate,
  S11iBirthYear,
  S22WidgetSettings,
  S14Notifications,
  S14aQuiet,
  settingsData,
  trashData,
} from './features/settings';
import { noticesData } from './features/frame';
import { N02Notifications, N04Notices } from './features/notifications';
import { H01Home } from './features/home';
import {
  monthArchiveData,
  paydayCheckData,
  savingItemData,
  planData,
  AchieveWatch,
  DoneRedirect,
  SalaryTab,
  W10bAdjust,
  W12bNextSaving,
  W14Notes,
  W14aNoteEdit,
  W20aDistribute,
  W20MoneyIn,
  W20bMoneyInList,
  W01dSpendLine,
  W21MonthArchive,
  SplitRedirect,
  W10SavingItem,
  W10aSavingEdit,
  W11SavingAdd,
  W12SavingAchieved,
  W12aSavingAfter,
  SalaryPlanTab,
  SalaryTemplatesTab,
  PlanCurrentRedirect,
  SavingListRedirect,
} from './features/salary';
import {
  AFTER_FIRST_SAVING_PATH,
  O07InviteSheet,
  OnboardingGate,
  OnboardingRoute,
} from './features/onboarding';
import { JoinRoute, P01CodeEntry, P01JoinStart } from './features/pairing';
import { CS19NotFound, RouteError } from './shared/cs-19-not-found';

/** 옛 목표 상세 주소(/goals/:id…) → 저금 항목 상세(W-10) */
function GoalRedirect() {
  const { id = '' } = useParams();
  return <Navigate to={/^[0-9a-f-]{36}$/.test(id) ? `/salary/items/${id}` : '/salary'} replace />;
}

// 경로 표. 화면 ID를 주석으로 남긴다. 모든 화면은 A-01(실행 판단) 아래에.
export const routes: RouteObject[] = [
  {
    element: <A01Launch />, // A-01 실행, 자동 로그인 판단 + 잠금(A-06 해제) + 토스트
    errorElement: <RouteError />, // 13 공통 상태 7번(화면 오류), 19번(없는 주소)
    children: [
      {
        path: paths.home,
        element: (
          <RequireAccount>
            <OnboardingGate>
              <H01Home />
              <AchieveWatch quiet />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // 홈 H-01~06
      {
        path: AFTER_FIRST_SAVING_PATH, // O-07 첫 저금 직후 초대 시트(홈 위) → A-06 → 홈(2026-11-13)
        element: (
          <RequireAccount>
            <OnboardingGate>
              <H01Home />
              <O07InviteSheet />
            </OnboardingGate>
          </RequireAccount>
        ),
      },
      ...(
        [
          ['/salary/split', <SplitRedirect key="w01r" />], // 옛 W-01 주소 → /salary/plan(2026-11-18)
          // W-01b·W-01c 분담 도우미는 2026-11-30 없앰(ADR 0011): 옛 알림 링크는 W-01로
          ['/salary/split/*', <Navigate key="w01b" to="/salary/plan" replace />],
          ['/salary', <SalaryTab key="w02" />], // W-02 이번 달 월급 체크(옛 ?view=plan은 /salary/plan으로 넘김)
          ['/salary/plan', <SalaryTemplatesTab key="w01t" />], // W-01t 월급 템플릿(2026-12-03 ADR 0012)
          ['/salary/plan/current', <PlanCurrentRedirect key="w01c" />], // → 이번 달 쓰는 템플릿
          ['/salary/plan/:id', <SalaryPlanTab key="w01" />], // W-01 그 템플릿 영수증
          ['/salary/done', <DoneRedirect key="w02e" />], // 옛 W-02 끝(2026-11-12 없앰) → W-02
          ['/salary/review', <Navigate key="w05" to="/salary" replace />], // 옛 W-05 월급 전 확인(2026-11-15 없앰, 알림 옛 링크) → W-02
          ['/salary/items', <SavingListRedirect key="w13r" />], // 옛 W-13(2026-11-18 없앰) → W-01 저축·투자 묶음
          ['/salary/items/new/:step?', <W11SavingAdd key="w11" />], // W-11a~d 저금 항목 추가
          ['/salary/items/:id', <W10SavingItem key="w10" />], // W-10 저금 항목 상세
          ['/salary/items/:id/edit/:field', <W10aSavingEdit key="w10a" />], // W-10a 고치기
          ['/salary/items/:id/achieved', <W12SavingAchieved key="w12" />], // W-12 달성 축하
          ['/salary/items/:id/after', <W12aSavingAfter key="w12a" />], // W-12a 달성 뒤
          // v2.2 같이 모으기와 돈 기록(20 ‘월급 탭 v2.2’, PR 10)
          ['/salary/items/:id/adjust/:step?', <W10bAdjust key="w10b" />], // W-10b 모은 금액 바로잡기
          ['/salary/items/:id/next', <W12bNextSaving key="w12b" />], // W-12b 다음엔 뭘 같이 모을까요
          ['/salary/items/:id/notes', <W14Notes key="w14" />], // W-14 쓸 곳 메모(저금)
          ['/salary/items/:id/notes/:note', <W14aNoteEdit key="w14a" />], // W-14a
          // W-15·W-15a·묶음 메모·W-12 묶음 축하는 2026-11-30 없앰(ADR 0011): 옛 링크는 W-01 저축·투자 묶음으로
          ['/salary/bundles/*', <Navigate key="w15" to="/salary/plan#saving" replace />],
          ['/salary/money-in', <W20MoneyIn key="w20" />], // W-20 수입 입력하기
          ['/salary/money-in/list', <W20bMoneyInList key="w20b" />], // W-20b 수입 기록(고치기·지우기)
          ['/salary/archive', <W21MonthArchive key="w21" />], // W-21 지난 달 모아보기
          ['/salary/lines/:id', <W01dSpendLine key="w01d" />], // W-01d 지출 줄 상세(2026-12-04)
          ['/salary/money-in/:id', <W20aDistribute key="w20a" />], // W-20a 저금에 나눠 넣기
        ] as const
      ).map(([path, el]) => ({
        path,
        element: (
          <RequireAccount>
            <OnboardingGate>{el}</OnboardingGate>
          </RequireAccount>
        ),
      })),
      // 2026-11-08 목표 탭 없앰(ADR 0007): 옛 주소(알림 링크 등)는 월급 탭으로
      { path: '/goals', element: <Navigate to="/salary" replace /> },
      { path: '/goals/:id/*', element: <GoalRedirect /> },
      {
        path: '/assets',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F01Summary />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-01 자산 관리 한 장 목록(2026-11-30)
      {
        path: '/assets/items',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F02Items />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-02 종류 목록 ?grp=(2026-11-30). 옛 주소(?side=, grp 없음)는 F-01로
      // 2026-11-30 F-01b 달마다 순자산 없앰(막대는 F-01 순자산 아래): 옛 주소는 F-01로
      { path: '/assets/trend', element: <Navigate to="/assets" replace /> },
      {
        path: '/calendar',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <Y04Calendar />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // Y-04 달력(캘린더 첫 화면, 2026-11-17)
      // 옛 주소(예전 Y-01 일정 목록 /calendar/list, 예전 달력 /calendar/month, 알림에 이미 저장된 링크)는 Y-04로
      { path: '/calendar/list', element: <Navigate to="/calendar" replace /> },
      { path: '/calendar/month', element: <Navigate to="/calendar" replace /> },
      {
        path: '/calendar/day/:id',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <Y05CareDay />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // Y-05 경조사 상세
      {
        path: '/calendar/day/:id/budget',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <Y05Budget />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // Y-05 쓸 금액 수정
      {
        path: '/calendar/day/:id/record/:step?',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <Y08Record />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // Y-08 다녀온 뒤 기록
      {
        path: '/calendar/gifts',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <Y09GiftLog />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // Y-09 선물 기록
      {
        path: '/notifications',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <N02Notifications />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // N-02 알림 화면(좁은 창)
      {
        path: '/notices',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <N04Notices />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // N-04 공지(서랍 ‘공지’, 홈 공지 띠 ‘보기’)
      {
        path: '/settings',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S10Settings />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-10 설정 홈
      {
        path: '/settings/me',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11Me />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11 내 정보
      {
        path: '/settings/couple',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S12Couple />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-12 우리 둘 정보
      {
        path: '/settings/couple/unlink',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S12aUnlinkIntro />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-12a 연결 해제 안내
      {
        path: '/settings/couple/unlink/confirm',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S12cUnlinkConfirm />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-12c 입력 후 보내기
      {
        path: '/settings/couple/unlink/review',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S12dUnlinkReview />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-12d 자산 정리 안 확인, 동의
      {
        path: '/settings/couple/unlinked',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S12hUnlinked />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-12h 혼자 쓰기 전환
      {
        path: '/settings/couple/reconnect',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S12gReconnect />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-12g 다시 연결 수락
      {
        path: '/settings/visibility',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S13Sharing />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-13 공개 범위(v2.2 한 목록)
      // S-13p 상대에게 보이는 모습은 2026-11-30 없앰(ADR 0011) → S-13
      {
        path: '/settings/visibility/preview',
        element: <Navigate to="/settings/visibility" replace />,
      },
      {
        path: '/settings/trash',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S21Trash />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-21 휴지통
      {
        path: '/settings/widgets',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S22WidgetSettings />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-22 위젯 설정(모바일 앱만)
      {
        path: '/settings/about',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S19About />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-19 앱 정보
      {
        path: '/settings/help',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S20Help />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-20 도움말
      {
        path: '/settings/help/inquiry',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S19aInquiry />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-19a 문의하기
      {
        path: '/settings/help/inquiries',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S19aInquiries />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-19a 내 문의
      {
        path: '/settings/help/inquiries/:id',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S19aInquiries />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-19a 문의 상세
      {
        path: '/settings/help/access/:id',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S19bAccess />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-19b 관리자 열람 동의
      {
        path: '/settings/data',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S18Data />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-18 데이터
      {
        path: paths.reconsent,
        element: (
          <RequireAccount>
            <A05rReconsent />
          </RequireAccount>
        ),
      }, // A-05r 약관 개정 재동의·마케팅 재확인
      {
        path: `${paths.newDevice}/:session`,
        element: (
          <RequireAccount>
            <A08NewDevice />
          </RequireAccount>
        ),
      }, // A-08 새 기기 알림(나예요 / 내가 아니에요)
      {
        path: '/settings/security',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S15Security />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-15 보안
      {
        path: '/settings/data/delete',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S18bDelete />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-18b 계정 삭제
      {
        path: '/settings/me/nickname',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11aNickname />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11a 호칭
      {
        path: '/settings/me/email',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11bNotifyEmail />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11b 알림 이메일
      {
        path: '/settings/me/photo',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11ePhoto />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11e 프로필 사진
      {
        path: '/settings/me/plan-day',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11dPlanDay />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11d 월급날 확인 목록 만드는 날
      {
        path: '/settings/me/salary',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11cSalary />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11c 내 월급
      // S-11f 관리 형태·S-11j 요청 확인은 2026-11-30 없앰(ADR 0011): 옛 주소는 S-11, 요청 확인은 홈
      { path: '/settings/me/salary-mode', element: <Navigate to="/settings/me" replace /> },
      { path: '/settings/couple/style', element: <Navigate to="/settings/me" replace /> },
      { path: '/settings/couple/style/request/:id', element: <Navigate to="/" replace /> },
      {
        path: '/settings/me/marriage',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11gMarriage />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11g 두 사람 사이
      {
        path: '/settings/me/wedding',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11hWeddingDate />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11h 결혼한 날·예정일
      {
        path: '/settings/me/birth-year',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S11iBirthYear />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-11i 출생연도
      {
        path: '/settings/guides',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S01Guides />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-01 가이드 모아보기
      {
        path: '/settings/guides/check/:key',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S02ChecklistItem />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-02 체크리스트 항목
      {
        path: '/settings/guides/read/:key',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S03Guide />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-03 가이드 글
      {
        path: '/settings/notifications',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S14Notifications />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-14 알림
      {
        path: '/settings/notifications/quiet',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <S14aQuiet />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // S-14a 방해 금지 시간
      {
        path: '/calendar/add/:step?',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <Y07CareAdd />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // Y-07 경조사 추가
      {
        path: '/assets/new',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F03AssetAdd />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-03 항목 추가
      {
        path: '/assets/rank',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F08Rank />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-08 자산 순위(2026-11-04, 2026-11-13 v2.2 두 상태)
      {
        path: '/assets/rank/consent/:id?',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F08cRankConsent />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-08c 순위 같이 보기 동의(보내기, 알림 링크 /assets/rank/consent/:id = 받기)
      {
        path: '/assets/quick',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F03qQuick />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-03q 빠르게 입력하기(2026-11-13)
      {
        path: '/assets/share',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F03eShareConnect />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-03e 연결할 때 자산 공개 한 번 고르기(홈 띠 5a, 2026-11-16 5차 검토 B5)
      {
        path: '/assets/:id',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F04Item />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-04 항목 상세·수정
      {
        path: '/assets/:id/matured/:step?',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F04aMatured />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-04a 만기 금액 정리
      {
        path: '/assets/:id/sold',
        element: (
          <RequireAccount>
            <OnboardingGate>
              <F04bSold />
            </OnboardingGate>
          </RequireAccount>
        ),
      }, // F-04b~d 팔았어요
      {
        path: '/onboarding/:screen', // O-03~O-60 온보딩(2026-11-10 O-10·O-12·O-13 없앰)
        element: (
          <RequireAccount>
            <OnboardingRoute />
          </RequireAccount>
        ),
      },
      { path: '/i', element: <P01CodeEntry /> }, // P-01 코드 직접 입력(O-01 ‘코드 입력하기’)
      { path: '/i/:code', element: <P01JoinStart /> }, // A-07 초대 링크, P-01 합류 시작(로그인 전에도)
      {
        path: '/join/:screen', // P-02b~P-11 파트너 합류
        element: (
          <RequireAccount>
            <JoinRoute />
          </RequireAccount>
        ),
      },
      { path: paths.start, element: <O01Start /> }, // O-01 시작
      { path: paths.login, element: <A02Login /> }, // A-02 로그인 방법
      { path: paths.wait, element: <A03BrowserWait /> }, // A-03 브라우저 로그인 대기
      { path: paths.email, element: <A04NotifyEmail /> }, // A-04 알림 이메일
      { path: paths.terms, element: <A05Terms /> }, // A-05 약관 동의
      { path: paths.pinSetup, element: <A06LockSetup /> }, // A-06 PIN 정하기
      { path: paths.expired, element: <A08SessionExpired /> }, // A-08 세션 만료
      { path: paths.restore, element: <A02Restore /> }, // A-02 계정 삭제 취소
      { path: paths.callback, element: <AuthCallback /> }, // 소셜 로그인 복귀(웹 콜백, 앱 복귀 페이지)
      { path: '*', element: <CS19NotFound /> }, // 13 공통 상태 19번 없는 주소
    ],
  },
  // 개발 전용: 컴포넌트 모음. 배포 빌드에서는 import.meta.env.DEV가 false라 빠진다.
  ...(import.meta.env.DEV ? [{ path: '/dev/ui', element: <DevUiGallery /> }] : []),
];

/**
 * 화면을 지우지 않는 로딩(2026-12-08 사용자 결정, 13 공통 상태 5번, shared/screen-load.ts):
 * 여기 적힌 화면은 **들어가기 전에** 데이터를 먼저 받아 둔다. 그동안 보던 화면이 그대로 남고
 * 맨 위 얇은 막대만 보인다(A-01 TopLoading). 받아 둔 게 있으면(두 번째부터) 바로 지나가고,
 * 0.7초를 넘으면 멈추고 평소대로 뼈대를 보여 준다.
 *
 * 메뉴·홈 상자에서 자주 가는, 화면 전체가 뼈대가 되는 화면만 적는다. 무엇을 기다리는지는
 * 그 화면 옆(기능 폴더 data.ts)에 둔다 — 화면이 기다리는 것과 같아야 뼈대 없이 바로 내용이 나온다.
 */
const SCREEN_DATA: Record<string, ScreenData> = {
  '/salary': paydayCheckData, // W-02 이번 달 월급 체크
  '/salary/plan': planData, // W-01t 월급 템플릿
  '/salary/plan/:id': planData, // W-01 영수증
  '/salary/archive': monthArchiveData, // W-21 지난 달 모아보기
  '/salary/items/:id': savingItemData, // W-10 저금 항목 상세
  '/assets': assetsData, // F-01 자산 관리
  '/assets/rank': rankData, // F-08 자산 순위
  '/calendar': calendarData, // Y-04 달력
  '/calendar/gifts': calendarData, // Y-09 선물 기록(캘린더와 같은 재료)
  '/settings': settingsData, // S-10 설정
  '/settings/trash': trashData, // S-21 휴지통
  '/notices': noticesData, // N-04 공지
};

/**
 * 위 표대로 loader를 붙인 경로 표(app.tsx가 라우터를 만들 때 한 번).
 * `started`는 앱을 켜며 처음 그리는 중인지 알려 준다(그때는 기다리지 않는다, shared/screen-load.ts).
 */
export const makeRoutes = (qc: QueryClient, started: () => boolean): RouteObject[] =>
  routes.map((r): RouteObject => {
    if (!r.children) return r;
    const children = r.children.map((c): RouteObject => {
      const data = c.path ? SCREEN_DATA[c.path] : undefined;
      return data ? { ...c, loader: screenLoader(qc, data, started) } : c;
    });
    return { ...r, children };
  });
