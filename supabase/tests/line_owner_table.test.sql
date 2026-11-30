-- pgTAP: 줄 주인 표(ADR 0011 결정 4). core rules/line-owner.test.ts의 LINE_OWNER_TABLE·PAY_LINE_TABLE과 같은 행.
-- 찬우 c = 1111…, 예빈 y = 2222…, null = 같이. 바꾸면 두 파일을 같이 고친다.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create temp table owner_rows (owner uuid, viewer uuid, ok boolean);
insert into owner_rows values
  (null, '11111111-1111-1111-1111-111111111111', true),
  (null, '22222222-2222-2222-2222-222222222222', true),
  ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', true),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', false),
  ('22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', true),
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', false);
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

-- 줄 고치기: line_owner_ok(owner) = allowance_editable(space, owner)(보는 사람 = auth.uid())
create function pg_temp.owner_ok(o uuid, v uuid) returns boolean language plpgsql as $$
begin
  perform pg_temp.login_as(v);
  return public.line_owner_ok(o);
end;
$$;
create function pg_temp.allow_ok(o uuid, v uuid) returns boolean language plpgsql as $$
begin
  perform pg_temp.login_as(v);
  return public.allowance_editable(null, o);
end;
$$;
select is(pg_temp.owner_ok(owner, viewer), ok, format('line_owner_ok %s / %s', owner, viewer)) from owner_rows;
select is(pg_temp.allow_ok(owner, viewer), ok, format('allowance_editable %s / %s', owner, viewer)) from owner_rows;
-- 월급날 확인: pay_line_mine(kind, 줄 주인, 확인 목록 주인, 공간, 보는 사람)
select is(public.pay_line_mine('custom', owner, list_owner, null, viewer), ok,
  format('pay_line_mine %s / %s / %s', list_owner, owner, viewer)) from pay_rows;
select * from finish();
rollback;
