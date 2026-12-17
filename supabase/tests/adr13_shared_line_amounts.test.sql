-- pgTAP: ADR 0013 ‘같이’ 줄의 사람별 금액과 사람별 월급날 확인 (2026-12-07). 찬우(시작), 예빈(합류)
-- 1) starter_amount 기본값·제약, 2) ‘같이’ 줄이 확인 줄 둘을 낳음, 3) 각자 자기 몫만 확인,
-- 4) 둘 다 해야 끝남, 5) 모은 금액 합이 쪼개기 전과 같음, 6) 한 사람 공간은 한 줄 그대로
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao');

create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.no_backdate() returns void language sql security definer as $$
  update public.salary_split set checklist_from = null;
$$;
/** 월급 계획 줄 하나(이름으로) */
create function pg_temp.line(n text) returns public.split_line language sql as $$
  select l.* from public.split_line l
  left join public.goal g on g.id = l.goal_id
  where coalesce(l.name, g.name) = n limit 1;
$$;
/** 이번 사이클 확인 줄(이름으로): 사람 + 금액 + 상태. app_user RLS를 타지 않게 사람은 id로 읽음 */
create function pg_temp.checks(n text)
returns table (who text, planned bigint, state text) language sql as $$
  select case x.user_id
           when '11111111-1111-1111-1111-111111111111' then '찬우'
           when '22222222-2222-2222-2222-222222222222' then '예빈'
           else '(없음)' end, x.planned, x.state
  from public.pay_check_line x
  join public.pay_checklist c on c.id = x.checklist_id
  left join public.goal g on g.id = x.goal_id
  where coalesce(x.name, g.name) = n
    and c.cycle_start <= public.kst_today() and c.cycle_end >= public.kst_today()
  order by 1;
$$;

-- ── 찬우: 혼자인 동안은 한 줄(ADR 0013 계약 3) ───────────────────────
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 800000)
));
select pg_temp.no_backdate();
select public.start_checklist();

select is((pg_temp.line('공과금')).starter_amount, 400000::bigint,
  '‘같이’ 줄의 starter_amount 기본값 = 총액의 절반');
select is((pg_temp.line('공과금')).amount, 800000::bigint,
  'amount는 총액 그대로(기존 코드가 그대로 돈다)');
select results_eq($$ select * from pg_temp.checks('공과금') $$,
  $$ values ('(없음)', 800000::bigint, 'wait') $$,
  '한 사람 공간은 확인 줄 하나(user_id 없음, 총액)');

select set_config('test.code', (select code from public.create_invite()), true);

-- ── 예빈 합류 → ‘같이’ 줄이 확인 줄 둘로 ────────────────────────────
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.complete_join('[]'::jsonb);

-- 금액을 다시 저장해 확인 목록을 새로 맞춤(두 사람이 된 뒤)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_line_set((pg_temp.line('공과금')).id, 500000);

select is((pg_temp.line('공과금')).starter_amount, 250000::bigint,
  '금액을 바꾸면 starter_amount도 절반으로 따라감(트리거)');
select results_eq($$ select * from pg_temp.checks('공과금') $$,
  $$ values ('예빈', 250000::bigint, 'wait'), ('찬우', 250000::bigint, 'wait') $$,
  '‘같이’ 줄 하나 → 사람마다 확인 줄 하나씩, 각자 자기 몫');

-- 사람별 금액을 3 : 2로 직접 넣기(split_line_set의 새 칸)
select public.split_line_set((pg_temp.line('공과금')).id, null, null, null, null, false, 300000);
select results_eq($$ select * from pg_temp.checks('공과금') $$,
  $$ values ('예빈', 200000::bigint, 'wait'), ('찬우', 300000::bigint, 'wait') $$,
  '사람별 금액을 직접 넣으면 확인 줄도 그대로(3 : 2)');

select throws_ok(format('select public.split_line_set(%L, null, null, null, null, false, 900000)',
  (pg_temp.line('공과금')).id), '22023', 'bad_amount', '내 몫은 총액을 넘을 수 없음');

-- ── 각자 자기 몫만 확인 ─────────────────────────────────────────────
select set_config('test.mine', (select x.id::text from public.pay_check_line x
  where x.name = '공과금' and x.user_id = '11111111-1111-1111-1111-111111111111'), true);
select set_config('test.hers', (select x.id::text from public.pay_check_line x
  where x.name = '공과금' and x.user_id = '22222222-2222-2222-2222-222222222222'), true);

select throws_ok(format('select public.check_pay_line(%L, %L)', current_setting('test.hers'), 'checked'),
  '42501', 'not_owner', '남의 몫 확인 줄은 확인할 수 없음');
select lives_ok(format('select public.check_pay_line(%L, %L)', current_setting('test.mine'), 'checked'),
  '내 몫은 내가 확인');
select is((select state from public.pay_checklist
  where cycle_start <= public.kst_today() and cycle_end >= public.kst_today()), 'open',
  '한 사람만 확인하면 아직 끝나지 않음');

select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select lives_ok(format('select public.check_pay_line(%L, %L)', current_setting('test.hers'), 'checked'),
  '상대도 자기 몫을 확인');
select is((select state from public.pay_checklist
  where cycle_start <= public.kst_today() and cycle_end >= public.kst_today()), 'done',
  '둘 다 해야 그 달이 끝남');

-- ── 모은 금액: 쪼개도 합이 같다 ─────────────────────────────────────
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.add_saving_item('목돈', 1000000);
select set_config('test.goal', (select id::text from public.goal where name = '목돈'), true);
select public.split_line_set((pg_temp.line('목돈')).id, null, null, null, null, false, 600000);

select results_eq($$ select * from pg_temp.checks('목돈') $$,
  $$ values ('예빈', 400000::bigint, 'wait'), ('찬우', 600000::bigint, 'wait') $$,
  '저축·투자 줄도 사람별로 쪼개짐(6 : 4)');
-- 2026-12-17 ‘모은 금액’ 개념을 없애 확인한 줄 금액 합으로 본다
create function pg_temp.checked(g uuid) returns bigint language sql security definer as $$
  select coalesce(sum(coalesce(l.actual, l.planned)), 0)::bigint from public.pay_check_line l
  where l.goal_id = g and l.state = 'checked';
$$;
select is(pg_temp.checked(current_setting('test.goal')::uuid), 0::bigint,
  '아무도 확인 전에는 0');

select public.check_pay_line((select x.id from public.pay_check_line x
  where x.goal_id = current_setting('test.goal')::uuid and x.user_id = auth.uid()), 'checked');
select is(pg_temp.checked(current_setting('test.goal')::uuid), 600000::bigint,
  '한 사람만 확인하면 그 사람 몫만');

select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.check_pay_line((select x.id from public.pay_check_line x
  where x.goal_id = current_setting('test.goal')::uuid and x.user_id = auth.uid()), 'checked');
select is(pg_temp.checked(current_setting('test.goal')::uuid), 1000000::bigint,
  '둘 다 확인하면 쪼개기 전 총액과 같음(ADR 0013 계약 5)');

-- ── 주인 있는 줄은 그대로 한 줄 ─────────────────────────────────────
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_line_add((select id from public.salary_split where is_active), 'custom', 300000, '내 취미',
  auth.uid());
select is((pg_temp.line('내 취미')).starter_amount, null::bigint,
  '주인 있는 줄은 starter_amount를 쓰지 않음');
select results_eq($$ select * from pg_temp.checks('내 취미') $$,
  $$ values ('찬우', 300000::bigint, 'wait') $$,
  '주인 있는 줄은 확인 줄도 하나(주인만)');

select * from finish();
rollback;
