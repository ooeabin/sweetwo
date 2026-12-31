import type { BaseDay } from '@sweetwo/core';
import { useState } from 'react';
import {
  cancelSalaryChange,
  fetchLoginEmail,
  fetchSalaryChanges,
  qk,
  salaryChangeKeys,
  updateSpace,
} from '@sweetwo/api';
import {
  formatDateFull,
  formatSlashDowYear,
  normalizeMarriage,
  salaryChangeMonthsAhead,
  salaryChangeState,
  todayKst,
} from '@sweetwo/core';
import { Avatar, Badge, Button, ListRow, PageHeader, SectionHeader, Toggle } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { money, useMask } from '../../../shared/mask';
import { speakMasked } from '../../../shared/masked-text';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { signOut } from '../../auth';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11 내 정보와 월급(25, 재기획). 2026-12-30 사용자 승인 ‘S-11 내 정보 개선’으로 순서는
// ① 내 정보: 이름(왼쪽 고정 고양이 40, → S-11a), 로그인, 알림 이메일(주소는 보조 줄, → S-11b), 출생연도(→ S-11i)
// ② 월 수입: 나(→ S-11c, 합류 뒤 “{닉네임}님” 파트너 값 보기만), 수입일 앞당기기(두 사람 공통, 바로)
// ③ 두 사람 사이(→ S-11g), 결혼한 날·결혼식(→ S-11h), 연애를 시작한 날(→ S-11h ?ask=dating)
// ④ 로그아웃(맨 아래 목록 줄).
// ‘월급 계획 열기’ 줄은 2026-12-09 사용자 결정으로 없앰: 월급 계획은 메뉴 서랍·홈 월급 상자로 가는 곳이고, 설정은 값을 고치는 곳이다.
// 관리 방식 줄(예전 7번)은 2026-11-30 없앰(ADR 0011). 예약한 월급 변경은 월급 줄 아래 회색 “2027년 3월부터 160만 원” + ‘취소’(S-11c 4번).
export function S11Me() {
  const nav = useNavigate();
  const goBack = useBackOr('/settings');
  const qc = useQueryClient();
  const d = useSettingsData();
  const loginEmail = useQuery({ queryKey: qk.loginEmail, queryFn: fetchLoginEmail });
  const changes = useQuery({ queryKey: qk.salaryChanges, queryFn: fetchSalaryChanges });
  const [cancelling, setCancelling] = useState(false);
  const { masked } = useMask();
  if (d.loading || !d.me || !d.c || !d.space) return <LoadingFrame sub="settings" current={null} />;
  const { me, c, space: sp } = d;
  const dayText = (x: BaseDay | null) =>
    x === null ? '' : x === 'last' ? copy.lastDay : copy.dayN(x);
  // 금액 가리기(11 8·9장): 내·상대 월 수입과 예약 금액도 money 하나로 •••, 화면 읽기는 “가려진 금액”(speakMasked).
  // 고치는 입력란(S-11c)은 기존 예외 그대로(2026-12-30 UX 검수)
  const man = (v: number | null) => (v === null ? '' : money(v, masked));
  const married = sp.marriage_status === 'married';
  // 옛 ‘같이 살아요’(living_together)는 ‘연애 중이에요’로 보임(2026-11-30 3지선다)
  const relation = normalizeMarriage(sp.marriage_status);
  // 보이는 날짜는 앱 공통 “2026. 5/23(토)”(2026-12-29 ‘날짜 형식 다 이걸로 공통 통일’, core formatSlashDowYear),
  // 화면 읽기 이름은 긴 꼴 “2026년 5월 23일” 그대로
  const dateValue = (s: string) => (
    <>
      <span aria-hidden="true">{formatSlashDowYear(s)}</span>
      <span className="hg-sr">{formatDateFull(s)}</span>
    </>
  );
  const weddingText = sp.wedding_date
    ? dateValue(sp.wedding_date)
    : sp.wedding_month
      ? copy.weddingPlannedMonth(
          Number(sp.wedding_month.slice(0, 4)),
          Number(sp.wedding_month.slice(5, 7)),
        )
      : married
        ? copy.weddingDateNone
        : copy.undecidedValue;

  // 예약한(아직 적용 안 한) 내 월급 변경 중 가장 가까운 것
  const scheduled = (changes.data ?? [])
    .filter((x) => x.user_id === me.id && salaryChangeState(x) === 'scheduled')
    .sort((a, b) => a.effective_from.localeCompare(b.effective_from))[0];
  const cancelChange = async () => {
    if (!scheduled || cancelling) return;
    setCancelling(true);
    try {
      await cancelSalaryChange(scheduled.id);
      track('salary_change_cancelled', {
        months_ahead: salaryChangeMonthsAhead(todayKst().slice(0, 7), scheduled.effective_from),
        has_until: !!scheduled.until_month,
      });
      await Promise.all(salaryChangeKeys.map((k) => qc.invalidateQueries({ queryKey: k })));
      toast(copy.salaryChangeCancelled);
    } catch {
      toast(copy.failed);
    } finally {
      setCancelling(false);
    }
  };

  const body = (
    <div className="hg-stack">
      <PageHeader title={copy.me} backLabel={copy.back} backTo={copy.title} onBack={goBack} />
      <div className="hg-list">
        {/* 1·2번 프로필 + 이름: 2026-12-28 사용자 결정 ‘프로필 사진 직접 등록 그냥 안 되게 제거, 지정된 프로필 사진으로 항상 고정’.
            2026-12-30 사용자 승인 ‘S-11 내 정보 개선’: 가운데 큰 원(72) 대신 이름 줄 왼쪽 고양이 40(lg), 꾸밈이라 화면 읽기에서 숨김 */}
        <ListRow
          lead={<Avatar name={c.myName} no={c.starter ? 1 : 2} size="lg" />}
          label={copy.nickname}
          value={c.myName}
          soft
          onClick={() => nav('/settings/me/nickname')}
        />
        {/* 3번 로그인: 이름 ‘로그인’ + 값은 제공자, 소셜 계정 이메일은 이름 아래 보조 줄, 보기만.
            2026-12-03 사용자 결정 ‘설정 기준’: 예전에는 제공자 배지 + 이메일이 이름 자리(17px)에 들어가 줄이 꽉 차 보였음 */}
        <ListRow
          label={copy.loginRow}
          sub={loginEmail.data ?? undefined}
          value={<Badge kind="temp">{copy.providers[me.provider ?? ''] ?? ''}</Badge>}
          chevron={false}
        />
        {/* 4번 알림 이메일: 2026-11-04 그 자리 입력칸 대신 줄 → S-11b.
            2026-12-30 사용자 승인 ‘S-11 내 정보 개선’: 주소는 로그인 줄처럼 이름 아래 보조 줄, 길면 자르지 않고 줄바꿈.
            주소가 없으면 보조 줄 없이 ›만(2026-12-03 ‘설정 기준’) */}
        <ListRow
          label={copy.notifyEmail}
          sub={me.notify_email || undefined}
          subWrap
          onClick={() => nav('/settings/me/email')}
        />
        {/* 5b 출생연도: 2026-12-30 내 정보 묶음(알림 이메일 아래)으로 옮김 */}
        <ListRow
          label={copy.birthYearRow}
          // 2026-12-31 사용자 승인 S-11 개선안: 비어 있으면 오른쪽 soft “연도 선택”(저장값은 그대로 비어 있음)
          value={me.birth_year ? copy.birthYearValue(me.birth_year) : copy.birthYearPick}
          soft
          onClick={() => nav('/settings/me/birth-year')}
        />
      </div>
      {/* 월 수입 묶음: 2026-12-30 사용자 승인 ‘S-11 내 정보 개선’으로 두 사람 사이 묶음보다 먼저 */}
      <section className="hg-stack" aria-label={copy.salaryGroup}>
        <SectionHeader title={copy.salaryGroup} />
        <div className="hg-list">
          <ListRow
            label={
              <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
                {/* 2026-12-31 사용자 승인 S-11 개선안: 보이는 이름은 “나”, 화면 읽기 이름은 “내 월 수입” 그대로 */}
                <span aria-hidden="true">{copy.salaryMeRow}</span>
                <span className="hg-sr">{copy.mySalary}</span>
                {me.income_variable && <span className="hg-tag">{copy.variable}</span>}
              </span>
            }
            // 2026-12-03 사용자 결정 ‘설정 기준’: 값은 금액만(17/700), 월급날은 이름 아래 보조 줄 13
            value={speakMasked(man(me.monthly_income ?? 0))}
            sub={dayText(c.myPayday) ? copy.salaryDayEvery(dayText(c.myPayday)) : undefined}
            onClick={() => nav('/settings/me/salary')}
          />
          {/* 파트너 월급은 내 월급 아래 보기만 줄(2026-11-15 3차 검토: 예전 내 월급 줄 회색 보조 줄이 먼저 읽혔음) */}
          {c.joined && (man(c.partnerIncome) || dayText(c.partnerPayday)) && (
            <ListRow
              label={
                <>
                  <span aria-hidden="true">{copy.partnerSalaryName(c.partnerName)}</span>
                  <span className="hg-sr">{copy.partnerSalaryRow(c.partnerName)}</span>
                </>
              }
              value={speakMasked(man(c.partnerIncome))}
              sub={
                dayText(c.partnerPayday) ? copy.salaryDayEvery(dayText(c.partnerPayday)) : undefined
              }
            />
          )}
          {scheduled && (
            <div
              className="hg-row"
              style={{
                gap: 'var(--space-2)',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <p className="hg-help" style={{ margin: 0 }}>
                {speakMasked(
                  copy.salaryScheduled(
                    Number(scheduled.effective_from.slice(0, 4)),
                    Number(scheduled.effective_from.slice(5, 7)),
                    man(scheduled.amount),
                  ),
                )}
                {scheduled.until_month &&
                  ` ${copy.salaryScheduledUntil(
                    Number(scheduled.until_month.slice(0, 4)),
                    Number(scheduled.until_month.slice(5, 7)),
                  )}`}
              </p>
              <Button variant="link" loading={cancelling} onClick={() => void cancelChange()}>
                {copy.cancelChange}
              </Button>
            </div>
          )}
          {/* 2026-12-28 사용자 결정 ‘이 기능 이제 필요 없잖아’: 확인 목록 일정을 없애며
              ‘월 수입날 확인 목록 만드는 날’ 줄도 뺐다(S-11d 화면은 남겨 두되 길을 없앰) */}
        </div>
        <Toggle
          label={copy.holidayShift}
          help={copy.holidayShiftHelp}
          checked={sp.holiday_shift}
          onChange={async (on) => {
            try {
              await updateSpace({ holiday_shift: on });
              await qc.invalidateQueries({ queryKey: qk.space });
            } catch {
              toast(copy.failed);
            }
          }}
        />
      </section>
      {sp.marriage_status && (
        <div className="hg-list">
          <ListRow
            label={copy.marriage}
            // 예전 값 ‘아직 안 정했어요’는 옮기지 않고 비워 보여 S-11g에서 다시 고르게 함(2026-11-16 문구 리뷰)
            value={relation && relation !== 'undecided' ? copy.marriageValue[relation] : ''}
            soft
            onClick={() => nav('/settings/me/marriage')}
          />
          {(sp.marriage_status === 'married' || sp.marriage_status === 'engaged') && (
            <ListRow
              label={copy.weddingDay[married ? 'married' : 'engaged']}
              value={weddingText}
              soft
              onClick={() => nav('/settings/me/wedding')}
            />
          )}
          {/* 2026-11-30 사용자 수정: 연애를 시작한 날 줄은 모든 사이에서 늘 보임(S-11h ?ask=dating) */}
          <ListRow
            label={copy.datingStart}
            // 2026-12-31 사용자 승인 S-11 개선안: 비어 있으면 오른쪽 soft “날짜 정하기”(2026-12-29 ‘›만’을 바꿈, 저장값은 그대로)
            value={sp.dating_start_date ? dateValue(sp.dating_start_date) : copy.weddingDateNone}
            soft
            onClick={() => nav('/settings/me/wedding?ask=dating')}
          />
        </div>
      )}
      {/* 11번 로그아웃: 2026-11-04 맨 아래 목록 줄 */}
      <div className="hg-list">
        <ListRow
          label={copy.logout}
          chevron={false}
          onClick={async () => {
            // 로그아웃은 하나로(쿼리 캐시, 기기 캐시, 가입 중 값, 돌아갈 화면까지, DEV_GUIDE ‘로그아웃’)
            await signOut();
            toast(copy.loggedOut);
            nav('/login', { replace: true });
          }}
        />
      </div>
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[body]} />;
}
