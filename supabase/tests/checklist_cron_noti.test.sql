-- pgTAP: 기준일 0시 체크리스트, 월급날·만기·초대 오전 알림, 월말 확인 저녁 알림, 대신 체크 막음(2026-11-03)·다 했어요 알림(07, 14, 20).
-- 찬우(25일), 예빈(10일), 공동 월급 계획(2026-11-30 ADR 0011). 날짜는 실제 오늘보다 뒤(2027년)로 돌려 오늘과 상관없이 같은 결과
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'solo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao'),
  ('kakao-s', '33333333-3333-3333-3333-333333333333', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.couple_space set holiday_shift = false; -- 앞당기기(20261214090000 계약 3)와 상관없이 원래 날로 봄
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority)
  select space_id, 'home', '내 집 마련', 'once', 1 from public.app_user where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'home'), 'amount', 950000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 880000)
));
insert into public.asset (space_id, side, grp, kind, name, amount, owner, owner_user_id, maturity_date)
  select space_id, 'asset', 'deposit', 'term_deposit', '결혼자금 적금', 10000000, 'person', auth.uid(), '2027-05-24'
  from public.app_user where id = auth.uid();
select set_config('test.code', (select code from public.create_invite()), true);
reset role;

select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
reset role; -- 합류 중인 사람은 공간 데이터를 못 읽음(D1), 줄 초안은 앱이 join_context로 만듦
select set_config('test.home', (select id::text from public.goal where template = 'home'), true);
set local role authenticated;
select public.complete_join(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', current_setting('test.home')::uuid, 'amount', 1070000),
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 680000),
  jsonb_build_object('kind', 'allowance', 'amount', 270000)
));
reset role;
delete from public.notification;

-- 기준일 0시: 공동 월급 계획 하나(2026-11-30 ADR 0011), 기준일 = 늦은 월급날(25일), 다시 돌려도 같음.
-- 2026-12-28: 경계를 ‘2027-01-01’에서 **기준일 그 자체**로 바꿈 — 합류할 때 서버가 만드는 이번 사이클은
-- ‘오늘 다음 월급날’이라 달력이 흐르면 2027-01-25처럼 경계를 넘어와 셈에 끼어들었다(날짜에 기대지 않게)
select is(public.run_cycle_checklists('2027-03-25'), 1, '공동 월급 계획 하나');
select results_eq(
  $$ select owner_user_id, cycle_start, cycle_end, label from public.pay_checklist
     where cycle_start >= '2027-03-25' order by cycle_start $$,
  $$ values (null::uuid, '2027-03-25'::date, '2027-04-24'::date, '3월 월급') $$,
  '기준일 ~ 다음 기준일 전날');
select public.run_cycle_checklists('2027-03-25');
select is((select count(*)::int from public.pay_checklist where cycle_start >= '2027-03-25'), 1, '다시 돌려도 한 번');
select is((select count(*)::int from public.pay_checklist where cycle_start < '2027-03-25' and state <> 'closed'), 0,
  '지난 사이클은 닫힘');

-- 오전 9시: 그날 시작한 공동 목록에 확인할 줄이 있는 두 사람에게 월급날, 명의자에게 만기 D-60
select is(public.send_morning_notifications('2027-03-25'), 3, '월급날 둘 + 만기');
select results_eq(
  $$ select user_id, kind from public.notification order by kind, user_id $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid, 'maturity'),
            ('11111111-1111-1111-1111-111111111111'::uuid, 'payday'),
            ('22222222-2222-2222-2222-222222222222'::uuid, 'payday') $$,
  '공동 목록이라 둘 다 월급날');

-- 같이 줄은 예빈도 자기 몫을 확인(ADR 0013(2026-12-07)로 사람마다 한 줄), 대신 체크 알림 없음
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select lives_ok($$ select public.check_pay_line((select l.id from public.pay_check_line l join public.pay_checklist c on c.id = l.checklist_id
  where c.cycle_start = '2027-03-25' and l.kind = 'saving' and l.user_id = auth.uid()), 'checked') $$,
  '같이 저금 줄은 파트너도 자기 몫을 확인');
reset role;
select is((select count(*)::int from public.notification where kind = 'behalf_checked'), 0, '대신 체크 알림 없음');

-- 오후 8시 월급 전 확인: 다음 기준일 3일 전, 체크 안 한 손 줄이 있으면 그 줄을 확인할 수 있는 사람에게
select cmp_ok(public.send_evening_notifications('2027-04-22'), '>=', 1, '남은 손 줄이 있으면 보냄');

-- 초대 코드 만료 3일 전(합류 전 공간만)
select pg_temp.login_as('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.couple_space set holiday_shift = false; -- 앞당기기(20261214090000 계약 3)와 상관없이 원래 날로 봄
select public.create_invite();
reset role;
select public.send_morning_notifications(
  ((select expires_at from public.invite where created_by = '33333333-3333-3333-3333-333333333333') at time zone 'Asia/Seoul')::date - 3);
select is((select title from public.notification where kind = 'invite_remind'), '초대 코드가 3일 뒤 만료돼요', '초대 리마인드');

select * from finish();
rollback;
