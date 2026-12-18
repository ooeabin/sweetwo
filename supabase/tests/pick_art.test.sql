-- pgTAP: 직접 정하기 아이콘(2026-12-18 사용자 결정, 20270218090000).
-- goal.art(저축·투자 세트)·split_line.art(지출 세트)는 허용 키만 받고, 아이콘을 받는 RPC 인자는 기본 null이라 옛 앱도 그대로 돈다
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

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
create function pg_temp.line(nm text) returns public.split_line language sql as $$
  select * from public.split_line where split_id = pg_temp.sid() and name = nm;
$$;
create function pg_temp.goal_art(nm text) returns text language sql as $$
  select art from public.goal where name = nm and deleted_at is null;
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
reset role;
update public.couple_space set couple_state = 'connected';

-- 1) 허용 키: core rules/pick-art.ts와 같은 목록(세트마다 12개)
select is((select count(*)::int from unnest(array['pick-travel','pick-anniversary','pick-celebrate','pick-hobby',
  'pick-camping','pick-gathering','pick-culture','pick-default','pick-wedding','pick-emergency','pick-home','pick-goal']) k
  where public.pick_art_ok('saving', k)), 12, '저축·투자 세트 12개');
select is((select count(*)::int from unnest(array['pick-travel','pick-anniversary','pick-celebrate','pick-hobby',
  'pick-camping','pick-gathering','pick-culture','pick-default','pick-shopping','pick-game','pick-donation','pick-etc']) k
  where public.pick_art_ok('spend', k)), 12, '지출 세트 12개');
select ok(not public.pick_art_ok('spend', 'pick-wedding'), '저축·투자 전용 키는 지출에서 거절');
select ok(not public.pick_art_ok('saving', 'saving-custom'), '목록 밖 키(칩 그림)는 거절');

-- 2) save_template_lines: 새 지출 줄 art, 새 저축·투자 항목 new_goal.art
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"kind":"saving","amount":300000,"new_goal":{"name":"제주도","art":"pick-travel"}},
  {"kind":"custom","name":"장보기","amount":200000,"art":"pick-shopping"},
  {"kind":"custom","name":"통신","amount":80000}]'::jsonb)$q$, pg_temp.sid(), pg_temp.ver()),
  '아이콘과 함께 템플릿 저장');
reset role;
select is(pg_temp.goal_art('제주도'), 'pick-travel', '새 저축·투자 항목에 아이콘');
select is((pg_temp.line('장보기')).art, 'pick-shopping', '새 지출 줄에 아이콘');
select is((pg_temp.line('통신')).art, null, '아이콘을 안 보내면 null(이름으로 그림을 찾음)');

-- 3) 세트 밖 키는 저장하지 않음
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select throws_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"kind":"custom","name":"결혼식","amount":100000,"art":"pick-wedding"}]'::jsonb)$q$, pg_temp.sid(), pg_temp.ver()),
  '22023', 'bad_art', '지출 줄에 저축·투자 전용 아이콘은 거절');
select throws_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"kind":"saving","amount":100000,"new_goal":{"name":"쇼핑","art":"pick-shopping"}}]'::jsonb)$q$,
  pg_temp.sid(), pg_temp.ver()),
  '22023', 'bad_art', '저축·투자 항목에 지출 전용 아이콘은 거절');

-- 4) 이미 있는 줄 고치기: 아이콘만 바꿔도 저장, 안 보내면 그대로
select lives_ok(format($q$select public.save_template_lines(%L, %s, '[
  {"goal_id":"%s","kind":"saving","amount":300000},
  {"id":"%s","kind":"custom","name":"장보기","amount":200000,"art":"pick-etc"},
  {"id":"%s","kind":"custom","name":"통신","amount":80000}]'::jsonb)$q$, pg_temp.sid(), pg_temp.ver(),
  (select id from public.goal where name = '제주도'), (pg_temp.line('장보기')).id, (pg_temp.line('통신')).id),
  '아이콘만 바꿔 저장');
reset role;
select is((pg_temp.line('장보기')).art, 'pick-etc', '아이콘이 바뀜');

-- 5) split_line_add·split_line_set 인자(옛 앱처럼 안 보내면 null)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok(format($q$select public.split_line_add(%L, 'custom', 50000, '게임', p_art => 'pick-game')$q$, pg_temp.sid()),
  'split_line_add에 아이콘');
select lives_ok(format($q$select public.split_line_add(%L, 'custom', 50000, '책')$q$, pg_temp.sid()),
  '옛 앱처럼 아이콘 없이 split_line_add');
select throws_ok(format($q$select public.split_line_set(%L, p_art => 'pick-goal')$q$, (pg_temp.line('책')).id),
  '22023', 'bad_art', 'split_line_set 세트 밖 아이콘 거절');
select lives_ok(format($q$select public.split_line_set(%L, p_art => 'pick-hobby')$q$, (pg_temp.line('책')).id),
  'split_line_set으로 아이콘만 바꿈');
reset role;
select is((pg_temp.line('게임')).art || ',' || (pg_temp.line('책')).art, 'pick-game,pick-hobby', '두 줄 아이콘');

-- 6) add_saving_item p_art, 저축·투자 아이콘은 앱이 바로 고침(이름 고치기와 같은 권한)
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select lives_ok($q$select public.add_saving_item('결혼', 100000, p_art => 'pick-wedding')$q$, 'add_saving_item에 아이콘');
update public.goal set art = 'pick-home' where name = '결혼';
select throws_ok($q$update public.goal set art = 'pick-game' where name = '결혼'$q$, '23514', null,
  '저축·투자 항목에 지출 전용 아이콘은 거절(check)');
reset role;
select is(pg_temp.goal_art('결혼'), 'pick-home', '앱이 바로 고친 아이콘');

-- 7) 템플릿 복사·save_split 다시 넣기에서도 아이콘이 남음
select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.split_template_add('복사본', pg_temp.sid());
select is((select l.art from public.split_line l join public.salary_split s on s.id = l.split_id
  where s.name = '복사본' and l.name = '게임'), 'pick-game', '복사한 템플릿에도 아이콘');
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '게임', 'amount', 70000)));
reset role;
select is((pg_temp.line('게임')).art, 'pick-game', 'save_split으로 다시 넣은 줄도 아이콘 그대로');

select * from finish();
rollback;
