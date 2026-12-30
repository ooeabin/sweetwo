-- pgTAP: 자산 순위 개인 동의(20270224090000_rank_personal_consent, 2026-12-30 사용자 승인).
-- 연결된 두 사람은 각자 본인 동의만으로 둘이 공유한 순자산 순위를 본다(상대 동의 필요 없음, 내 동의는 상대에게 안 감).
-- 동의 전에는 계산·저장·공개 없음. 넣는 항목은 두 사람에게 공통 공개된 보유 중 항목만(숨기기·공개 대기·휴지통·판 것은
-- 내 것도 상대 것도 뺌). 공개 항목이 없으면 0원 순위 없음. 숨김으로 바뀌면 저장 순위 지움. 옛 요청 흐름은 닫힘.
-- core rankTopPct와 같은 값, 첫 조회 무료·그다음 광고, rank_view 이력은 남고 옛 금액 열은 앱이 못 읽음
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);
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

-- 찬우(시작한 사람), 다른 사람(혼자), 예빈(합류)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
insert into public.goal (space_id, template, name, kind, priority, target_amount)
  select space_id, 'home', '내 집 마련', 'once', 1, 100000000 from public.app_user where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'saving', 'goal_id', (select id from public.goal where template = 'home'), 'amount', 950000),
  jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'in_checklist', false, 'amount', 880000)
));
select set_config('test.code', (select code from public.create_invite()), true);
reset role;
select pg_temp.login_as('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.join_space(current_setting('test.code'));
update public.app_user set nickname = '예빈', monthly_income = 2700000, payday = 10 where id = auth.uid();
select public.complete_join(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '공과금', 'category', 'housing', 'amount', 680000)));
reset role;
delete from public.notification;
update public.app_user set birth_year = 1993 where id = '11111111-1111-1111-1111-111111111111';
update public.app_user set birth_year = 1996 where id = '22222222-2222-2222-2222-222222222222';
select set_config('test.space', (select space_id::text from public.app_user
  where id = '11111111-1111-1111-1111-111111111111'), true);

-- 공개: 찬우 주식 2억, 공동 대출 5천. 빼는 것: 찬우 숨긴 예금 3천(내 숨기기), 예빈 숨긴 예금 1억(상대 숨기기),
-- 예빈 공개 대기 펀드 4천, 휴지통 현금 7천, 판 차 9천
insert into public.asset (space_id, side, grp, kind, name, amount, owner, owner_user_id, visibility, created_by) values
  (current_setting('test.space')::uuid, 'asset', 'invest', 'stock', '찬우 주식', 200000000, 'person',
   '11111111-1111-1111-1111-111111111111', 'all', '11111111-1111-1111-1111-111111111111'),
  (current_setting('test.space')::uuid, 'debt', 'loan', 'credit', '공동 대출', 50000000, 'joint', null, 'all',
   '11111111-1111-1111-1111-111111111111'),
  (current_setting('test.space')::uuid, 'asset', 'deposit', 'saving', '찬우 숨긴 예금', 30000000, 'person',
   '11111111-1111-1111-1111-111111111111', 'private', '11111111-1111-1111-1111-111111111111'),
  (current_setting('test.space')::uuid, 'asset', 'deposit', 'saving', '예빈 숨긴 예금', 100000000, 'person',
   '22222222-2222-2222-2222-222222222222', 'private', '22222222-2222-2222-2222-222222222222'),
  (current_setting('test.space')::uuid, 'asset', 'invest', 'fund', '예빈 펀드', 40000000, 'person',
   '22222222-2222-2222-2222-222222222222', 'all', '22222222-2222-2222-2222-222222222222'),
  (current_setting('test.space')::uuid, 'asset', 'cash', 'cash', '휴지통 현금', 70000000, 'joint', null, 'all',
   '11111111-1111-1111-1111-111111111111'),
  (current_setting('test.space')::uuid, 'asset', 'car', 'car', '판 차', 90000000, 'joint', null, 'all',
   '11111111-1111-1111-1111-111111111111');
update public.asset set share_pending = true where name = '예빈 펀드';
update public.asset set deleted_at = now() where name = '휴지통 현금';
update public.asset set status = 'sold', sold_at = now() where name = '판 차';
-- 옛 요청 흐름에서 남은 열린 요청(예빈 → 찬우)
insert into public.rank_consent_request (space_id, from_user)
  values (current_setting('test.space')::uuid, '22222222-2222-2222-2222-222222222222');

-- core와 같은 점
select results_eq($$ select public.rank_top_pct(v) from unnest(array[-200000000, 0, 238600000, 150000000, 2000000000]::bigint[]) v $$,
  $$ values (99::smallint), (97::smallint), (50::smallint), (63::smallint), (10::smallint) $$, 'rankTopPct와 같은 값');
select is(public.peer_median(1993)->>'band', '30s', '연령대');

-- 동의 전: 또래 중간값만, 기록·저장 없음
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select results_eq($$ select r->>'mode', (r->>'median')::bigint, r->>'net', r->>'top_pct' from public.networth_rank_pair() r $$,
  $$ values ('peer', 155850000::bigint, null::text, null::text) $$, '동의 전에는 계산하지 않고 또래 가구 중간값만');
select is(public.record_rank_view(false)->>'mode', 'peer', '동의 전 기록 요청도 또래 중간값만');
select is((select count(id)::int from public.rank_view), 0, '동의 전에는 조회 기록 없음(첫 조회 무료를 쓰지 않음)');
update public.app_user set rank_badge_home = true where id = auth.uid();
select is((select rank_badge_home from public.app_user where id = auth.uid()), false, '동의 전엔 홈 배지 못 켬');
select throws_ok($$ update public.app_user set rank_net = 1 where id = auth.uid() $$, '42501', null,
  '저장 순위는 앱이 못 씀');
-- 옛 요청 흐름은 닫힘
select throws_ok($$ select public.request_rank_consent() $$, 'P0001', 'rank_request_closed', '같이 보자고 요청하기는 없음');
select is(public.answer_rank_consent((select id from public.rank_consent_request limit 1), true), 'expired',
  '옛 요청에 좋아요를 눌러도');
select is((select rank_consent from public.app_user where id = auth.uid()), false, '수락이 내 동의가 되지 않음');
reset role;
select is((select status from public.rank_consent_request limit 1), 'cancelled', '옛 열린 요청은 닫힘');

-- 연결 안 된 사람은 동의할 수 없음
select pg_temp.login_as('33333333-3333-3333-3333-333333333333');
set local role authenticated;
select throws_ok($$ select public.set_rank_consent(true) $$, '22023', 'not_connected', '미연결은 동의 없이 또래 중간값');
reset role;

-- 찬우만 동의: 공개 항목만(2억 − 5천), 내 숨기기·상대 숨기기·공개 대기·휴지통·판 것 제외
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok($$ select public.set_rank_consent(true) $$, '찬우 본인 동의');
select results_eq($$ select r->>'mode', (r->>'net')::bigint, r->>'band', (r->>'top_pct')::int from public.networth_rank_pair() r $$,
  $$ values ('pair', 150000000::bigint, '30s', 63) $$, '상대 동의 없이 공유 항목만 1.5억(숨긴 것은 내 것도 뺌), 30대');
select is(public.record_rank_view(false)->>'mode', 'pair', '첫 결과 무료');
select throws_ok($$ select public.record_rank_view(false) $$, '22023', 'ad_required', '새로 확인은 광고 뒤');
select lives_ok($$ select public.record_rank_view(true) $$, '광고 본 뒤');
update public.app_user set rank_badge_home = true where id = auth.uid();
select is((select rank_badge_home from public.app_user where id = auth.uid()), true, '본인 동의면 배지 켬');
reset role;

-- 내 동의는 예빈에게 적용되지 않음
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select results_eq($$ select r->>'mode', r->>'net' from public.networth_rank_pair() r $$,
  $$ values ('peer', null::text) $$, '예빈은 동의 전이라 순위 없음');
reset role;
select results_eq($$ select rank_consent, rank_pct, rank_badge_home from public.app_user
    where id = '22222222-2222-2222-2222-222222222222' $$,
  $$ values (false, null::smallint, false) $$, '예빈 동의·저장 순위·배지는 그대로');
select is((select rank_pct from public.app_user where id = '11111111-1111-1111-1111-111111111111'), 63::smallint,
  '찬우 저장 순위');

-- 예빈도 따로 동의 → 같은 값
select pg_temp.login_as('22222222-2222-2222-2222-222222222222');
set local role authenticated;
select public.set_rank_consent(true);
select is((public.record_rank_view(false)->>'net')::bigint, 150000000::bigint, '예빈이 봐도 같은 값(내 숨긴 예금 1억 안 넣음)');
reset role;

-- 공개 항목이 숨김으로 바뀌면 두 사람 저장 순위 지움, 순위는 남은 공개 항목으로
update public.asset set visibility = 'private' where name = '찬우 주식';
select is((select count(rank_net)::int from public.app_user
    where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')), 0,
  '숨김으로 바뀌면 옛 금액·순위를 지움');
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select is((public.networth_rank_pair()->>'net')::bigint, -50000000::bigint, '숨긴 주식은 빠짐');
reset role;

-- 공개 항목이 하나도 없으면 0원 순위 없음, 기록도 없음
update public.asset set deleted_at = now() where name = '공동 대출';
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select results_eq($$ select r->>'mode', r->>'shared_empty', r->>'net', r->>'top_pct' from public.record_rank_view(true) r $$,
  $$ values ('peer', 'true', null::text, null::text) $$, '공개 항목이 없으면 순위·금액 없이 또래 중간값');
select is((select count(id)::int from public.rank_view), 2, '공개 항목 없을 때는 기록하지 않음');
select throws_ok($$ select net from public.rank_view $$, '42501', null, '옛 조회 기록의 금액은 앱이 못 읽음');
-- 찬우가 동의를 끔 → 내 것만
select public.set_rank_consent(false);
reset role;
select results_eq($$ select id::text, rank_consent, rank_badge_home from public.app_user
    where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222') order by id $$,
  $$ values ('11111111-1111-1111-1111-111111111111', false, false), ('22222222-2222-2222-2222-222222222222', true, false) $$,
  '끄면 내 동의·배지만 꺼지고 예빈 동의는 그대로');

select * from finish();
rollback;
