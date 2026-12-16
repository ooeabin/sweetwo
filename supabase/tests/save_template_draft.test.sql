-- pgTAP: 템플릿 줄을 한 번에 저장(2026-12-16 사용자 결정, 20270207090000).
-- 추가·수정·삭제·순서가 한 번의 save_template_lines로 끝나고, 상대가 먼저 바꿨으면 아무것도 저장하지 않는다
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.sid() returns uuid language sql as $$
  select id from public.salary_split where owner_user_id is null and is_active;
$$;
create function pg_temp.ver() returns integer language sql as $$
  select version from public.salary_split where id = pg_temp.sid();
$$;
create function pg_temp.row_of(nm text) returns public.split_line language sql as $$
  select * from public.split_line where split_id = pg_temp.sid() and name = nm;
$$;
create function pg_temp.names() returns text language sql as $$
  select string_agg(coalesce(name, '저축'), ',' order by sort)
  from public.split_line where split_id = pg_temp.sid();
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;
update public.couple_space set couple_state = 'connected';

-- 1) 빈 템플릿에 지출 줄 둘을 한 번에 추가
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"kind":"custom","name":"식비","amount":500000},
  {"kind":"custom","name":"교통","amount":100000}]'::jsonb)$q$, pg_temp.sid(), pg_temp.ver()),
  '빈 템플릿에 줄 둘을 한 번에 추가');
reset role;
select is(pg_temp.names(), '식비,교통', '배열 순서가 곧 줄 순서');
select is((pg_temp.row_of('식비')).amount, 500000::bigint, '금액이 들어감');

-- 2) 수정·삭제·추가·순서를 한 번에(교통을 지우고, 식비를 고치고, 통신을 더하고, 순서를 뒤집음)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"kind":"custom","name":"통신","amount":80000},
  {"id":"%s","kind":"custom","name":"식비","amount":600000}]'::jsonb)$q$,
  pg_temp.sid(), pg_temp.ver(), (pg_temp.row_of('식비')).id),
  '수정·삭제·추가·순서를 한 번에');
reset role;
select is(pg_temp.names(), '통신,식비', '초안에 없던 줄(교통)은 지워지고 순서도 초안대로');
select is((pg_temp.row_of('식비')).amount, 600000::bigint, '고친 금액');
select is((select count(*)::int from public.split_line where split_id = pg_temp.sid()), 2, '줄은 둘');

-- 3) 상대가 먼저 바꿨으면 아무것도 저장하지 않는다
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select throws_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"kind":"custom","name":"책","amount":30000}]'::jsonb)$q$, pg_temp.sid(), pg_temp.ver() - 1),
  'P0001', 'stale_template', '지난 버전으로 저장하면 거절');
reset role;
select is(pg_temp.names(), '통신,식비', '거절됐으면 줄은 하나도 바뀌지 않음');

-- 4) 새 저축·투자 항목도 같은 저장 한 번으로(항목이 생기고 줄이 맨 앞에)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"kind":"saving","amount":300000,"new_goal":{"name":"비상금"}},
  {"id":"%s","kind":"custom","name":"통신","amount":80000},
  {"id":"%s","kind":"custom","name":"식비","amount":600000}]'::jsonb)$q$,
  pg_temp.sid(), pg_temp.ver(), (pg_temp.row_of('통신')).id, (pg_temp.row_of('식비')).id),
  '새 저축·투자 항목도 저장 한 번으로');
reset role;
select is((select count(*)::int from public.goal where name = '비상금' and deleted_at is null), 1,
  '저축·투자 항목이 생김');
select is(pg_temp.names(), '저축,통신,식비', '저축·투자 줄이 맨 앞');

-- 5) 저축·투자 줄을 초안에서 빼면 이 템플릿에서만 빠지고 항목은 살아 있다
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.save_template_lines(pg_temp.sid(), pg_temp.ver(), format('[
  {"id":"%s","kind":"custom","name":"통신","amount":80000},
  {"id":"%s","kind":"custom","name":"식비","amount":600000}]',
  (pg_temp.row_of('통신')).id, (pg_temp.row_of('식비')).id)::jsonb);
reset role;
select ok((select closed_at is null from public.goal where name = '비상금'),
  '줄만 빠지고 항목은 그만 모으기가 되지 않음');

select * from finish();
rollback;
