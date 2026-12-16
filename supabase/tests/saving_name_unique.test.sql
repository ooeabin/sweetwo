-- pgTAP: 저축·투자 이름은 한 공간·한 몫에 하나(2026-12-16 사용자 결정 ‘이미 있는 이름이면 막기’, 20270208090000).
-- 같은 이름을 또 만들면 모은 금액이 둘로 갈라지기 때문이다. 누구 몫이 다르거나 끝난 항목이면 이름을 다시 쓸 수 있다
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;
update public.couple_space set couple_state = 'connected';

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok($$select public.add_saving_item('비상금', 300000)$$, '처음 이름은 만들 수 있음');

-- 1) 같은 이름·같은 몫(둘 다 ‘같이’)은 막는다 — 다른 템플릿에 넣으려고 또 만드는 경우
select throws_ok($$select public.add_saving_item('비상금', 100000)$$, '22023', 'duplicate_name',
  '같은 이름을 또 만들 수 없음(모은 금액이 갈라지지 않게)');
-- 앞뒤 공백만 다른 것도 같은 이름
select throws_ok($$select public.add_saving_item('  비상금 ', 100000)$$, '22023', 'duplicate_name',
  '앞뒤 공백만 다른 이름도 같은 이름');

-- 2) 누구 몫이 다르면 괜찮다(찬우 몫 ‘비상금’)
select lives_ok(
  $$select public.add_saving_item('비상금', 100000, null, null, 0, '11111111-1111-1111-1111-111111111111')$$,
  '누구 몫이 다르면 같은 이름을 쓸 수 있음');

-- 3) 이름 바꾸기(W-10a는 goal 행을 바로 고친다)도 같은 규칙 — 트리거가 두 길을 다 덮는다
select public.add_saving_item('목돈', 200000);
select throws_ok(
  format($$update public.goal set name = '비상금' where id = %L$$,
    (select id from public.goal where name = '목돈')),
  '22023', 'duplicate_name', '이름 바꾸기도 막힘');

-- 4) 그만 모은 항목의 이름은 다시 쓸 수 있다
reset role;
update public.goal set closed_at = now() where name = '목돈';
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok($$select public.add_saving_item('목돈', 200000)$$, '그만 모은 이름은 다시 쓸 수 있음');
reset role;

select * from finish();
rollback;
