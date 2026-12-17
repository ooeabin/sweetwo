-- 2026-12-17 사용자 결정 “저축·투자의 ‘목표 금액’, ‘이미 모은 금액’ 개념 없애기”(달성 생태계까지 모두).
-- 저축·투자는 이제 ‘이름 + 매달 모을 금액’뿐이다. 목표 금액·기한·이미 모은 금액이 없으니
-- 진행률·월 필요액·예상 달성·달성(achieved) 상태·달성 축하(W-12)·달성 뒤 선택(W-12a)·다음 저축·투자 권유(W-12b)·
-- 달성 알림(goal_achieved)·목표 기한 캘린더 일정도 함께 없앤다. 남는 것은 모은 금액(확인한 저금 줄 + 바로잡기)과
-- ‘그만 모으기’뿐이다.
--
-- ■ 열은 지금 비우고 나중에 지운다(사용자 결정, 스키마는 추가만·지우기는 2단계):
--   goal.target_amount·deadline → null, goal.start_saved → 0, status 'achieved' → 'active',
--   achieved_at → null, achieved_seen → '{}'. 트리거 goal_no_target이 앞으로도 값이 들어오지 못하게 막는다.
-- ■ 앱이 부르던 RPC는 지운다: achieve_goal, goal_story, saving_item_keep, saving_item_unkeep, saving_item_retarget.
-- ■ 서버 안에서만 쓰이던 달성 함수(goal_mark_achieved, goal_auto_achieve, saving_unachieve)는 **아무 일도 하지 않게**
--   바꾼다(부르는 함수가 여럿이라 서명을 남겨 둔다. check_pay_line·confirm_payday·adjust_saving·되돌리기 등).
-- ■ add_saving_item은 목표 금액·기한·이미 모은 금액 인자를 뺀 새 서명으로 바꾼다(옛 서명은 drop).
-- ■ goal_saved는 start_saved를 더하지 않는다(그 개념이 없다).
-- 스키마 변화는 트리거 하나뿐이고 열·타입은 그대로라 gen types 결과는 같다.

-- ─────────────────────────── 1) 값 비우기 ───────────────────────────
update public.goal
  set target_amount = null,
      deadline = null,
      start_saved = 0,
      status = case when status = 'achieved' then 'active' else status end,
      achieved_at = null,
      achieved_seen = '{}'
  where target_amount is not null or deadline is not null or start_saved <> 0
     or status = 'achieved' or achieved_at is not null or achieved_seen <> '{}';

delete from public.notification where kind = 'goal_achieved';

-- 앞으로 들어와도 비운 채로 둔다(옛 앱이 보내거나 남은 코드가 써도)
create or replace function public.goal_no_target()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.target_amount := null;
  new.deadline := null;
  new.start_saved := 0;
  new.achieved_at := null;
  new.achieved_seen := '{}';
  if new.status = 'achieved' then
    new.status := 'active';
  end if;
  return new;
end;
$$;
drop trigger if exists goal_no_target on public.goal;
create trigger goal_no_target before insert or update on public.goal
  for each row execute function public.goal_no_target();

-- 저축·투자 메모(2026-12-03 사용자 결정)는 앱이 바로 고치는데 열 권한이 빠져 있었다(20261106090000 grant에 없음).
-- W-10 메모 시트·W-10a 메모가 쓰려면 있어야 한다
grant update (memo) on public.goal to authenticated;

-- ─────────────────────────── 2) 앱이 부르던 달성 RPC 지우기 ───────────────────────────
drop function if exists public.achieve_goal(uuid);
drop function if exists public.goal_story(uuid);
drop function if exists public.saving_item_keep(uuid);
drop function if exists public.saving_item_unkeep(uuid, bigint, date);
drop function if exists public.saving_item_retarget(uuid, bigint);

-- ─────────────────────────── 3) 서버 안 달성 함수는 아무 일도 하지 않음 ───────────────────────────
create or replace function public.goal_mark_achieved(p_goal uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- 2026-12-17: 달성이라는 상태가 없다(부르는 쪽을 모두 고치지 않도록 서명만 남긴다)
  return;
end;
$$;

create or replace function public.goal_auto_achieve(p_goal uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  return false;
end;
$$;

create or replace function public.saving_unachieve(p_goal uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  return;
end;
$$;

-- ─────────────────────────── 4) 모은 금액: 이미 모은 금액을 더하지 않음 ───────────────────────────
create or replace function public.goal_saved(p_goal uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(coalesce(l.actual, l.planned)) from public.pay_check_line l
                where l.goal_id = p_goal and l.kind = 'saving' and l.state = 'checked'), 0)
    + coalesce((select sum(case m.kind when 'in' then m.amount when 'out' then -m.amount else 0 end)
                from public.goal_move m
                where m.goal_id = p_goal and m.deleted_at is null and m.reason_code is not null), 0))::bigint;
$$;

-- ─────────────────────────── 5) add_saving_item: 이름 + 매달 금액(+ 누구 몫·메모·템플릿) ───────────────────────────
-- 20270206090000의 함수에서 목표 금액·기한·이미 모은 금액 인자와 그 검사만 뺀다. 나머지(이름·금액 검사,
-- 템플릿 고르기, 다른 템플릿은 ‘빼 둠’으로 시작, sync_checklist)는 그대로.
drop function if exists public.add_saving_item(text, bigint, bigint, date, bigint, uuid, text, uuid);
create or replace function public.add_saving_item(
  p_name text, p_monthly bigint, p_owner uuid default null, p_memo text default null,
  p_split uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sp public.couple_space;
  split uuid;
  gid uuid;
  nm text := btrim(coalesce(p_name, ''));
  mm text := nullif(btrim(p_memo), '');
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
  insert into public.goal (space_id, template, name, kind, priority, owner_user_id, created_by, memo, freed_lines)
    values (sp.id, 'custom', nm, 'once',
      coalesce((select max(priority) + 1 from public.goal where space_id = sp.id), 1),
      p_owner, uid, mm, off)
    returning id into gid;
  update public.split_line set amount = p_monthly where split_id = split and goal_id = gid;
  perform public.sync_checklist(split);
  return gid;
end;
$$;
revoke all on function public.add_saving_item(text, bigint, uuid, text, uuid) from public, anon;
grant execute on function public.add_saving_item(text, bigint, uuid, text, uuid) to authenticated;

-- ─────────────────────────── 6) save_template_lines: new_goal에서 목표 금액·기한·이미 모은 금액 뺌 ───────────────────────────
create or replace function public.save_template_lines(p_split uuid, p_version integer, p_lines jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  l jsonb;
  ng jsonb;
  gid uuid;
  lid uuid;
  seen uuid[] := '{}';
  dead record;
begin
  -- 상대가 먼저 바꿨으면 아무것도 저장하지 않는다
  if p_version is null or sp.version is distinct from p_version then
    -- SQLSTATE는 P0001: 40001이면 PostgREST가 끝없이 다시 돌린다(20261214090000, pgTAP ux_r2_fixes)
    raise exception 'stale_template' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 60 then
    raise exception 'bad_lines' using errcode = '22023';
  end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    if (l->>'kind') = 'saving' then
      ng := l->'new_goal';
      if ng is not null and jsonb_typeof(ng) = 'object' then
        -- 새 저축·투자 항목: 이 템플릿에만 줄이 생긴다(20270206090000)
        -- 2026-12-17: 목표 금액·기한·이미 모은 금액 인자는 없앴다
        gid := public.add_saving_item(
          ng->>'name', (l->>'amount')::bigint, (ng->>'owner')::uuid, ng->>'memo', sp.id);
        select id into lid from public.split_line where split_id = sp.id and goal_id = gid;
      else
        gid := (l->>'goal_id')::uuid;
        if gid is null then
          raise exception 'bad_goal' using errcode = '22023';
        end if;
        select id into lid from public.split_line where split_id = sp.id and goal_id = gid;
        if lid is null then
          -- 이 템플릿에서 빼 뒀던 항목을 다시 넣음
          lid := public.split_saving_on(sp.id, gid, (l->>'amount')::bigint);
        else
          perform public.split_line_set(lid, p_amount => (l->>'amount')::bigint,
            p_starter => (l->>'starter')::bigint);
        end if;
      end if;
    else
      if l ? 'id' then
        lid := (l->>'id')::uuid;
        if not exists (select 1 from public.split_line where id = lid and split_id = sp.id) then
          raise exception 'bad_lines' using errcode = '22023';
        end if;
        perform public.split_line_set(lid, p_amount => (l->>'amount')::bigint, p_name => l->>'name',
          p_category => l->>'category', p_memo => l->>'memo',
          p_clear_memo => (l ? 'memo') and (l->>'memo') is null, p_starter => (l->>'starter')::bigint);
        -- 누구 몫(초안에서 바꿨으면). 금액·이름을 저장한 뒤 맨 마지막(상대 몫이 되면 그 뒤로 못 고친다)
        if (l ? 'user_id') and (l->>'user_id')::uuid is distinct from
             (select user_id from public.split_line where id = lid) then
          perform public.split_line_set_owner(lid, (l->>'user_id')::uuid);
        end if;
      else
        lid := public.split_line_add(sp.id, 'custom', (l->>'amount')::bigint, l->>'name',
          (l->>'user_id')::uuid, null, l->>'category', l->>'memo');
        if (l->>'starter') is not null then
          perform public.split_line_set(lid, p_starter => (l->>'starter')::bigint);
        end if;
      end if;
    end if;
    if lid is null then
      raise exception 'bad_lines' using errcode = '22023';
    end if;
    if lid = any (seen) then
      raise exception 'duplicate_line' using errcode = '22023';
    end if;
    seen := seen || lid;
  end loop;

  -- 초안에 없는 줄: 지출은 삭제, 저축·투자는 이 템플릿에서만 빼기(항목·모은 금액은 그대로)
  for dead in select id, kind from public.split_line
    where split_id = sp.id and not (id = any (seen)) order by sort loop
    if dead.kind = 'saving' then
      perform public.split_saving_off(dead.id);
    else
      perform public.split_line_delete(dead.id);
    end if;
  end loop;

  -- 순서(배열 순서 그대로). split_reorder가 ‘지출 줄 뒤에 저축·투자 줄’을 막는다
  if array_length(seen, 1) > 0 then
    perform public.split_reorder(sp.id, seen);
  end if;
  return (select version from public.salary_split where id = sp.id);
end;
$$;
revoke all on function public.save_template_lines(uuid, integer, jsonb) from public, anon;
grant execute on function public.save_template_lines(uuid, integer, jsonb) to authenticated;

-- ─────────────────────────── 7) 파트너 변경 알림: 목표 금액·기한 줄 없애고 이름은 돌릴 수 있게 ───────────────────────────
-- 20270117090000의 goal_partner_change에서 목표 금액·기한·달성 가지를 빼고, 남은 값(이름)을 ‘이전 값으로 돌리기’
-- 대상으로 둔다(14 R-08: 저축·투자에서 돌릴 수 있는 값이 이름뿐이라서. revert_partner_change는 이미 goal_meta name을 안다).
create or replace function public.goal_partner_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t text;
begin
  t := '/salary/items/' || new.id;
  if tg_op = 'UPDATE' and new.owner_user_id is distinct from old.owner_user_id then
    return null;
  end if;
  if tg_op = 'INSERT' then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'added', new.name, null, '1', false, t);
    return null;
  end if;
  if old.deleted_at is null and new.deleted_at is not null then
    perform public.log_partner_change(new.space_id, 'goal', new.id, 'deleted', new.name, null, '1', true, '/salary');
    return null;
  end if;
  if old.deleted_at is not null and new.deleted_at is null then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'restored', new.name, null, '1', false, t);
    return null;
  end if;
  if new.closed_at is distinct from old.closed_at then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'closed', new.name, null,
      case when new.closed_at is null then '0' else '1' end, false, t);
    return null;
  end if;
  if new.name is distinct from old.name then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'name', new.name, old.name, new.name, true, t,
      public.raw_of(old.name), public.raw_of(new.name));
  end if;
  return null;
end;
$$;

-- ─────────────────────────── 8) 진행 소식(progress_news): 퍼센트 대신 ‘모은 금액을 확인해 보세요’ ───────────────────────────
-- 퍼센트는 목표 금액이 있어야 나오는 값이라 2026-12-17에 함께 없앴다. 대표 저금(progress_hero)은 목표 금액이 없어도
-- 고른다(모으는 중인 저금 중 ‘같이’ 먼저, 그다음 만든 순서). 알림 본문에는 금액을 넣지 않는다(14 ‘잠금 화면’ 규칙).
drop function if exists public.progress_hero(uuid);
create or replace function public.progress_hero(p_user uuid)
returns table(goal_id uuid, name text) language sql stable security definer set search_path = '' as $$
  (select g.id, g.name
   from public.goal g
   join public.app_user u on u.id = p_user and u.space_id = g.space_id
   where g.deleted_at is null and g.closed_at is null and g.status in ('active', 'delayed')
     and (g.owner_user_id is null or g.owner_user_id = p_user)
   order by (g.owner_user_id is null) desc, g.priority, g.created_at
   limit 1);
$$;

create or replace function public.send_progress_news(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  cl public.pay_checklist;
  u public.app_user;
  h record;
  cnt integer := 0;
begin
  for cl in
    select x.* from public.pay_checklist x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.cycle_start = today and x.state <> 'closed'
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = cl.space_id and x.status = 'active' and (cl.owner_user_id is null or x.id = cl.owner_user_id)
        and public.push_kind_on(x.push_kinds, 'progress_news')
    loop
      -- 그 사람이 확인을 맡은 손 줄이 없을 때만(월급날 알림 대신, 2026-11-13 UX B H2: 관리하지 않는 쪽 포함)
      continue when exists (select 1 from public.pay_check_line l
        where l.checklist_id = cl.id and not l.auto and public.pay_line_mine(l.kind::text, l.user_id, cl.owner_user_id, cl.space_id, u.id));
      select * into h from public.progress_hero(u.id);
      continue when h.goal_id is null;
      perform public.notify(u.id, cl.space_id, 'progress_news', '월 수입날이에요', -- [확인 필요] v2.2 7-2
        h.name || ', 지금까지 모은 금액을 확인해 보세요', '/', 'piggy-bank', null,
        'progress:' || cl.id || ':' || u.id);
      cnt := cnt + 1;
      h := null;
    end loop;
  end loop;
  -- 날짜 없는 사람(확인 목록 없음): 매달 1일
  if extract(day from today) = 1 then
    for u in
      select x.* from public.app_user x
      join public.couple_space s on s.id = x.space_id and s.deleted_at is null
      where x.status = 'active' and x.payday_none and public.push_kind_on(x.push_kinds, 'progress_news')
        and public.cycle_day(x.space_id, case when true then null else x.id end) is null
    loop
      select * into h from public.progress_hero(u.id);
      continue when h.goal_id is null;
      perform public.notify(u.id, u.space_id, 'progress_news', '이번 달 진행 소식이에요', -- [확인 필요]
        h.name || ', 지금까지 모은 금액을 확인해 보세요', '/', 'piggy-bank', null,
        'progress:none:' || u.id || ':' || to_char(today, 'YYYY-MM'));
      cnt := cnt + 1;
      h := null;
    end loop;
  end if;
  return cnt;
end;
$function$;
