-- 2026-12-17 사용자 결정(ADR 0015, “수정은 누구나, 확인은 각자”): 줄 주인(‘누구 몫’) 고치기 잠금을 없앤다.
-- 지금까지 주인 있는 줄(상대 몫 지출·저축·투자)은 상대가 보기만 했는데(자물쇠), 이제 공간 구성원이면 누구나
-- 금액·이름·누구 몫·지우기, 저금 설정(목표 금액·기한·이름·바로잡기·달성 뒤 선택·그만 모음·삭제·수입 나눠 넣기)을 고친다.
-- ‘누구 몫’은 고치기를 막지 않는 표시일 뿐이다.
--
-- ■ 그대로 두는 것(계약)
--  - 월급날 확인은 사람별로(pay_line_mine·confirm_payday·check_pay_line). ‘같이’ 줄은 사람마다 자기 몫을 확인한다.
--  - 보기 규칙(goal_select·saving_owner_hidden·plan_row_visible·money_in_visible), 해제 대기 중 가림, 공간 바깥 차단.
--  - 고치기 RPC는 이미 공간 구성원(split_editable·is_space_member)을 먼저 확인하므로 주인 검사만 빼면 공간 안에 머문다.
--
-- ■ 바꾸는 것
--  - line_owner_ok(owner) → 늘 true. (줄 고치기 RPC split_line_set·split_line_add·split_line_delete·
--    split_lines_configure·split_line_set_owner·split_saving_off·split_saving_on의 not_owner 게이트를 품)
--    confirm/payday 경로는 pay_line_mine을 쓰고 line_owner_ok를 부르지 않으므로 안전하다.
--  - allowance_editable(space, owner) → 공간 구성원이면 true.
--  - goal_editable(goal) → 저금의 공간 구성원이면 true(주인 검사 뺌, 보기·unlink 가림은 그대로).
--  - saving_item_editable(goal) → 주인 검사 뺌(공간 구성원 + unlink_pending 검사는 그대로).
--  - goal_update 정책 → 주인 조건 뺌.
--  - goal_owner_guard → ‘옛 주인은 나여야’ 블록 뺌, ‘새 주인은 같은 공간 활성 구성원’ 검사는 그대로.
--  - save_split → 남의 몫 줄 금액이 바뀌면 not_owner로 막던 인라인 검사를 뺀다(다른 검사는 그대로).
-- 스키마 변화 없음 → gen types 다시 안 함.

-- ─────────────────────────── 줄 고치기: 주인 잠금 없앰 ───────────────────────────
create or replace function public.line_owner_ok(p_owner uuid)
returns boolean language sql stable set search_path = '' as $$
  select true;
$$;
grant execute on function public.line_owner_ok(uuid) to authenticated;

create or replace function public.allowance_editable(p_space uuid, p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_space_member(p_space);
$$;

-- ─────────────────────────── 저금 고치기: 공간 구성원이면 누구나 ───────────────────────────
create or replace function public.goal_editable(p_goal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.goal g
    where g.id = p_goal and g.deleted_at is null and public.is_space_member(g.space_id));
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
  if (select couple_state from public.couple_space where id = g.space_id) = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
end;
$$;

-- ─────────────────────────── 저금 RLS·누구 몫 바꾸기 ───────────────────────────
drop policy goal_update on public.goal;
create policy goal_update on public.goal for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

-- 누구 몫 바꾸기(저금): 옛 주인 검사는 없애고(누구나 바꿈), 새 주인은 같은 공간 활성 구성원이어야 함은 그대로
create or replace function public.goal_owner_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.owner_user_id is distinct from old.owner_user_id then
    if new.owner_user_id is not null and not exists (
        select 1 from public.app_user where id = new.owner_user_id and space_id = new.space_id and status = 'active') then
      raise exception 'bad_owner' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

-- ─────────────────────────── save_split: 남의 몫 줄 금액 잠금 없앰 ───────────────────────────
-- 최신 정본 20270126090000_no_zero_plan_lines.sql의 save_split에서 인라인 주인 검사(남의 몫 줄 금액이 바뀌면 not_owner)와
-- 그 짝인 keep(빠진 남의 몫 줄을 지우지 않고 남김) 로직만 뺀다. 다른 검사·저장 방식(활성 템플릿 is_active, 용돈/0원 줄 생략,
-- 템플릿 custom 개수, 카테고리, 보조 필드 유지, sync_checklist)은 20270126과 똑같이 둔다.
-- 남의 몫 줄도 이제 누구나 금액을 바꾸고 뺄 수 있으므로, 받은 줄 목록(p_lines)이 그대로 저장된다.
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
    -- 2026-12-01: 용돈 줄은 받지 않음(생활비·고정지출과 같음, 옛 앱이 보내도 그 줄만 빠짐)
    continue when k in ('allowance', 'living', 'fixed');
    -- 2026-12-07: 0원 줄은 두지 않음(추천값이 0원으로 계산한 줄도 저장하지 않고 뺀다)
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
  if old_lines is not null then
    perform public.log_split_changes(split, old_lines);
  end if;
  perform public.sync_checklist(split);
  return split;
end;
$$;
