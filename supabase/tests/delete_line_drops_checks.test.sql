-- pgTAP: 템플릿에서 줄을 지우면 이번 사이클 확인 기록도 같이 지운다
-- (2026-12-18 사용자 결정 “이미 체크한 항목을 템플릿에서 지우면 체크한 기록도 삭제돼야지”, 20270216090000)
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.no_backdate() returns void language sql security definer as $$
  update public.salary_split set checklist_from = null;
$$;
create function pg_temp.split_line_of(nm text) returns uuid language sql as $$
  select l.id from public.split_line l
  join public.salary_split s on s.id = l.split_id and s.is_active
  where l.name = nm;
$$;
create function pg_temp.checks_of(nm text) returns integer language sql as $$
  select count(*)::int from public.pay_check_line where name = nm;
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set monthly_income = 3500000, payday = 25 where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '식비', 'in_checklist', true, 'amount', 500000),
  jsonb_build_object('kind', 'custom', 'name', '교통', 'in_checklist', true, 'amount', 100000)
));
reset role;
update public.couple_space set couple_state = 'connected';
select pg_temp.no_backdate();
select public.start_checklist();

-- 식비만 확인해 둔다
select public.check_pay_line((select id from public.pay_check_line where name = '식비'), 'checked');
select is(pg_temp.checks_of('식비'), 1, '확인한 줄이 목록에 있음');
select is((select state from public.pay_check_line where name = '식비'), 'checked', '확인 상태');

-- 1) 확인한 줄을 템플릿에서 지우면 확인 기록도 사라진다
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok($q$select public.split_line_delete(pg_temp.split_line_of('식비'))$q$,
  '확인한 줄도 지울 수 있음');
reset role;
select is(pg_temp.checks_of('식비'), 0, '지운 줄의 확인 기록도 사라짐');

-- 2) 아직 확인하지 않은 줄도 같은 길(대기 줄은 sync_checklist가 지운다)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_line_delete(pg_temp.split_line_of('교통'));
reset role;
select is(pg_temp.checks_of('교통'), 0, '대기 줄도 사라짐');


-- 3) 이번 달 쓰는 템플릿을 바꾸면 새 템플릿에 없는 줄은 확인한 줄이어도 목록에서 빠진다
--    (2026-12-18 사용자 결정 ‘같이 지운다(일관성)’, 20270217090000)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.save_template_lines((select id from public.salary_split where is_active),
  (select version from public.salary_split where is_active),
  '[{"kind":"custom","name":"통신","amount":80000}]'::jsonb);
reset role;
select public.check_pay_line((select id from public.pay_check_line where name = '통신'), 'checked');
select is(pg_temp.checks_of('통신'), 1, '새 줄을 확인해 둠');
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select set_config('test.other', public.split_template_add('빈 템플릿', null)::text, true);
select public.split_template_use(current_setting('test.other')::uuid);
reset role;
select is(pg_temp.checks_of('통신'), 0, '새 템플릿에 없는 줄은 확인한 줄이어도 빠짐');

select * from finish();
rollback;
