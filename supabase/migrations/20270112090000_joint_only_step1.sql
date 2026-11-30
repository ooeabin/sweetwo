-- 2026-11-30 사용자 결정(ADR 0011): 월급 ‘각자’ 개념 없애기 1단계(지금 앱과 호환, 스키마는 추가만).
-- 월급 계획은 늘 둘이 하나(엔진 joint), 줄마다 ‘누구 몫’(split_line.user_id / goal.owner_user_id, null = 같이).
--
-- ■ 계약(core rules/line-owner.ts가 같은 결과)
--  1. 데이터 바꾸기(스테이징, 출시 전): 각자(separate) 공간은 예전 각자 → 합쳐서 규칙(set_salary_mode joint 분기)대로 합침.
--     저금 줄은 주인 그대로(주인 있는 저금), 직접 추가 줄은 같은 이름끼리 더해 ‘같이’, 용돈은 사람마다 1줄.
--     같이 모으기 묶음은 풀고(묶음 쓸 곳 메모는 묶음의 첫 저금으로), 같이 쓰는 통장(shared_account) 줄은 ‘생활비’ 묶음
--     일반 지출 줄(kind custom, category living, 이름 = 통장 이름), 보내기(send) 줄은 지움, 관리하는 사람 없음.
--     각자 확인 목록은 지난 것으로 남고(make_checklist가 옛 방식 목록이 이번 사이클이면 새 목록을 다음 기준일부터 만듦)
--     모은 금액은 그대로(확인 기록 pay_check_line.goal_id는 지우지 않음).
--  2. couple_space.salary_mode 기본 joint + check(joint만). 관리 형태 함수(request_mode_change, apply_manage_style,
--     set_salary_mode, set_join_salary_mode, claim_pending_manager, answer_mode_change)는 무엇을 받든 ‘둘이 같이’로 끝남.
--     분담 제안(propose_split)은 ‘removed’로 거절. 공개 단계(plan_share)는 늘 all(트리거).
--  3. 줄 주인 = split_line.user_id(저금 줄은 goal.owner_user_id를 따라 같은 값, 트리거). 확인 목록 줄 user_id도 같은 값.
--     주인 있는 줄은 주인만 금액·이름·누구 몫·설정·지우기·확인(allowance_editable를 모든 종류에, pay_line_mine).
--     주인 있는 저금은 주인만 고침(goal_editable, saving_item_editable, goal 고치기 RLS). ‘같이’ 줄·저금은 누구나.
--     누구 몫 바꾸기: 지출 줄 split_line_set_owner(줄, 사람|null), 저금은 goal.owner_user_id(같이 → 사람, 내 것 → 같이·상대).
--  4. 보기: 월급·계획·확인 목록·저금·수입 기록은 같은 공간 구성원이면 늘 봄. 해제 대기 중 요청한 사람 몫만 가림.
--  5. 연결 해제 확정(move_owned_rows): 공동 계획·‘같이’ 줄·‘같이’ 저금은 원래 공간에 남겨 30일 뒤 지움.
--     각자에게 혼자 월급 계획을 만듦 = 내 용돈 줄 + 주인이 나인 지출·저축·투자 줄(설정 그대로), 주인이 나인 저금과
--     그 모은 내역·쓸 곳 메모, 그 저금·내 줄의 확인 기록(확인 목록을 새 공간에 복사해 옮김, 모은 금액 유실 없음).
--  6. P-09 join_saving_*: 상대가 만든 첫 ‘같이’ 저금에 ‘합류할 때 모은 금액’으로 더함(goal_move in, reason_code custom).
--  7. 이번 달 우리 둘(month_us_for): 연결된 두 사람 모두.
--  8. add_saving_item(…, p_owner): 누구 몫(null = 같이, 나, 상대). save_split은 p_owner(각자 계획)를 거절하고,
--     남의 몫 줄은 빠져도 그대로 남기며(지우기는 주인만) 금액을 바꾸면 not_owner.

-- ─────────────────────────── 기본값과 제약 ───────────────────────────
alter table public.couple_space alter column salary_mode set default 'joint';
alter table public.app_user alter column plan_share set default 'all';

-- 공개 단계는 늘 모두(옛 앱이 바꿔도 all)
create function public.plan_share_all() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.plan_share := 'all';
  return new;
end;
$$;
create trigger plan_share_all before insert or update of plan_share on public.app_user
  for each row execute function public.plan_share_all();

-- ─────────────────────────── 줄 주인 도우미 ───────────────────────────
-- 계약 3: 주인 없음(같이) 또는 나
create function public.line_owner_ok(p_owner uuid)
returns boolean language sql stable set search_path = '' as $$
  select p_owner is null or p_owner = auth.uid();
$$;
grant execute on function public.line_owner_ok(uuid) to authenticated;

-- 용돈만 보던 것을 모든 줄에(관리하는 사람 예외 없앰)
create or replace function public.allowance_editable(p_space uuid, p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner is null or p_owner = auth.uid();
$$;

create or replace function public.pay_line_mine(p_kind text, p_user uuid, p_owner uuid, p_space uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_owner is not null then p_owner = p_uid else p_user is null or p_user = p_uid end;
$$;

-- 저금 줄 주인 = 저금 주인
create function public.split_line_saving_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind = 'saving' then
    new.user_id := (select owner_user_id from public.goal where id = new.goal_id);
  end if;
  return new;
end;
$$;
create trigger split_line_saving_owner before insert or update of goal_id, user_id on public.split_line
  for each row execute function public.split_line_saving_owner();

create function public.goal_owner_lines() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.split_line set user_id = new.owner_user_id where goal_id = new.id and kind = 'saving';
  update public.pay_check_line set user_id = new.owner_user_id
    where goal_id = new.id and kind = 'saving' and state = 'wait';
  return null;
end;
$$;
create trigger goal_owner_lines after update of owner_user_id on public.goal
  for each row when (old.owner_user_id is distinct from new.owner_user_id)
  execute function public.goal_owner_lines();

-- 누구 몫 바꾸기(저금): 같이 → 사람(나·상대), 내 것 → 같이·상대. 남의 것은 못 바꿈, 새 주인은 같은 공간 사람
create or replace function public.goal_owner_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.owner_user_id is distinct from old.owner_user_id then
    if old.owner_user_id is not null and old.owner_user_id <> auth.uid() then
      raise exception 'not_owner' using errcode = '42501';
    end if;
    if new.owner_user_id is not null and not exists (
        select 1 from public.app_user where id = new.owner_user_id and space_id = new.space_id and status = 'active') then
      raise exception 'bad_owner' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

drop policy goal_update on public.goal;
create policy goal_update on public.goal for update to authenticated
  using (public.is_space_member(space_id) and (owner_user_id is null or owner_user_id = auth.uid()))
  with check (public.is_space_member(space_id));

-- ─────────────────────────── 보기(계약 4) ───────────────────────────
create or replace function public.saving_owner_hidden(p_space uuid, p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner is not null and p_owner is distinct from auth.uid() and exists (
    select 1 from public.couple_space s where s.id = p_space and s.couple_state = 'unlink_pending');
$$;

create or replace function public.goal_visible(p_goal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.goal g where g.id = p_goal and public.is_space_member(g.space_id)
      and not public.saving_owner_hidden(g.space_id, g.owner_user_id));
$$;

create or replace function public.goal_amount_visible(p_goal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.goal_visible(p_goal);
$$;

drop policy goal_select on public.goal;
create policy goal_select on public.goal for select to authenticated
  using (public.is_space_member(space_id) and not public.saving_owner_hidden(space_id, owner_user_id));

create or replace function public.goal_saved_sums()
returns table(goal_id uuid, saved bigint)
language sql stable security definer set search_path = '' as $$
  select g.id, public.goal_saved(g.id)
  from public.goal g
  where g.space_id = (select space_id from public.app_user where id = auth.uid()) and g.deleted_at is null
    and not public.saving_owner_hidden(g.space_id, g.owner_user_id);
$$;

create or replace function public.goal_editable(p_goal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.goal g
    where g.id = p_goal and g.deleted_at is null and public.is_space_member(g.space_id)
      and (g.owner_user_id is null or g.owner_user_id = auth.uid()));
$$;

create or replace function public.saving_item_editable(p_goal uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  g public.goal;
begin
  select * into g from public.goal where id = p_goal and deleted_at is null;
  if g.id is null or not public.is_space_member(g.space_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if g.owner_user_id is not null and g.owner_user_id <> auth.uid() then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if (select couple_state from public.couple_space where id = g.space_id) = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.plan_row_visible(p_space uuid, p_owner uuid, p_kind public.split_line_kind)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner is null or p_owner = auth.uid() or exists (
    select 1 from public.couple_space s where s.id = p_space and s.couple_state <> 'unlink_pending');
$$;

create or replace function public.money_in_visible(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner = auth.uid() or exists (
    select 1 from public.app_user o join public.couple_space s on s.id = o.space_id
    where o.id = p_owner and s.couple_state = 'connected');
$$;

create or replace function public.partner_profile()
returns table(id uuid, nickname text, side public.couple_side, employment public.employment, monthly_income bigint,
  income_variable boolean, payday smallint, payday_last boolean, allowance bigint, other_income bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.side, p.employment,
    case when v.open then p.monthly_income end, p.income_variable, p.payday, p.payday_last,
    case when v.open then p.allowance end, case when v.open then p.other_income end
  from public.app_user me
  join public.app_user p on p.space_id = me.space_id and p.id <> me.id and p.status = 'active'
  join public.couple_space s on s.id = me.space_id
  cross join lateral (select s.couple_state <> 'unlink_pending' as open) v
  where me.id = auth.uid() and me.space_id is not null
  limit 1;
$$;

-- 계약 7
create or replace function public.month_us_for(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.app_user u join public.couple_space s on s.id = u.space_id
    where u.id = p_user and u.status = 'active' and u.onboarding_done_at is not null
      and s.deleted_at is null and s.couple_state = 'connected');
$$;

-- ─────────────────────────── 관리 형태: 늘 ‘둘이 같이’(계약 2) ───────────────────────────
create or replace function public.set_salary_mode(p_mode public.salary_mode)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- 월급 계획은 늘 하나(ADR 0011). 옛 호출은 아무것도 하지 않음
  return;
end;
$$;

create or replace function public.apply_manage_style(p_space uuid, p_living boolean, p_saving boolean,
  p_mode public.salary_mode, p_manager uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.split_line l using public.salary_split s
    where s.id = l.split_id and s.space_id = p_space and l.kind = 'send';
  update public.couple_space set shared_living = p_living, shared_saving = p_saving,
    manager_user_id = null, manager_pending_partner = false
    where id = p_space;
end;
$$;

create or replace function public.request_mode_change(p_shared_living boolean, p_shared_saving boolean, p_manager text,
  p_phrase text default 's11f_combine')
returns text language plpgsql security definer set search_path = '' as $$
declare
  sp public.couple_space;
begin
  select s.* into sp from public.couple_space s join public.app_user u on u.space_id = s.id where u.id = auth.uid()
    for update of s;
  if sp.id is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  update public.mode_change_request set status = 'cancelled', answered_at = now()
    where space_id = sp.id and status = 'open';
  perform public.apply_manage_style(sp.id, p_shared_living, p_shared_saving, 'joint', null);
  return 'applied';
end;
$$;

create or replace function public.answer_mode_change(p_request uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
begin
  update public.mode_change_request set status = 'expired'
    where id = p_request and status = 'open' and public.is_space_member(space_id);
  return 'expired';
end;
$$;

create or replace function public.set_join_salary_mode(p_mode public.salary_mode)
returns void language plpgsql security definer set search_path = '' as $$
begin
  return;
end;
$$;

create or replace function public.claim_pending_manager(p_space uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.couple_space set manager_pending_partner = false, manager_user_id = null where id = p_space;
end;
$$;

create or replace function public.propose_split(p_name text, p_monthly_total bigint, p_rule text, p_share_mine bigint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'removed' using errcode = '22023';
end;
$$;

-- ─────────────────────────── 줄 고치기: 주인 규칙(계약 3) ───────────────────────────
create or replace function public.split_line_set(p_line uuid, p_amount bigint default null, p_name text default null,
  p_category text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.split_line;
  sp public.salary_split;
  nm text := nullif(btrim(p_name), '');
  old jsonb;
begin
  select * into l from public.split_line where id = p_line;
  if l.id is null then
    raise exception 'no_split' using errcode = '42501';
  end if;
  sp := public.split_editable(l.split_id);
  if l.kind = 'send' then
    raise exception 'send_locked' using errcode = '42501';
  end if;
  if not public.line_owner_ok(l.user_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_amount is not null and not public.split_amount_ok(p_amount) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if p_name is not null and (l.kind <> 'custom' or nm is null or char_length(nm) > 20) then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if nm is not null and nm is distinct from l.name and exists (
      select 1 from public.split_line where split_id = sp.id and kind = 'custom' and name = nm and id <> l.id) then
    raise exception 'duplicate_line' using errcode = '22023';
  end if;
  if p_category is not null and l.kind <> 'custom' then
    raise exception 'bad_category' using errcode = '22023';
  end if;
  if p_category is not null and p_category is distinct from l.category then
    update public.split_line set category = p_category where id = l.id;
    perform public.split_touch(sp.id);
  end if;
  if coalesce(p_amount, l.amount) = l.amount and coalesce(nm, l.name) is not distinct from l.name then
    return;
  end if;
  update public.split_line set amount = coalesce(p_amount, amount), name = coalesce(nm, name) where id = l.id;
  perform public.split_touch(sp.id);
  old := public.split_lines_json(sp.id, l.id, l.amount);
  perform public.log_split_changes(sp.id, old);
  if nm is not null and nm is distinct from l.name then
    perform public.log_partner_change(sp.space_id, 'split', sp.id, 'name:' || l.id, l.name, l.name, nm, true, '/salary?view=plan');
  end if;
  perform public.sync_checklist(sp.id);
end;
$$;

create or replace function public.split_line_add(p_split uuid, p_kind public.split_line_kind, p_amount bigint,
  p_name text default null, p_user uuid default null, p_sort integer default null, p_category text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split;
  nm text := nullif(btrim(p_name), '');
  who uuid;
  last integer;
  pos integer;
  old jsonb;
  nid uuid;
begin
  sp := public.split_editable(p_split);
  if p_kind in ('saving', 'send', 'fixed', 'living', 'shared_account') then
    raise exception 'bad_kind' using errcode = '22023';
  end if;
  if not public.split_amount_ok(p_amount) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if p_kind = 'custom' then
    if nm is null or char_length(nm) > 20 then
      raise exception 'bad_name' using errcode = '22023';
    end if;
    if (select count(*) from public.split_line where split_id = sp.id and kind = 'custom') >= 20 then
      raise exception 'too_many_custom' using errcode = '22023';
    end if;
    if exists (select 1 from public.split_line where split_id = sp.id and kind = 'custom' and name = nm) then
      raise exception 'duplicate_line' using errcode = '22023';
    end if;
    -- 누구 몫: null = 같이, 같은 공간 사람(나·상대)
    who := p_user;
    if who is not null and not exists (
        select 1 from public.app_user where id = who and space_id = sp.space_id and status = 'active') then
      raise exception 'bad_user' using errcode = '22023';
    end if;
  elsif p_kind = 'allowance' then
    who := coalesce(p_user, auth.uid());
    if not exists (select 1 from public.app_user where id = who and space_id = sp.space_id) then
      raise exception 'bad_user' using errcode = '22023';
    end if;
    if not public.line_owner_ok(who) then
      raise exception 'not_owner' using errcode = '42501';
    end if;
    if exists (select 1 from public.split_line where split_id = sp.id and kind = 'allowance' and user_id = who) then
      raise exception 'duplicate_line' using errcode = '22023';
    end if;
  end if;
  if p_category is not null and p_kind <> 'custom' then
    raise exception 'bad_category' using errcode = '22023';
  end if;
  old := public.split_lines_json(sp.id);
  select coalesce(max(sort), -1) into last from public.split_line where split_id = sp.id;
  pos := case when p_sort is null then last + 1 else greatest(0, least(p_sort, last + 1)) end;
  update public.split_line set sort = sort + 1 where split_id = sp.id and sort >= pos;
  insert into public.split_line (split_id, space_id, kind, user_id, name, amount, sort, category)
    values (sp.id, sp.space_id, p_kind, who, case when p_kind = 'custom' then nm end, p_amount, pos, p_category)
    returning id into nid;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
  return nid;
end;
$$;

create or replace function public.split_line_delete(p_line uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.split_line;
  sp public.salary_split;
  old jsonb;
begin
  select * into l from public.split_line where id = p_line;
  if l.id is null then
    raise exception 'no_split' using errcode = '42501';
  end if;
  sp := public.split_editable(l.split_id);
  if l.kind = 'send' then
    raise exception 'send_locked' using errcode = '42501';
  end if;
  if not public.line_owner_ok(l.user_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if l.kind = 'saving' then
    perform public.saving_item_stop(l.goal_id);
    perform public.split_touch(sp.id);
    return;
  end if;
  if l.kind = 'allowance' then
    raise exception 'keep_allowance' using errcode = '22023';
  end if;
  old := public.split_lines_json(sp.id);
  delete from public.split_line where id = l.id;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
end;
$$;

create or replace function public.split_lines_configure(p_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  it jsonb;
  l public.split_line;
  sp public.salary_split;
  splits uuid[] := '{}';
  d integer;
  s uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 60 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into l from public.split_line where id = (it->>'id')::uuid for update;
    if l.id is null then
      raise exception 'no_split' using errcode = '42501';
    end if;
    sp := public.split_editable(l.split_id);
    if not public.line_owner_ok(l.user_id) then
      raise exception 'not_owner' using errcode = '42501';
    end if;
    if it ? 'auto_day' and jsonb_typeof(it->'auto_day') <> 'null' then
      d := (it->>'auto_day')::int;
      if d < 1 or d > 31 then
        raise exception 'bad_day' using errcode = '22023';
      end if;
    end if;
    update public.split_line set
      in_checklist = case when it ? 'in_checklist' then (it->>'in_checklist')::boolean else in_checklist end,
      auto_pay = case when it ? 'auto_pay' then (it->>'auto_pay')::boolean else auto_pay end,
      auto_day = case when it ? 'auto_day' then (it->>'auto_day')::smallint else auto_day end
      where id = l.id;
    if not (sp.id = any (splits)) then
      splits := splits || sp.id;
    end if;
  end loop;
  foreach s in array splits loop
    perform public.split_touch(s);
    perform public.sync_checklist(s);
  end loop;
end;
$$;

-- 지출 줄 누구 몫 바꾸기(저금은 goal.owner_user_id): 같이 줄은 누구나, 주인 있는 줄은 주인만
create function public.split_line_set_owner(p_line uuid, p_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.split_line;
  sp public.salary_split;
begin
  select * into l from public.split_line where id = p_line for update;
  if l.id is null then
    raise exception 'no_split' using errcode = '42501';
  end if;
  sp := public.split_editable(l.split_id);
  if l.kind <> 'custom' then
    raise exception 'bad_kind' using errcode = '22023';
  end if;
  if not public.line_owner_ok(l.user_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_owner is not null and not exists (
      select 1 from public.app_user where id = p_owner and space_id = sp.space_id and status = 'active') then
    raise exception 'bad_user' using errcode = '22023';
  end if;
  if p_owner is not distinct from l.user_id then
    return;
  end if;
  update public.split_line set user_id = p_owner where id = l.id;
  update public.pay_check_line set user_id = p_owner where split_line_id = l.id and state = 'wait';
  perform public.split_touch(sp.id);
end;
$$;
revoke all on function public.split_line_set_owner(uuid, uuid) from public, anon;
grant execute on function public.split_line_set_owner(uuid, uuid) to authenticated;

-- 계약 8: 각자 계획(p_owner) 없음. 주인 있는 줄(남의 것)은 금액·누구 몫이 그대로일 때만 저장
create or replace function public.save_split(p_lines jsonb, p_owner uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  split uuid;
  l jsonb;
  i integer := 0;
  customs integer := 0;
  old_customs integer := 0;
  k public.split_line_kind;
  old_lines jsonb;
  old_set jsonb := '[]'::jsonb;
  g uuid;
  u uuid;
  nm text;
  prev jsonb;
  f record;
  after_amount bigint;
  keep jsonb := '[]'::jsonb;
begin
  if sid is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if (select couple_state from public.couple_space where id = sid) = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if p_owner is not null then
    raise exception 'joint_split_has_no_owner' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 60 then
    raise exception 'bad_lines' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) x where x->>'kind' in ('send', 'shared_account')) then
    raise exception 'send_locked' using errcode = '42501';
  end if;

  select id into split from public.salary_split where space_id = sid and owner_user_id is null;
  if split is not null then
    -- 남의 몫 줄: 같은 줄(용돈 = 사람, 저금 = 저금, 지출 = 이름)의 금액이 그대로여야 함
    for f in
      select o.kind, o.goal_id, o.user_id, o.name, o.amount, o.in_checklist, o.auto_pay, o.auto_day, o.category
      from public.split_line o
      where o.split_id = split and o.user_id is not null and o.user_id <> uid and o.kind <> 'send'
    loop
      select sum((x->>'amount')::bigint) into after_amount from jsonb_array_elements(p_lines) x
        where x->>'kind' = f.kind::text
          and case f.kind
            when 'allowance' then (x->>'user_id')::uuid = f.user_id
            when 'saving' then (x->>'goal_id')::uuid = f.goal_id
            else btrim(x->>'name') = f.name and coalesce((x->>'user_id')::uuid, f.user_id) = f.user_id end;
      if after_amount is null then
        -- 빠진 남의 몫 줄은 지우지 않고 그대로 남김
        keep := keep || jsonb_build_array(to_jsonb(f));
      elsif after_amount <> f.amount then
        raise exception 'not_owner' using errcode = '42501';
      end if;
    end loop;
    select jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name, 'amount', amount))
             filter (where kind <> 'send'),
           coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name,
             'in_checklist', in_checklist, 'auto_pay', auto_pay, 'auto_day', auto_day, 'category', category)), '[]'::jsonb)
      into old_lines, old_set from public.split_line where split_id = split;
    update public.salary_split set updated_by = uid, updated_at = now(), version = version + 1 where id = split;
    select count(*) into old_customs from public.split_line where split_id = split and kind = 'custom';
    delete from public.split_line where split_id = split;
  else
    insert into public.salary_split (space_id, owner_user_id, updated_by) values (sid, null, uid) returning id into split;
  end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    k := (l->>'kind')::public.split_line_kind;
    if k = 'saving' and not exists (
        select 1 from public.goal g0
        where g0.id = (l->>'goal_id')::uuid and g0.space_id = sid and g0.deleted_at is null) then
      raise exception 'bad_goal' using errcode = '22023';
    end if;
    if k in ('allowance', 'custom') and (l->>'user_id') is not null and not exists (
        select 1 from public.app_user where id = (l->>'user_id')::uuid and space_id = sid) then
      raise exception 'bad_user' using errcode = '22023';
    end if;
    if k = 'custom' then
      customs := customs + 1;
      if customs > greatest(20, old_customs) then
        raise exception 'too_many_custom' using errcode = '22023';
      end if;
    end if;
    g := case when k = 'saving' then (l->>'goal_id')::uuid end;
    nm := case when k = 'custom' then btrim(l->>'name') end;
    u := case
      when k = 'allowance' then coalesce((l->>'user_id')::uuid, uid)
      when k = 'custom' and l ? 'user_id' then (l->>'user_id')::uuid
      when k = 'custom' then (select (x->>'user_id')::uuid from jsonb_array_elements(old_set) x
                              where x->>'kind' = 'custom' and x->>'name' = nm limit 1)
    end;
    select x into prev from jsonb_array_elements(old_set) x
      where x->>'kind' = k::text and (x->>'goal_id')::uuid is not distinct from g
        and (k = 'saving' or (x->>'user_id')::uuid is not distinct from u) and (x->>'name') is not distinct from nm
      limit 1;
    if (l->>'category') is not null and k not in ('custom', 'living') then
      raise exception 'bad_category' using errcode = '22023';
    end if;
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, auto_pay, auto_day, category)
    values (
      split, sid, k, g, u, nm, (l->>'amount')::bigint, i,
      coalesce((l->>'in_checklist')::boolean, (prev->>'in_checklist')::boolean),
      coalesce((l->>'auto_pay')::boolean, (prev->>'auto_pay')::boolean),
      case when l ? 'auto_day' then (l->>'auto_day')::smallint else (prev->>'auto_day')::smallint end,
      case when l ? 'category' then l->>'category' else prev->>'category' end
    );
    prev := null;
    i := i + 1;
  end loop;
  insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                 in_checklist, auto_pay, auto_day, category)
    select split, sid, (x->>'kind')::public.split_line_kind, (x->>'goal_id')::uuid, (x->>'user_id')::uuid, x->>'name',
      (x->>'amount')::bigint, i + (row_number() over () - 1)::int, (x->>'in_checklist')::boolean,
      (x->>'auto_pay')::boolean, (x->>'auto_day')::smallint, x->>'category'
    from jsonb_array_elements(keep) x;
  if old_lines is not null then
    perform public.log_split_changes(split, old_lines);
  end if;
  perform public.sync_checklist(split);
  return split;
end;
$$;

-- 계약 8: 누구 몫(null = 같이). 옛 5개 인자 함수는 지움(같은 이름 호출이 겹치지 않게)
drop function public.add_saving_item(text, bigint, bigint, date, bigint);
create function public.add_saving_item(
  p_name text, p_monthly bigint, p_target bigint default null, p_deadline date default null, p_start bigint default 0,
  p_owner uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sp public.couple_space;
  split uuid;
  gid uuid;
  nm text := btrim(coalesce(p_name, ''));
  st bigint := coalesce(p_start, 0);
begin
  select c.* into sp from public.couple_space c
    join public.app_user u on u.space_id = c.id where u.id = uid;
  if sp.id is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if sp.couple_state = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if char_length(nm) < 1 or char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if p_monthly is null or p_monthly < 0 or p_monthly > 99999999999 or p_monthly % 10000 <> 0 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if p_target is not null and (p_target < 1 or p_target > 99999999999) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if st < 0 or st > 99999999999 or (p_target is not null and st >= p_target) then
    raise exception 'bad_start' using errcode = '22023';
  end if;
  if p_deadline is not null and (p_target is null
      or p_deadline < date_trunc('month', public.kst_today())::date) then
    raise exception 'bad_deadline' using errcode = '22023';
  end if;
  if p_owner is not null and not exists (
      select 1 from public.app_user where id = p_owner and space_id = sp.id and status = 'active') then
    raise exception 'bad_owner' using errcode = '22023';
  end if;
  select id into split from public.salary_split where space_id = sp.id and owner_user_id is null;
  if split is null then
    raise exception 'no_split' using errcode = '22023';
  end if;
  insert into public.goal (space_id, template, name, kind, priority, target_amount, deadline, owner_user_id, created_by, start_saved)
    values (sp.id, 'custom', nm, 'once',
      coalesce((select max(priority) + 1 from public.goal where space_id = sp.id), 1),
      p_target, case when p_deadline is null then null else date_trunc('month', p_deadline)::date end, p_owner, uid, st)
    returning id into gid;
  if p_monthly > 0 then
    update public.split_line set amount = p_monthly where split_id = split and goal_id = gid;
    perform public.sync_checklist(split);
  end if;
  return gid;
end;
$$;
revoke all on function public.add_saving_item(text, bigint, bigint, date, bigint, uuid) from public, anon;
grant execute on function public.add_saving_item(text, bigint, bigint, date, bigint, uuid) to authenticated;

-- ─────────────────────────── P-09(계약 6) ───────────────────────────
create or replace function public.join_saving_target(p_user uuid)
returns table (bundle_id uuid, goal_id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select null::uuid, g.id, g.name
  from public.app_user u
  join public.couple_space s on s.id = u.space_id and s.deleted_at is null and s.couple_state = 'connected'
  join public.goal g on g.space_id = s.id
  where u.id = p_user and u.status = 'active'
    and g.owner_user_id is null and g.created_by is distinct from p_user
    and g.deleted_at is null and g.closed_at is null and g.status in ('active', 'delayed')
  order by g.created_at limit 1;
$$;

create or replace function public.join_saving_start(p_amount bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  gid uuid;
  nm text;
  me_name text := (select nickname from public.app_user where id = auth.uid());
begin
  if p_amount is null or p_amount < 1 or p_amount > 99999999999 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  select t.goal_id, t.name into gid, nm from public.join_saving_target(uid) t limit 1;
  if gid is null then
    raise exception 'no_offer' using errcode = '22023';
  end if;
  insert into public.goal_move (space_id, goal_id, kind, amount, created_by, reason_code, reason)
    values (sid, gid, 'in', p_amount, uid, 'custom', '합류할 때 모은 금액'); -- [확인 필요] 18 P-09 v3
  perform public.notify(o.id, sid, 'bundle_changed',
      coalesce(me_name || '님이', '파트너가') || ' ‘' || nm || '’에 모은 금액을 더했어요', null, -- [확인 필요] 14 v3
      '/salary/items/' || gid, 'piggy-bank', uid, 'join_saving:' || gid || ':' || uid)
    from public.app_user o where o.space_id = sid and o.status = 'active' and o.id <> uid;
  perform public.saving_after_change(gid);
  return jsonb_build_object('bundle_id', null, 'goal_id', gid);
end;
$$;

-- ─────────────────────────── 연결 해제(계약 5) ───────────────────────────
create or replace function public.move_owned_rows(p_from uuid, p_user uuid, p_to uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  goals uuid[];
  js uuid;
  ns uuid;
  c record;
  nc uuid;
begin
  -- 내 명의 자산·부채(이력 함께), 내 수입 기록, 내 월급 변경
  update public.asset_history h set space_id = p_to
    from public.asset a where a.id = h.asset_id and a.space_id = p_from and a.owner = 'person' and a.owner_user_id = p_user;
  update public.asset set space_id = p_to, goal_id = null
    where space_id = p_from and owner = 'person' and owner_user_id = p_user;
  update public.money_in set space_id = p_to where space_id = p_from and owner_user_id = p_user;
  update public.salary_change set space_id = p_to where space_id = p_from and user_id = p_user;

  -- 주인이 나인 저금과 모은 내역·쓸 곳 메모
  select coalesce(array_agg(id), '{}') into goals from public.goal
    where space_id = p_from and owner_user_id = p_user;
  update public.goal set bundle_id = null, space_id = p_to where id = any (goals);
  update public.goal_move set space_id = p_to where goal_id = any (goals);
  update public.saving_note set space_id = p_to where goal_id = any (goals);

  -- 혼자 월급 계획: 내 용돈 + 주인이 나인 줄(설정 그대로)
  select id into js from public.salary_split where space_id = p_from and owner_user_id is null;
  insert into public.salary_split (space_id, owner_user_id, updated_by) values (p_to, null, p_user) returning id into ns;
  if js is not null then
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, auto_pay, auto_day, category)
      select ns, p_to, l.kind, l.goal_id, l.user_id, l.name, l.amount,
        (row_number() over (order by l.sort) - 1)::int, l.in_checklist, l.auto_pay, l.auto_day, l.category
      from public.split_line l
      where l.split_id = js and l.user_id = p_user and l.kind in ('allowance', 'custom', 'saving')
        and (l.kind <> 'saving' or l.goal_id = any (goals));
  end if;

  -- 확인 기록(내 저금 줄·내 줄): 확인 목록을 새 공간에 복사해 옮김(모은 금액 유실 없음)
  for c in
    select distinct cl.* from public.pay_checklist cl
    join public.pay_check_line x on x.checklist_id = cl.id
    where cl.space_id = p_from and (x.goal_id = any (goals) or x.user_id = p_user)
    order by cl.cycle_start
  loop
    insert into public.pay_checklist (space_id, split_id, owner_user_id, cycle_start, cycle_end, label, state,
                                      confirmed_at, confirmed_by, auto_income_at)
      values (p_to, ns, null, c.cycle_start, c.cycle_end, c.label, c.state, c.confirmed_at, c.confirmed_by, c.auto_income_at)
      on conflict do nothing
      returning id into nc;
    if nc is null then
      select id into nc from public.pay_checklist where space_id = p_to and owner_user_id is null and cycle_start = c.cycle_start;
    end if;
    update public.pay_check_line set checklist_id = nc, space_id = p_to,
        split_line_id = (select n.id from public.split_line n join public.split_line o on o.id = pay_check_line.split_line_id
                         where n.split_id = ns and n.kind = o.kind and n.goal_id is not distinct from o.goal_id
                           and n.user_id is not distinct from o.user_id and n.name is not distinct from o.name limit 1)
      where checklist_id = c.id and (goal_id = any (goals) or user_id = p_user);
    nc := null;
  end loop;
end;
$$;

-- ─────────────────────────── 데이터 바꾸기(계약 1) ───────────────────────────
-- 각자 → 하나로(옛 set_salary_mode joint 분기, 부르는 사람 대신 공간을 만든 사람이 먼저)
create function public.joint_merge_space(p_space uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  first_user uuid := (select created_by from public.couple_space where id = p_space);
  joint_id uuid;
  l record;
  n integer := 0;
begin
  if not exists (select 1 from public.salary_split where space_id = p_space and owner_user_id is not null) then
    return;
  end if;
  select id into joint_id from public.salary_split where space_id = p_space and owner_user_id is null;
  if joint_id is null then
    insert into public.salary_split (space_id, owner_user_id, updated_by) values (p_space, null, first_user)
      returning id into joint_id;
  else
    select coalesce(max(sort) + 1, 0) into n from public.split_line where split_id = joint_id;
  end if;
  -- 저금: 같은 항목은 합침, 만든 순서
  for l in
    select x.goal_id, sum(x.amount)::bigint as amount,
      bool_or(x.in_checklist) as in_checklist, bool_or(x.auto_pay) as auto_pay, min(x.auto_day) as auto_day
    from public.split_line x join public.salary_split s on s.id = x.split_id
    join public.goal g on g.id = x.goal_id
    where s.space_id = p_space and s.owner_user_id is not null and x.kind = 'saving'
      and not exists (select 1 from public.split_line j where j.split_id = joint_id and j.goal_id = x.goal_id)
    group by x.goal_id, g.priority, g.created_at
    order by g.priority, g.created_at
  loop
    insert into public.split_line (split_id, space_id, kind, goal_id, amount, sort, in_checklist, auto_pay, auto_day)
      values (joint_id, p_space, 'saving', l.goal_id, l.amount, n, l.in_checklist, l.auto_pay, l.auto_day);
    n := n + 1;
  end loop;
  -- 용돈: 사람마다 1줄
  for l in
    select distinct on (x.user_id) x.user_id, x.amount, x.in_checklist, x.auto_pay, x.auto_day
    from public.split_line x join public.salary_split s on s.id = x.split_id
    where s.space_id = p_space and s.owner_user_id is not null and x.kind = 'allowance' and x.user_id is not null
      and not exists (select 1 from public.split_line j where j.split_id = joint_id and j.kind = 'allowance'
                      and j.user_id = x.user_id)
    order by x.user_id, x.sort
  loop
    insert into public.split_line (split_id, space_id, kind, user_id, amount, sort, in_checklist, auto_pay, auto_day)
      values (joint_id, p_space, 'allowance', l.user_id, l.amount, n, l.in_checklist, l.auto_pay, l.auto_day);
    n := n + 1;
  end loop;
  -- 직접 추가 줄: 같은 이름은 금액을 더해 한 줄(만든 사람 것 먼저), 묶음·설정은 처음 것
  for l in
    select x.name, sum(x.amount)::bigint as amount,
      (array_agg(x.category order by (s.owner_user_id = first_user) desc, x.sort) filter (where x.category is not null))[1] as category,
      (array_agg(x.in_checklist order by (s.owner_user_id = first_user) desc, x.sort))[1] as in_checklist,
      (array_agg(x.auto_pay order by (s.owner_user_id = first_user) desc, x.sort))[1] as auto_pay,
      (array_agg(x.auto_day order by (s.owner_user_id = first_user) desc, x.sort))[1] as auto_day,
      min((case when s.owner_user_id = first_user then 0 else 1 end) * 100000 + x.sort) as first_at
    from public.split_line x join public.salary_split s on s.id = x.split_id
    where s.space_id = p_space and s.owner_user_id is not null and x.kind = 'custom'
    group by x.name
    order by first_at, x.name
  loop
    if exists (select 1 from public.split_line where split_id = joint_id and kind = 'custom' and name = l.name) then
      update public.split_line set amount = amount + l.amount where split_id = joint_id and kind = 'custom' and name = l.name;
    else
      insert into public.split_line (split_id, space_id, kind, name, amount, sort, category, in_checklist, auto_pay, auto_day)
        values (joint_id, p_space, 'custom', l.name, l.amount, n, l.category, l.in_checklist, l.auto_pay, l.auto_day);
      n := n + 1;
    end if;
  end loop;
  delete from public.salary_split where space_id = p_space and owner_user_id is not null;
end;
$$;
revoke all on function public.joint_merge_space(uuid) from public, anon, authenticated;

-- 계약 1을 함수로(pgTAP 리허설에서도 부름). 여러 번 불러도 같은 결과
create function public.joint_only_convert()
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  nm text;
  tgt uuid;
begin
  -- 열린 요청·제안 닫기
  update public.mode_change_request set status = 'cancelled', answered_at = now() where status = 'open';
  update public.shared_account set status = 'expired' where status = 'proposed';
  update public.app_user set send_intent_space = null where send_intent_space is not null;

  -- 같이 쓰는 통장 줄 → ‘생활비’ 묶음 일반 지출 줄(같은 계획에 같은 이름이 있으면 금액을 더함)
  for r in
    select l.id, l.split_id, l.amount, coalesce(nullif(btrim(a.name), ''), '같이 쓰는 통장') as nm
    from public.split_line l left join public.shared_account a on a.id = l.shared_account_id
    where l.kind = 'shared_account'
    order by l.split_id, l.sort
  loop
    nm := left(r.nm, 20);
    select id into tgt from public.split_line where split_id = r.split_id and kind = 'custom' and name = nm;
    if tgt is not null then
      update public.split_line set amount = amount + r.amount where id = tgt;
      update public.pay_check_line set split_line_id = tgt where split_line_id = r.id;
      delete from public.split_line where id = r.id;
    else
      update public.split_line set kind = 'custom', name = nm, category = 'living', shared_account_id = null where id = r.id;
    end if;
    tgt := null;
  end loop;
  update public.pay_check_line x set kind = 'custom', name = coalesce(x.name, left(coalesce(nullif(btrim(a.name), ''), '같이 쓰는 통장'), 20))
    from public.split_line l left join public.shared_account a on a.id = l.shared_account_id
    where x.kind = 'shared_account' and l.id = x.split_line_id;
  update public.pay_check_line set kind = 'custom', name = coalesce(name, '같이 쓰는 통장') where kind = 'shared_account';

  -- 보내기 줄 지움(확인 기록은 남김)
  delete from public.split_line where kind = 'send';

  -- 같이 모으기 묶음 풀기: 묶음 쓸 곳 메모는 묶음의 첫 저금으로
  update public.saving_note n set goal_id = (
      select g.id from public.goal g where g.bundle_id = n.bundle_id order by g.created_at limit 1),
    bundle_id = null
    where n.bundle_id is not null
      and exists (select 1 from public.goal g where g.bundle_id = n.bundle_id);
  update public.goal set bundle_id = null where bundle_id is not null;
  update public.saving_bundle set status = 'closed' where status <> 'closed';

  -- 각자 공간 합치기
  for r in select id from public.couple_space where salary_mode = 'separate' loop
    perform public.joint_merge_space(r.id);
  end loop;
  update public.couple_space set salary_mode = 'joint' where salary_mode <> 'joint';
  update public.couple_space set manager_user_id = null, manager_pending_partner = false
    where manager_user_id is not null or manager_pending_partner;
  update public.app_user set plan_share = 'all' where plan_share <> 'all';

  -- 줄 주인: 저금 줄은 저금 주인
  update public.split_line l set user_id = g.owner_user_id
    from public.goal g where g.id = l.goal_id and l.kind = 'saving' and l.user_id is distinct from g.owner_user_id;
  update public.pay_check_line x set user_id = g.owner_user_id
    from public.goal g where g.id = x.goal_id and x.kind = 'saving' and x.state = 'wait'
      and x.user_id is distinct from g.owner_user_id;
end;
$$;
revoke all on function public.joint_only_convert() from public, anon, authenticated;
select public.joint_only_convert();

alter table public.couple_space add constraint couple_space_joint_only check (salary_mode = 'joint') not valid;
alter table public.couple_space validate constraint couple_space_joint_only;

-- ─────────────────────────── 합류 완료: 늘 공동 계획에 더함 ───────────────────────────
-- 넘긴 줄은 같은 줄(용돈 = 사람, 저금 = 저금, 지출 = 이름)을 덮거나 더하고, 넘기지 않은 줄은 그대로(합류한 사람이 지우지 않음)
create or replace function public.complete_join(p_lines jsonb default null, p_version integer default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := public.joining_space();
  v integer;
  merged jsonb := '[]'::jsonb;
  x jsonb;
  y jsonb;
  k text;
  idx integer;
  found_at integer;
begin
  select version into v from public.salary_split where space_id = sid and owner_user_id is null;
  perform public._accept_join(sid);
  perform public.claim_pending_manager(sid, uid);
  if p_lines is not null then
    if p_version is not null and v is distinct from p_version then
      raise exception 'split_changed' using errcode = 'P0001';
    end if;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'goal_id', l.goal_id, 'user_id', l.user_id,
             'name', l.name, 'amount', l.amount, 'category', l.category, 'in_checklist', l.in_checklist,
             'auto_pay', l.auto_pay, 'auto_day', l.auto_day)) order by l.sort), '[]'::jsonb)
      into merged
      from public.split_line l join public.salary_split s on s.id = l.split_id
      where s.space_id = sid and s.owner_user_id is null and l.kind not in ('send', 'shared_account');
    for x in select * from jsonb_array_elements(p_lines) loop
      k := x->>'kind';
      if k = 'allowance' and not (x ? 'user_id') then
        x := x || jsonb_build_object('user_id', uid);
      end if;
      found_at := null;
      idx := 0;
      for y in select * from jsonb_array_elements(merged) loop
        if y->>'kind' = k and ((k = 'allowance' and y->>'user_id' = x->>'user_id')
            or (k = 'saving' and y->>'goal_id' = x->>'goal_id')
            or (k not in ('allowance', 'saving') and y->>'name' = btrim(x->>'name'))) then
          found_at := idx;
          exit;
        end if;
        idx := idx + 1;
      end loop;
      if found_at is null then
        merged := merged || jsonb_build_array(x);
      else
        merged := jsonb_set(merged, array[found_at::text], (merged->found_at) || x);
      end if;
    end loop;
    perform public.save_split(merged, null);
    perform public.start_checklist(null);
  end if;
  update public.couple_space set couple_state = 'connected' where id = sid and couple_state = 'not_joined';
  update public.invite set used_at = coalesce(used_at, now()) where space_id = sid and used_by = uid;
  update public.app_user
    set onboarding_step = case when p_lines is null then 'P-WAIT' else 'P-06' end,
        onboarding_done_at = coalesce(onboarding_done_at, now())
    where id = uid;
  update public.asset set owner_user_id = uid
    where space_id = sid and owner = 'person' and owner_user_id is null and created_by <> uid;
end;
$$;
