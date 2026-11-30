-- pgTAP: 두 사람 사이 ‘같이 살아요’를 ‘연애 중이에요’로 합침(20270109120000, 2026-11-30). 찬우
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();

-- 옛 앱이 ‘같이 살아요’를 보내도 오류 없이 ‘연애 중이에요’로 저장
update public.couple_space set marriage_status = 'living_together';
select is((select marriage_status::text from public.couple_space), 'dating', 'living_together → dating');

-- 다른 값은 그대로
update public.couple_space set marriage_status = 'married';
select is((select marriage_status::text from public.couple_space), 'married', '결혼했어요는 그대로');
update public.couple_space set marriage_status = 'dating';
select is((select marriage_status::text from public.couple_space), 'dating', '연애 중이에요는 그대로');
reset role;

-- enum 값은 지우지 않음(2단계 원칙)
select enum_has_labels('public', 'marriage_status',
  array['married', 'engaged', 'undecided', 'dating', 'living_together'],
  'enum 값은 그대로');

select * from finish();
rollback;
