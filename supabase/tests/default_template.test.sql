-- pgTAP: 기본 템플릿은 처음부터 있다(2026-12-15 사용자 결정, 20270204090000).
-- 합류를 마치는 순간 빈 ‘기본 템플릿’ 한 벌이 생기고, 한 벌도 없을 때 만든 템플릿은 그게 이번 달 템플릿이다
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.joint() returns integer language sql as $$
  select count(*)::int from public.salary_split where owner_user_id is null;
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;

-- 1) 합류 전에는 템플릿을 만들지 않는다(ADR 0013 그대로)
select is(pg_temp.joint(), 0, '합류 전에는 공동 템플릿이 없음');

-- 2) 합류를 마치면 빈 ‘기본 템플릿’ 한 벌
update public.couple_space set couple_state = 'connected';
select is(pg_temp.joint(), 1, '합류하면 공동 템플릿 한 벌');
select is((select name from public.salary_split where owner_user_id is null), '기본 템플릿', '이름은 ‘기본 템플릿’');
select ok((select is_active from public.salary_split where owner_user_id is null), '그 한 벌이 이번 달 템플릿');
select is((select count(*)::int from public.split_line), 0, '줄은 비어 있음(내용은 둘이 같이 채운다)');

-- 3) 두 번 연결돼도(이미 있으면) 더 만들지 않는다
update public.couple_space set couple_state = 'not_joined';
update public.couple_space set couple_state = 'connected';
select is(pg_temp.joint(), 1, '이미 있으면 더 만들지 않음');

-- 4) 한 벌도 없을 때 ‘+ 템플릿 추가’로 만든 것은 그게 이번 달 템플릿
--    (예전에는 늘 is_active = false라 이번 달 템플릿이 없는 상태가 됐고, 그래서 ‘기본 템플릿’이 따로 생겼다)
delete from public.salary_split where owner_user_id is null;
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_template_add('보너스 달', null);
reset role;
select ok((select is_active from public.salary_split where name = '보너스 달'),
  '한 벌도 없을 때 만든 템플릿은 이번 달 템플릿');

-- 5) 한 벌만 남았으면 지울 수 없다(2026-12-15 사용자 결정)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select throws_ok(format('select public.split_template_delete(%L)',
  (select id from public.salary_split where name = '보너스 달')),
  '22023', 'last_template', '한 벌뿐이면 지울 수 없음');
select public.split_template_add('아낄 때', null);
select lives_ok(format('select public.split_template_delete(%L)',
  (select id from public.salary_split where name = '아낄 때')), '두 벌이면 지울 수 있음');
reset role;

select * from finish();
rollback;
