-- pgTAP: 공유 미리보기 제목용 호칭(invite_og, 2026-12-09 ‘초대 흐름’ 4번, 28 ‘초대 링크’)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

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
update public.app_user set nickname = '찬우';
select set_config('test.code', (select code from public.create_invite()), true);
reset role;

-- 웹사이트 Worker는 로그인 없이(anon) 호칭만 받는다
set local role anon;
select is(public.invite_og(current_setting('test.code'), 'ip-a'), '찬우', '쓸 수 있는 초대면 호칭');
select is(public.invite_og(lower(current_setting('test.code')), 'ip-a'), '찬우', '소문자 코드도 같음');
select is(public.invite_og('AAAAAA', 'ip-a'), null, '없는 코드는 이름 없는 기본 제목');
reset role;

-- 만료된 초대는 호칭을 주지 않음(미리보기 제목에 이름이 없을 뿐, 화면은 그대로)
update public.invite set expires_at = now() - interval '1 day';
set local role anon;
select is(public.invite_og(current_setting('test.code'), 'ip-b'), null, '만료된 초대');
reset role;
update public.invite set expires_at = now() + interval '7 days';

-- 10분 120번 상한(크롤러가 긁어도 사람 미리보기가 막히지 않게 앱 미리보기와 따로 셈)
set local role anon;
select public.invite_og(current_setting('test.code'), 'ip-c') from generate_series(1, 120);
select is(public.invite_og(current_setting('test.code'), 'ip-c'), null, '같은 접속 주소로 너무 많이 물으면 이름 없음');
select is(public.invite_og(current_setting('test.code'), 'ip-d'), '찬우', '다른 접속 주소는 그대로');
reset role;

select * from finish();
rollback;
