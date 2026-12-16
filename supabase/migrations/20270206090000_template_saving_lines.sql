-- 2026-12-16 사용자 결정 “모든 템플릿에서 바뀌면 안 되지. 템플릿별로 다르게 지정할 수 있게 하려고
-- 템플릿을 여러 개 생성할 수가 있는 건데”: 저축·투자 줄을 템플릿마다 따로 둔다.
--
-- 그 전까지는 `goal_lines_sync`가 공간의 모든 월급 계획(= 템플릿 5벌)에 같은 저축·투자 줄을 넣었다.
-- `add_saving_item`은 그중 활성 템플릿에만 매달 금액을 넣어서, 나머지 템플릿에는 같은 항목이
-- **0원 줄**로 남았다(0원 줄은 확인 목록에 생기지 않아 아무 일도 하지 않는다). 그래서 금액은
-- 템플릿마다 달랐지만 ‘이 템플릿에는 이 항목을 아예 넣지 않는다’를 정할 수 없었다.
--
-- 나누는 기준(2026-12-16):
--   저축·투자 **항목**(goal)  = 공간 전체 하나. 모은 금액·목표 금액·기한·그만 모으기는 항목의 것이다(W-10).
--   저축·투자 **줄**(split_line) = 템플릿마다 따로. 이 템플릿에서 매달 얼마를 모을지, 또는 아예 없음.
-- 그래서 W-01에서 저축·투자 줄을 빼는 것은 ‘그만 모으기’가 아니라 **이 템플릿에서만 빼기**다.
--
-- 표시는 이미 split id로 키를 잡고 있는 `goal.freed_lines`에 더한다(새 테이블 없음):
--   '<split_id>'      → 그 템플릿에서 뺄 때의 금액(되넣을 때 그대로 되살림, 예전부터 있던 키)
--   'sort:<split_id>' → 그 템플릿에서 뺄 때의 자리(예전부터 있던 키)
--   'off:<split_id>'  → **이 템플릿에서는 빼 둠**(새 키). goal_lines_sync가 그 템플릿에는 줄을 넣지 않는다.

-- 1) goal_lines_sync: ‘빼 둠’ 표시가 있는 템플릿에는 줄을 넣지 않는다(20270117090000 몸통 + off 검사)
create or replace function public.goal_lines_sync(p_goal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.goal;
  s record;
  last smallint;
  pos smallint;
  want boolean;
  has boolean;
  amt bigint;
  was smallint;
  freed jsonb;
begin
  select * into g from public.goal where id = p_goal;
  if g.id is null then
    return;
  end if;
  freed := coalesce(g.freed_lines, '{}'::jsonb);
  for s in select * from public.salary_split where space_id = g.space_id loop
    want := g.deleted_at is null and g.closed_at is null and g.status in ('active', 'delayed', 'achieved')
      and s.owner_user_id is null
      -- 2026-12-16: 이 템플릿에서는 빼 둔 항목(템플릿마다 따로)
      and not coalesce((freed ->> ('off:' || s.id::text))::boolean, false);
    has := exists (select 1 from public.split_line where split_id = s.id and goal_id = g.id);
    if want and not has then
      select coalesce(max(sort), -1) into last from public.split_line where split_id = s.id and kind = 'saving';
      -- 원래 자리(빼기 전)가 있으면 그 자리, 없거나 저금 묶음 밖이면 저금 묶음 맨 아래
      pos := least(coalesce((freed ->> ('sort:' || s.id::text))::smallint, last + 1), last + 1);
      update public.split_line set sort = sort + 1 where split_id = s.id and sort >= pos;
      insert into public.split_line (split_id, space_id, kind, goal_id, amount, sort)
        values (s.id, g.space_id, 'saving', g.id, coalesce((freed ->> s.id::text)::bigint, 0), pos);
      freed := freed - s.id::text - ('sort:' || s.id::text);
      perform public.sync_checklist(s.id);
    elsif not want and has then
      select coalesce(sum(amount), 0), min(sort) into amt, was from public.split_line where split_id = s.id and goal_id = g.id;
      if amt > 0 then
        freed := freed || jsonb_build_object(s.id::text, amt);
      end if;
      freed := freed || jsonb_build_object('sort:' || s.id::text, was);
      delete from public.split_line where split_id = s.id and goal_id = g.id;
      perform public.sync_checklist(s.id);
    end if;
    -- 저금 줄이 있는(또는 방금 빠진) 월급 계획에 변경 신호(S5-04)
    if want <> has then
      update public.salary_split set updated_by = coalesce(auth.uid(), updated_by), updated_at = now(),
        version = version + 1 where id = s.id;
    elsif want then
      update public.salary_split set version = version + 1 where id = s.id;
    end if;
  end loop;
  if freed is distinct from coalesce(g.freed_lines, '{}'::jsonb) then
    update public.goal set freed_lines = freed where id = g.id;
  end if;
end;
$function$;

-- 2) 새 저축·투자 항목은 **만든 템플릿에만** 줄이 생긴다.
-- p_split = 지금 고치고 있는 템플릿(없으면 예전처럼 이번 달 쓰는 템플릿). 나머지 템플릿에는 ‘빼 둠’ 표시를 미리 넣어 둔다.
drop function if exists public.add_saving_item(text, bigint, bigint, date, bigint, uuid, text);
create or replace function public.add_saving_item(
  p_name text, p_monthly bigint, p_target bigint default null, p_deadline date default null, p_start bigint default 0,
  p_owner uuid default null, p_memo text default null, p_split uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sp public.couple_space;
  split uuid;
  gid uuid;
  nm text := btrim(coalesce(p_name, ''));
  mm text := nullif(btrim(p_memo), '');
  st bigint := coalesce(p_start, 0);
  off jsonb := '{}'::jsonb;
  s record;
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
  if mm is not null and char_length(mm) > 40 then
    raise exception 'bad_memo' using errcode = '22023';
  end if;
  -- 2026-12-07 사용자 결정: 매달 모을 금액 0원 불가(0원 줄은 확인 목록에 생기지도 않음)
  if p_monthly is null or p_monthly <= 0 or p_monthly > 99999999999 or p_monthly % 10000 <> 0 then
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
  if p_split is not null then
    -- 고치고 있는 템플릿(남의 공간·해제 대기면 split_editable이 막는다)
    split := (public.split_editable(p_split)).id;
  else
    select id into split from public.salary_split where space_id = sp.id and owner_user_id is null and is_active;
  end if;
  if split is null then
    raise exception 'no_split' using errcode = '22023';
  end if;
  -- 2026-12-16: 이 항목은 만든 템플릿에만 넣는다. 나머지 템플릿은 ‘빼 둠’으로 시작
  for s in select id from public.salary_split
    where space_id = sp.id and owner_user_id is null and id <> split loop
    off := off || jsonb_build_object('off:' || s.id::text, true);
  end loop;
  insert into public.goal (space_id, template, name, kind, priority, target_amount, deadline, owner_user_id, created_by, start_saved, memo, freed_lines)
    values (sp.id, 'custom', nm, 'once',
      coalesce((select max(priority) + 1 from public.goal where space_id = sp.id), 1),
      p_target, case when p_deadline is null then null else date_trunc('month', p_deadline)::date end, p_owner, uid, st, mm, off)
    returning id into gid;
  update public.split_line set amount = p_monthly where split_id = split and goal_id = gid;
  perform public.sync_checklist(split);
  return gid;
end;
$$;
revoke all on function public.add_saving_item(text, bigint, bigint, date, bigint, uuid, text, uuid) from public, anon;
grant execute on function public.add_saving_item(text, bigint, bigint, date, bigint, uuid, text, uuid) to authenticated;

-- 3) 이 템플릿에서만 빼기 / 되넣기(‘그만 모으기’와 다르다: 항목은 그대로 살아 있고 다른 템플릿에도 남는다)
create or replace function public.split_saving_off(p_line uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  l public.split_line;
  sp public.salary_split;
  old jsonb;
begin
  select * into l from public.split_line where id = p_line;
  if l.id is null or l.kind <> 'saving' then
    raise exception 'no_split' using errcode = '42501';
  end if;
  sp := public.split_editable(l.split_id);
  if not public.line_owner_ok(l.user_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  old := public.split_lines_json(sp.id);
  update public.goal set freed_lines = coalesce(freed_lines, '{}'::jsonb)
      || jsonb_build_object('off:' || sp.id::text, true, 'sort:' || sp.id::text, l.sort)
      || case when l.amount > 0 then jsonb_build_object(sp.id::text, l.amount) else '{}'::jsonb end
    where id = l.goal_id;
  delete from public.split_line where id = l.id;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
end;
$$;
revoke all on function public.split_saving_off(uuid) from public, anon;
grant execute on function public.split_saving_off(uuid) to authenticated;

-- 이 템플릿에 저축·투자 항목을 (다시) 넣기. 새 줄 id
create or replace function public.split_saving_on(p_split uuid, p_goal uuid, p_amount bigint)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  g public.goal;
  lid uuid;
  old jsonb;
begin
  select * into g from public.goal where id = p_goal;
  if g.id is null or g.space_id <> sp.space_id or g.deleted_at is not null or g.closed_at is not null then
    raise exception 'bad_goal' using errcode = '22023';
  end if;
  if not public.line_owner_ok(g.owner_user_id) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if not public.split_amount_ok(p_amount) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if exists (select 1 from public.split_line where split_id = sp.id and goal_id = g.id) then
    raise exception 'duplicate_line' using errcode = '22023';
  end if;
  old := public.split_lines_json(sp.id);
  update public.goal set freed_lines = coalesce(freed_lines, '{}'::jsonb) - ('off:' || sp.id::text) where id = g.id;
  -- 표시를 지우면 goal_lines_sync가 기억해 둔 자리에 줄을 되살린다
  perform public.goal_lines_sync(g.id);
  select id into lid from public.split_line where split_id = sp.id and goal_id = g.id;
  if lid is null then
    raise exception 'bad_goal' using errcode = '22023';
  end if;
  update public.split_line set amount = p_amount where id = lid;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
  return lid;
end;
$$;
revoke all on function public.split_saving_on(uuid, uuid, bigint) from public, anon;
grant execute on function public.split_saving_on(uuid, uuid, bigint) to authenticated;

-- 4) 이미 있던 0원 저축·투자 줄 정리: 활성 템플릿이 아닌 곳의 0원 줄은 ‘빼 둠’으로 바꾼다.
-- (0원 줄은 확인 목록에 생기지 않아 아무 일도 하지 않았고, 새 기준에서는 ‘이 템플릿에 없음’이 맞다)
do $$
declare
  r record;
begin
  for r in
    select l.id, l.split_id, l.goal_id, l.sort
    from public.split_line l
    join public.salary_split s on s.id = l.split_id
    where l.kind = 'saving' and l.amount = 0 and s.owner_user_id is null and not s.is_active
  loop
    update public.goal set freed_lines = coalesce(freed_lines, '{}'::jsonb)
        || jsonb_build_object('off:' || r.split_id::text, true, 'sort:' || r.split_id::text, r.sort)
      where id = r.goal_id;
    delete from public.split_line where id = r.id;
  end loop;
end;
$$;
