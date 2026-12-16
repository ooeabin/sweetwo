-- pgTAP: 줄 주인 표(ADR 0011 결정 4 → ADR 0015). core rules/line-owner.test.ts의 PAY_LINE_TABLE과 같은 행.
-- 2026-12-17 사용자 결정 ‘수정은 누구나, 확인은 각자’(20270209090000_edit_any_owner.sql):
--   line_owner_ok는 늘 true(고치기는 누구나). 월급날 확인(pay_line_mine)만 사람별로 남는다.
-- 찬우 c = 1111…, 예빈 y = 2222…, null = 같이. 바꾸면 core 테스트도 같이 고친다.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create temp table owner_rows (owner uuid, viewer uuid);
insert into owner_rows values
  (null, '11111111-1111-1111-1111-111111111111'),
  (null, '22222222-2222-2222-2222-222222222222'),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111'),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222'),
  ('22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222'),
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111');
create temp table pay_rows (list_owner uuid, owner uuid, viewer uuid, ok boolean);
insert into pay_rows values
  (null, null, '11111111-1111-1111-1111-111111111111', true),
  (null, null, '22222222-2222-2222-2222-222222222222', true),
  (null, '11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', true),
  (null, '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', false),
  ('11111111-1111-1111-1111-111111111111', null, '11111111-1111-1111-1111-111111111111', true),
  ('11111111-1111-1111-1111-111111111111', null, '22222222-2222-2222-2222-222222222222', false),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', false),
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', true);

-- 고치기는 누구나(ADR 0015): line_owner_ok는 주인·보는 사람과 상관없이 늘 true
create function pg_temp.owner_ok(o uuid, v uuid) returns boolean language plpgsql as $$
begin
  perform pg_temp.login_as(v);
  return public.line_owner_ok(o);
end;
$$;
select is(pg_temp.owner_ok(owner, viewer), true, format('line_owner_ok(%s) as %s -> true', owner, viewer)) from owner_rows;
-- 월급날 확인은 사람별로(pay_line_mine, 바뀌지 않음)
select is(public.pay_line_mine('custom', owner, list_owner, null, viewer), ok,
  format('pay_line_mine %s / %s / %s', list_owner, owner, viewer)) from pay_rows;
select * from finish();
rollback;
