-- pgTAP: 저축·투자 줄은 템플릿마다 따로다(2026-12-16 사용자 결정, 20270206090000).
-- 항목(goal)은 공간 전체 하나지만 줄은 템플릿마다 있고, ‘이 템플릿에서만 빼기’가 ‘그만 모으기’와 다르다
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.sid(nm text) returns uuid language sql as $$
  select id from public.salary_split where name = nm;
$$;
create function pg_temp.lines(nm text) returns integer language sql as $$
  select count(*)::int from public.split_line l where l.split_id = pg_temp.sid(nm) and l.kind = 'saving';
$$;
create function pg_temp.amt(nm text) returns bigint language sql as $$
  select coalesce(sum(amount), 0) from public.split_line l
  where l.split_id = pg_temp.sid(nm) and l.kind = 'saving';
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;
update public.couple_space set couple_state = 'connected';
-- 합류하면 ‘기본 템플릿’ 한 벌(20270204090000). 두 번째 템플릿을 더 만든다
update public.salary_split set name = '기본' where owner_user_id is null;
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_template_add('아낄 때', null);

-- 1) 새 저축·투자 항목은 만든 템플릿에만 줄이 생긴다
select public.add_saving_item('비상금', 300000, null, null, 0, null, null, pg_temp.sid('기본'));
reset role;
select is(pg_temp.lines('기본'), 1, '만든 템플릿에는 줄이 생김');
select is(pg_temp.amt('기본'), 300000::bigint, '그 템플릿 금액은 매달 모을 금액');
select is(pg_temp.lines('아낄 때'), 0, '다른 템플릿에는 줄이 생기지 않음(예전에는 0원 줄이 생겼다)');
select ok((select (freed_lines ->> ('off:' || pg_temp.sid('아낄 때')::text))::boolean
             from public.goal where name = '비상금'), '다른 템플릿은 ‘빼 둠’ 표시');

-- 2) 이 템플릿에 되넣기: 항목은 하나인데 템플릿마다 금액이 다를 수 있다
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_saving_on(pg_temp.sid('아낄 때'), (select id from public.goal where name = '비상금'), 100000);
reset role;
select is(pg_temp.lines('아낄 때'), 1, '되넣으면 그 템플릿에 줄이 생김');
select is(pg_temp.amt('아낄 때'), 100000::bigint, '템플릿마다 금액이 다를 수 있음');
select is(pg_temp.amt('기본'), 300000::bigint, '되넣어도 다른 템플릿 금액은 그대로');
select is((select count(*)::int from public.goal where name = '비상금'), 1, '항목(goal)은 공간 전체 하나');

-- 3) 이 템플릿에서만 빼기: 항목은 살아 있고 다른 템플릿 줄도 남는다(‘그만 모으기’와 다르다)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_saving_off((select id from public.split_line
  where split_id = pg_temp.sid('아낄 때') and kind = 'saving'));
reset role;
select is(pg_temp.lines('아낄 때'), 0, '뺀 템플릿에는 줄이 없음');
select is(pg_temp.lines('기본'), 1, '다른 템플릿 줄은 그대로');
select ok((select closed_at is null from public.goal where name = '비상금'),
  '항목은 그만 모으기가 되지 않음(모은 금액·기록 그대로)');

select * from finish();
rollback;
