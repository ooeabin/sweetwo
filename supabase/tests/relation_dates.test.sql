-- pgTAP: 두 사람 날짜(20270115090000, 2026-11-30). 연애를 시작한 날 자동 기념일. 찬우
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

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

-- 연애 중 + 연애를 시작한 날 → 기념일 하나(앱이 열에 바로 씀)
update public.couple_space set marriage_status = 'dating', dating_start_date = '2024-03-02';
select is((select name || ' ' || kind || ' ' || month || '-' || day || ' ' || date_rule from public.care_day where auto = 'dating'),
  '연애를 시작한 날 dating_anniversary 3-2 solar_yearly', '연애를 시작한 날 자동 생성');
select is((select art_key from public.care_day where auto = 'dating'), 'heart', '그림 키 하트');

-- 날짜를 바꾸면 옮김, 하나만
update public.couple_space set dating_start_date = '2024-04-05';
select is((select month || '-' || day from public.care_day where auto = 'dating'), '4-5', '날짜를 바꾸면 옮김');
select is((select count(*) from public.care_day), 1::bigint, '하나만');

-- 답이 바뀌어 날짜를 지우면(결혼했어요 + 결혼한 날) 자동 것은 지우고 결혼기념일이 생김
update public.couple_space set marriage_status = 'married', wedding_date = '2025-05-17', dating_start_date = null;
select is((select count(*) from public.care_day where auto = 'dating'), 0::bigint, '날짜를 지우면 자동 것 지움');
select is((select count(*) from public.care_day where auto = 'wedding'), 1::bigint, '결혼기념일은 그대로 생김');

-- 직접 고친 것은 날짜를 지워도 남음
update public.couple_space set marriage_status = 'dating', wedding_date = null, dating_start_date = '2024-03-02';
update public.care_day set day = 3 where auto = 'dating';
update public.couple_space set dating_start_date = '2024-03-09';
select is((select month || '-' || day from public.care_day where auto = 'dating'), '3-3', '직접 고친 날짜는 그대로');
update public.couple_space set dating_start_date = null;
select is((select count(*) from public.care_day where auto = 'dating'), 1::bigint, '직접 고친 것은 남음');

-- 사람이 지운 뒤에는 다시 만들지 않음
update public.care_day set deleted_at = now() where auto = 'dating';
update public.couple_space set dating_start_date = '2024-03-02';
select is((select count(*) from public.care_day where auto = 'dating' and deleted_at is null), 0::bigint, '지운 뒤 다시 안 만듦');
reset role;

-- 알림 문구
select is(public.partner_change_line('couple', 'dating_date', '', '3월 2일', '3월 9일'),
  '연애를 시작한 날 3월 2일 → 3월 9일', '상대 알림 한 줄');

select * from finish();
rollback;
