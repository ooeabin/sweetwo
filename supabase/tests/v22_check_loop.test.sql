-- pgTAP: v2.2 확인 루프(20261201090000, plan v2.2 9-2 PR 2 ①~⑧).
-- 찬우(시작한 사람, 월급날 1일), 예빈(합류, 10일), 혼자 쓰는 사람 둘(날짜 없음 3333, 늦은 확인 4444).
-- 미래 날짜(2027)는 make_checklist(p_today)로, 늦은 확인은 실제 오늘 기준 지난 달·지지난 달로
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'none@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'late@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao'),
  ('kakao-n', '33333333-3333-3333-3333-333333333333', '{}', 'kakao'),
  ('kakao-l', '44444444-4444-4444-4444-444444444444', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.sl(p_owner uuid, k text, g text default null) returns uuid language sql as $$
  select l.id from public.split_line l join public.salary_split s on s.id = l.split_id
  left join public.goal x on x.id = l.goal_id
  where s.owner_user_id is null and (case when l.kind = 'custom' and l.name = '식비' then 'living' when l.kind = 'custom' and l.name = '공과금' then 'fixed' else l.kind::text end) = k and (g is null or x.name = g) limit 1;
$$;
create function pg_temp.cl(p_owner uuid, p_start date) returns uuid language sql as $$
  select id from public.pay_checklist where owner_user_id is null and cycle_start = p_start
    and space_id = (select space_id from public.app_user where id = p_owner);
$$;
create function pg_temp.line(list uuid, k text, g text default null) returns uuid language sql as $$
  select l.id from public.pay_check_line l left join public.goal x on x.id = l.goal_id
  where l.checklist_id = list and (case when l.kind = 'custom' and l.name = '식비' then 'living' when l.kind = 'custom' and l.name = '공과금' then 'fixed' else l.kind::text end) = k and (g is null or x.name = g) limit 1;
$$;

-- ── 찬우: 월급 계획 ──
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.couple_space set holiday_shift = false; -- 앞당기기(20261214090000 계약 3)와 상관없이 원래 날로 봄
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 1 where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority, target_amount)
  select space_id, 'home', '내 집 마련', 'once', 1, 3000000 from public.app_user where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority, target_amount, start_saved)
  select space_id, 'trip', '여행', 'once', 2, 1000000, 500000 from public.app_user where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'home'), 'amount', 950000),
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'trip'), 'amount', 500000),
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 880000),
  jsonb_build_object('kind', 'custom', 'name', '용돈', 'user_id', auth.uid(), 'in_checklist', false, 'amount', 350000)
));

-- ① 새 줄 기본값(2026-12-03 ‘어떻게 챙겨요?’를 없애 in_checklist 입력을 무시하고 늘 켬, 자동 줄도 없음)
select is((select string_agg(kind::text || ':' || in_checklist || ':' || auto_pay, ',' order by sort) from public.split_line),
  'saving:true:false,saving:true:false,custom:true:false,custom:true:false,custom:true:false', '① 줄 기본값(모든 줄이 확인 목록에, 자동 줄 없음)');

-- ⑧ 첫 사이클은 소급하지 않는다(D1). 2026-12-14 ADR 0014(‘체크는 언제든’)부터는 아무것도 만들지 않는 대신
-- **다가오는 사이클** 목록을 미리 만든다 — 그래서 null이 아니고, 시작일이 이미 지난 사이클이 아니다
select isnt(public.start_checklist(), null, '⑧ 첫 사이클은 소급하지 않고 다가오는 사이클을 미리 만듦');
select ok((select min(cycle_start) from public.pay_checklist) >= public.kst_today(),
  '⑧ 미리 만든 목록의 시작일은 오늘이거나 뒤(소급 없음)');
select is((select checklist_from from public.salary_split), public.kst_today(), '⑧ 월급 계획 시작일 = 만든 날');

-- 줄 설정: 2026-12-02 자동 줄을 없애 auto_pay·auto_day는 보내와도 무시(bad_day 검사도 없앰)
select lives_ok(format($$ select public.split_lines_configure(jsonb_build_array(
    jsonb_build_object('id', %L, 'auto_pay', true, 'auto_day', 26),
    jsonb_build_object('id', %L, 'auto_pay', true))) $$,
  pg_temp.sl(auth.uid(), 'fixed'), pg_temp.sl(auth.uid(), 'saving', '여행')), '줄 설정 저장(자동 키는 무시)');
select is((select auto_pay::text || ':' || coalesce(auto_day::text, '-') from public.split_line where id = pg_temp.sl(auth.uid(), 'fixed')),
  'false:-', '자동 키를 보내도 손 줄 그대로');
-- save_split으로 금액을 바꿔도 설정은 같은 줄에서 이어받음
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'home'), 'amount', 950000),
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'trip'), 'amount', 500000),
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 700000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 880000),
  jsonb_build_object('kind', 'custom', 'name', '용돈', 'user_id', auth.uid(), 'in_checklist', false, 'amount', 350000)
));
select is((select auto_pay from public.split_line where id = pg_temp.sl(auth.uid(), 'fixed')), false,
  'save_split 뒤에도 손 줄(자동 줄 없앰)');
reset role;

-- ① 생성(2027년 3월 1일): 0원이 아닌 모든 줄(2026-12-03 목록에서 빼는 고르기를 없앰). 자동 줄도 없어 모두 손 줄(wait)
select isnt(public.make_checklist((select space_id from public.app_user where id = '11111111-1111-1111-1111-111111111111'), null, '2027-03-01'), null, '① 3월 목록');
select set_config('test.mar', pg_temp.cl('11111111-1111-1111-1111-111111111111', '2027-03-01')::text, true);
select results_eq(
  $$ select l.kind::text, l.auto, l.auto_due, l.state from public.pay_check_line l
     where l.checklist_id = current_setting('test.mar')::uuid order by l.sort $$,
  $$ values ('saving', false, null::date, 'wait'), ('saving', false, null::date, 'wait'),
            ('custom', false, null::date, 'wait'), ('custom', false, null::date, 'wait'),
            ('custom', false, null::date, 'wait') $$,
  '① 0원이 아닌 모든 줄, 자동 확인 없이 모두 사람이 확인');

-- ② 2026-12-02 자동 줄 없앰: 자동으로 확인되는 줄이 없으니 모은 금액은 0원 그대로
-- (2026-12-17 ‘이미 모은 금액’도 없앰), 달성·달성 알림도 없고 auto_confirm_due_lines는 늘 0
select is(public.goal_saved((select id from public.goal where template = 'trip')), 0::bigint,
  '② 여행 모은 금액 = 그대로(자동 확인 없음)');
select is((select status::text from public.goal where template = 'trip'), 'active', '② 자동 달성 없음');
select is((select count(*)::int from public.notification where kind = 'goal_achieved'), 0, '② 달성 알림 없음');
select is(public.auto_confirm_due_lines('2027-03-26'), 0, '② 자동 확인은 늘 0');
select is((select state from public.pay_check_line
  where id = pg_temp.line(current_setting('test.mar')::uuid, 'fixed')), 'wait', '② 사람이 확인할 줄로 남음');

-- ③ 나가는 날 계산(말일, 짧은 달, 사이클 끝)
select is(public.auto_due_date('2027-02-25', '2027-03-24', 31::smallint), '2027-02-28'::date, '③ 말일(31) 2월은 28일');
select is(public.auto_due_date('2027-02-25', '2027-03-24', 3::smallint), '2027-03-03'::date, '③ 월급날보다 앞이면 다음 달');
select is(public.auto_due_date('2027-01-31', '2027-02-27', 30::smallint), '2027-02-27'::date, '③ 사이클 끝을 넘으면 끝 날');
select is(public.auto_due_date('2027-01-25', '2027-02-24', null), '2027-01-25'::date, '③ null = 월급날');

-- ⑥ 알림: 손 줄(내 집 마련)이 있으면 월급날 알림 + 진행 소식 없음
select is(public.send_morning_notifications('2027-03-01'), 1, '⑥ 확인할 줄 있음 → 월급날');
select is((select body from public.notification where kind = 'payday'), '계획대로 됐는지 한 번만 확인해 주세요', '⑥ 월급날 문구');
select is(public.send_progress_news('2027-03-01'), 0, '⑥ 확인할 줄 있으면 진행 소식 없음');
select is(public.send_evening_notifications('2027-03-29'), 1, '⑥ 월급 전 확인(줄 남음)');
-- 2026-12-02 자동 줄을 없애 모든 줄을 셈한다(예전엔 자동 줄을 뺐음)
select is((select title from public.notification where kind = 'review_due'), '3월 1일 월 수입에서 확인할 게 5개 남았어요',
  '⑥ 월급 전 확인 문구(모든 줄을 셈함)');

-- ⑥ 2026-12-03 줄 설정을 없애 줄을 목록에서 뺄 수 없음: 줄이 하나도 없는 달만 알림이 없다(줄을 모두 지워서 확인)
create temp table _amt as select id, amount from public.split_line;
update public.split_line set amount = 0;  -- 0원 줄은 목록에 안 들어감
select public.make_checklist((select space_id from public.app_user where id = '11111111-1111-1111-1111-111111111111'), null, '2027-04-01');
delete from public.notification;
select is(public.send_morning_notifications('2027-04-01'), 0, '⑥ 목록에 넣은 줄 0 → 월급날 알림 없음');
select is(public.send_progress_news('2027-04-01'), 1, '⑥ 진행 소식 1건');
select results_eq($$ select title, body from public.notification where kind = 'progress_news' $$,
  -- 2026-12-02 자동 줄을 없애 이 달에는 아무도 확인하지 않아 0%(예전엔 자동 확인으로 31%)
  $$ values ('월 수입날이에요', '내 집 마련, 지금까지 모은 금액을 확인해 보세요') $$,
  '⑥ 진행 소식 문구(대표 저금 이름, 금액 없음)');
select is(public.send_progress_news('2027-04-01'), 1, '⑥ 다시 돌려도 알림은 한 번(dedupe)');
select is((select count(*)::int from public.notification where kind = 'progress_news'), 1, '⑥ 한 건');
select is(public.send_evening_notifications('2027-04-28'), 0, '⑥ 손 줄 0 → 월급 전 확인 없음');
update public.split_line l set amount = a.amount from _amt a where a.id = l.id;  -- 금액 되돌리기
-- 진행 소식을 끄면 없음, 알림 종류 키
update public.app_user set push_kinds = '{"progress_news": false}' where id = '11111111-1111-1111-1111-111111111111';
delete from public.notification;
select is(public.send_progress_news('2027-04-01'), 0, '⑥ 진행 소식 끔');
select results_eq(
  $$ select public.push_kind_on('{"progress_news": false}', k) from unnest(array['progress_news', 'payday', 'partner_done']) k $$,
  $$ values (false), (true), (true) $$, '알림 종류 끄기(없는 키 = 켬)');

-- ④ 한 번 확인: 각자 목록은 주인만
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select set_config('test.code', (select code from public.create_invite()), true);
reset role;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.complete_join(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000)));
reset role;

-- ④ 합쳐서: 누구나 한 번 확인, 남의 용돈 줄은 건너뜀
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
reset role; set local role authenticated; -- 앱 역할은 못 부름(20261205090000)
select public.split_lines_configure((select jsonb_agg(jsonb_build_object('id', l.id, 'in_checklist', true, 'auto_pay', false))
  from public.split_line l join public.salary_split s on s.id = l.split_id where s.owner_user_id is null));
reset role;
select isnt(public.make_checklist((select space_id from public.app_user where id = '11111111-1111-1111-1111-111111111111'),
  null, '2027-06-10'), null, '④ 공동 목록');
select set_config('test.jl', (select id::text from public.pay_checklist where owner_user_id is null
  and space_id = (select space_id from public.app_user where id = '11111111-1111-1111-1111-111111111111') order by cycle_start desc limit 1), true);
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select throws_ok(format('select public.check_pay_line(%L, %L)', (select l.id from public.pay_check_line l
    where l.checklist_id = current_setting('test.jl')::uuid and l.kind = 'custom' and l.name = '용돈'
      and l.user_id = '11111111-1111-1111-1111-111111111111'), 'checked'),
  '42501', 'not_owner', '④ 합쳐서 남의 용돈 줄은 체크 못 함(B7)');
select cmp_ok(public.confirm_payday(current_setting('test.jl')::uuid), '>', 0, '④ 합쳐서: 파트너도 한 번 확인');
reset role;
-- ADR 0013(2026-12-07): ‘같이’ 줄은 사람마다 한 줄이라 한 번 확인으로 끝나는 건 자기 몫뿐이다.
-- 예빈이 확인한 뒤 남는 줄은 찬우 몫 ‘같이’ 줄 넷 + 찬우 용돈 줄 하나
select results_eq(
  $$ select count(*) filter (where state = 'wait' and user_id = '11111111-1111-1111-1111-111111111111')::int,
            count(*) filter (where state = 'wait' and user_id is distinct from '11111111-1111-1111-1111-111111111111')::int,
            (select confirmed_by from public.pay_checklist where id = current_setting('test.jl')::uuid)
     from public.pay_check_line where checklist_id = current_setting('test.jl')::uuid $$,
  $$ values (5, 0, '22222222-2222-2222-2222-222222222222'::uuid) $$,
  '④ 남은 줄은 모두 찬우 몫, 확인한 사람 기록');
select is((select state from public.pay_check_line where checklist_id = current_setting('test.jl')::uuid
  and kind = 'custom' and name = '용돈' and user_id = '11111111-1111-1111-1111-111111111111'), 'wait', '④ 남의 용돈 줄은 그대로');

-- ⑦ 날짜 없음: 목록 없음, 자동 저금 줄은 매달 1일 모은 금액에 더함(한 번만)
select pg_temp.login_as('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.couple_space set holiday_shift = false; -- 앞당기기(20261214090000 계약 3)와 상관없이 원래 날로 봄
update public.app_user set nickname = '프리', monthly_income = 3000000, payday = null, payday_none = true where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority, target_amount)
  select space_id, 'rainy', '비상금', 'once', 1, 10000000 from public.app_user where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'rainy'), 'amount', 500000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 1000000)));
select is(public.start_checklist(), null, '⑦ 날짜 없음 → 확인 목록 없음');
reset role;
select is(public.cycle_day((select space_id from public.app_user where id = '33333333-3333-3333-3333-333333333333'),
  '33333333-3333-3333-3333-333333333333'), null, '⑦ 기준일 없음');
-- 2026-12-02 자동 줄 없앰: 날짜 없는 사람의 자동 저금 넣기도 없다(사람이 수입 입력하기·바로잡기로 넣음)
select is(public.auto_confirm_due_lines('2027-05-01'), 0, '⑦ 자동 넣기 없음');
select is((select count(*)::int from public.goal_move), 0, '⑦ goal_move 없음');
select is(public.goal_saved((select id from public.goal where template = 'rainy')), 0::bigint, '⑦ 모은 금액 0');
delete from public.notification;
select is(public.send_progress_news('2027-05-01'), 1, '⑦ 날짜 없는 사람은 1일에 진행 소식');

-- ⑤ 늦은 확인: 지난 사이클 목록은 다음 사이클 끝까지(late), 그 전 사이클은 거절. 월급날 1일 = 달력 달
select pg_temp.login_as('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.couple_space set holiday_shift = false; -- 앞당기기(20261214090000 계약 3)와 상관없이 원래 날로 봄
update public.app_user set monthly_income = 3000000, payday = 1 where id = auth.uid();
select public.save_split(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 500000),
  jsonb_build_object('kind', 'custom', 'name', '관리비', 'amount', 200000)));
reset role;
update public.salary_split set checklist_from = null where owner_user_id is null;
select public.make_checklist((select space_id from public.app_user where id = '44444444-4444-4444-4444-444444444444'), null, (date_trunc('month', public.kst_today()) - interval '2 months')::date);
select public.make_checklist((select space_id from public.app_user where id = '44444444-4444-4444-4444-444444444444'), null, (date_trunc('month', public.kst_today()) - interval '1 month')::date);
select set_config('test.a', pg_temp.cl('44444444-4444-4444-4444-444444444444',
  (date_trunc('month', public.kst_today()) - interval '2 months')::date)::text, true);
select set_config('test.b', pg_temp.cl('44444444-4444-4444-4444-444444444444',
  (date_trunc('month', public.kst_today()) - interval '1 month')::date)::text, true);
select pg_temp.login_as('44444444-4444-4444-4444-444444444444');
set local role authenticated;
select throws_ok(format('select public.check_pay_line(%L, %L)', pg_temp.line(current_setting('test.a')::uuid, 'fixed'), 'checked'),
  '22023', 'closed', '⑤ 지지난 사이클은 늦은 확인도 끝');
select lives_ok(format('select public.check_pay_line(%L, %L)', pg_temp.line(current_setting('test.b')::uuid, 'fixed'), 'checked'),
  '⑤ 지난 사이클은 이번 사이클 끝까지');
select is((select state || ':' || late from public.pay_check_line where id = pg_temp.line(current_setting('test.b')::uuid, 'fixed')),
  'checked:true', '⑤ 늦은 확인 표시');
select is(public.confirm_payday(current_setting('test.b')::uuid), 1, '⑤ 지난 사이클 한 번 확인(서버가 건너뜀으로 둔 줄)');
select public.check_pay_line(pg_temp.line(current_setting('test.b')::uuid, 'fixed'), 'wait');
select is((select state from public.pay_check_line where id = pg_temp.line(current_setting('test.b')::uuid, 'fixed')), 'skipped',
  '⑤ 끝난 사이클에서 풀면 건너뜀');
reset role;
select is(public.late_check_until(current_setting('test.b')::uuid),
  (date_trunc('month', public.kst_today()) + interval '1 month - 1 day')::date, '⑤ 늦은 확인 끝 = 이번 사이클 끝');

select * from finish();
rollback;
