-- 2026-12-07 사용자 결정 “저축·투자나 지출의 항목 값으로 0원은 입력 안 되는 게 맞지 않을까”:
-- 월급 계획 줄 금액은 1만 원 이상이어야 한다. 0원 줄은 확인 목록에 아예 생기지 않아(make_checklist·
-- sync_checklist가 planned > 0인 줄만 만든다) 월급 계획에 남아 있기만 하고 아무 일도 하지 않았다.
--
-- 막는 곳
-- 1. `split_amount_ok`(split_line_add·split_line_set이 쓰는 금액 검사): 0원을 거절한다 → bad_amount.
-- 2. `add_saving_item`: 매달 모을 금액 0원을 거절한다 → bad_amount.
-- 3. `save_split`(온보딩·합류처럼 줄을 통째로 저장): 추천값이 0원으로 계산한 줄은 오류 없이 **빼고** 저장한다.
--    통째로 저장하는 길에서 오류를 내면 온보딩·합류가 멈추기 때문이다(지금 용돈·생활비 줄을 빼는 것과 같은 방식).
-- 월급(수입) 0원은 그대로 둔다(2026-11-19 ‘월급 없음’ 상태를 없애며 0원도 평소 화면).
-- W-02 ‘다른 금액으로 했어요’ 0원(= 건너뜀)도 그대로다.

create or replace function public.split_amount_ok(p bigint)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null and p between 10000 and 99999999999 and p % 10000 = 0;
$$;

-- 20270122090000_plan_templates.sql의 몸통을 그대로 두고 금액 검사만 고침
create or replace function public.add_saving_item(
  p_name text, p_monthly bigint, p_target bigint default null, p_deadline date default null, p_start bigint default 0,
  p_owner uuid default null, p_memo text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sp public.couple_space;
  split uuid;
  gid uuid;
  nm text := btrim(coalesce(p_name, ''));
  mm text := nullif(btrim(p_memo), '');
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
  select id into split from public.salary_split where space_id = sp.id and owner_user_id is null and is_active;
  if split is null then
    raise exception 'no_split' using errcode = '22023';
  end if;
  insert into public.goal (space_id, template, name, kind, priority, target_amount, deadline, owner_user_id, created_by, start_saved, memo)
    values (sp.id, 'custom', nm, 'once',
      coalesce((select max(priority) + 1 from public.goal where space_id = sp.id), 1),
      p_target, case when p_deadline is null then null else date_trunc('month', p_deadline)::date end, p_owner, uid, st, mm)
    returning id into gid;
  if p_monthly > 0 then
    update public.split_line set amount = p_monthly where split_id = split and goal_id = gid;
    perform public.sync_checklist(split);
  end if;
  return gid;
end;
$$;

create or replace function public.save_split(p_lines jsonb, p_owner uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  select id into split from public.salary_split where space_id = sid and owner_user_id is null and is_active;
  if split is not null then
    -- 남의 몫 줄: 같은 줄(용돈 = 사람, 저금 = 저금, 지출 = 이름)의 금액이 그대로여야 함
    for f in
      select o.kind, o.goal_id, o.user_id, o.name, o.amount, o.in_checklist, o.auto_pay, o.auto_day, o.category
      from public.split_line o
      where o.split_id = split and o.user_id is not null and o.user_id <> uid and o.kind not in ('send', 'allowance')
    loop
      select sum((x->>'amount')::bigint) into after_amount from jsonb_array_elements(p_lines) x
        where x->>'kind' = f.kind::text
          and case f.kind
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
    -- 2026-12-01: 용돈 줄은 받지 않음(생활비·고정지출과 같음, 옛 앱이 보내도 오류 없이 그 줄만 빠짐)
    continue when k in ('allowance', 'living', 'fixed');
    -- 2026-12-07 사용자 결정: 0원 줄은 두지 않음. 추천값이 0원으로 계산한 줄도 저장하지 않고 그냥 뺀다
    -- (한 줄씩 고치는 split_line_add·split_line_set은 0원을 bad_amount로 거절한다)
    continue when coalesce((l->>'amount')::bigint, 0) <= 0;
    if k = 'saving' and not exists (
        select 1 from public.goal g0
        where g0.id = (l->>'goal_id')::uuid and g0.space_id = sid and g0.deleted_at is null) then
      raise exception 'bad_goal' using errcode = '22023';
    end if;
    if k = 'custom' and (l->>'user_id') is not null and not exists (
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
$function$;
