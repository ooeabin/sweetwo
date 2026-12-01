-- pgTAP: 주인 있는 저금도 파트너에게 이름 그대로(2026-11-08 ‘금액만 보여 주기’ goal.visibility는 20270117090000에서 지움, ADR 0011)
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'yebin@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'other@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao'),
  ('kakao-y', '22222222-2222-2222-2222-222222222222', '{}', 'kakao'),
  ('kakao-o', '33333333-3333-3333-3333-333333333333', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
select set_config('test.code', (select code from public.create_invite()), true);
insert into public.goal (space_id, template, name, kind, priority, target_amount, owner_user_id)
  select space_id, 'hobby', '카메라', 'once', 1, 2000000, id from public.app_user;
insert into public.goal (space_id, template, name, kind, priority, target_amount, owner_user_id)
  select space_id, 'travel', '혼자 여행', 'once', 2, 1000000, id from public.app_user;
select results_eq($$ select name from public.space_goals() where owner_user_id is not null order by priority $$,
  $$ values ('카메라'), ('혼자 여행') $$, '주인은 이름 그대로');
reset role;

select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
select public.finish_join();
select results_eq(
  $$ select name, template, target_amount from public.space_goals() where owner_user_id is not null order by priority $$,
  $$ values ('카메라', 'hobby', 2000000::bigint), ('혼자 여행', 'travel', 1000000::bigint) $$,
  '파트너도 이름·금액 그대로');
select hasnt_column('public', 'goal', 'visibility', '저금 공개 열 없음');
reset role;

select pg_temp.login_as('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select is((select count(*)::int from public.space_goals()), 0, '다른 커플은 못 봄');
reset role;

select * from finish();
rollback;
