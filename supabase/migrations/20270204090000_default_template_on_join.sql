-- 기본 템플릿은 처음부터 있다(2026-12-15 사용자 결정 “새 템플릿 하나 만들었는데 기본 템플릿, 새 템플릿
-- 두 개가 생겼음. 기본 템플릿은 처음부터 기본 생성돼 있도록 해야 할 듯”).
--
-- 지금까지는 템플릿을 아무도 만들지 않은 공간이 있을 수 있었고(ADR 0013: 온보딩은 템플릿을 만들지 않는다),
-- 그 상태에서 ‘+ 템플릿 추가’로 만든 템플릿은 `is_active = false`라 **이번 달 템플릿이 없는 상태**가 됐다.
-- 그 뒤 줄을 저장하는 길(save_split)이 이름 없이 salary_split을 하나 더 넣으면서 기본값 이름 ‘기본 템플릿’이
-- 따로 생겨 두 벌이 보였다.
--
-- 고치는 방향(사용자 결정): 합류를 마치는 순간 **빈 ‘기본 템플릿’ 한 벌**을 서버가 만들어 둔다. 그러면
-- 템플릿이 0벌인 상태가 없어져 ‘+ 템플릿 추가’는 늘 한 벌만 늘린다. ADR 0013의 ‘온보딩에서 만들지 않는다’는
-- 그대로다(혼자 있는 동안에는 만들지 않고, 둘이 연결되는 시점에 빈 껍데기만 생긴다. 내용은 둘이 같이 채운다).
--
-- 2) 안전망: 템플릿이 하나도 없을 때 만든 템플릿은 그게 이번 달 템플릿이 되게 한다.
-- 3) 이미 연결됐는데 템플릿이 없는 공간은 지금 만들어 준다(출시 전이라 스테이징만 해당).

-- 1) 합류하는 순간 빈 ‘기본 템플릿’
create or replace function public.ensure_joint_template() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.couple_state = 'not_joined' and new.couple_state = 'connected'
     and not exists (select 1 from public.salary_split
                       where space_id = new.id and owner_user_id is null) then
    insert into public.salary_split (space_id, owner_user_id, updated_by)
      values (new.id, null, new.created_by);
  end if;
  return new;
end;
$$;
comment on function public.ensure_joint_template() is
  '합류를 마치면 빈 ‘기본 템플릿’ 한 벌을 만든다(2026-12-15 사용자 결정, 20 W-01t 5번)';

drop trigger if exists couple_space_joint_template on public.couple_space;
create trigger couple_space_joint_template
  after update on public.couple_space
  for each row execute function public.ensure_joint_template();

-- 2) 첫 템플릿은 이번 달 템플릿으로(그 전까지는 늘 is_active = false였다)
create or replace function public.split_template_add(p_name text default null, p_copy_from uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  nm text := nullif(btrim(coalesce(p_name, '')), '');
  src public.salary_split;
  new_id uuid;
  cnt integer;
begin
  if sid is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if (select couple_state from public.couple_space where id = sid) = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if nm is not null and char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  select count(*) into cnt from public.salary_split where space_id = sid and owner_user_id is null;
  if cnt >= public.plan_template_max() then
    raise exception 'too_many_templates' using errcode = '22023';
  end if;
  if p_copy_from is not null then
    select * into src from public.salary_split
      where id = p_copy_from and space_id = sid and owner_user_id is null;
    if src.id is null then
      raise exception 'no_split' using errcode = '42501';
    end if;
  end if;
  -- 2026-12-15: 한 벌도 없을 때 만든 것은 그게 이번 달 템플릿(예전에는 늘 false라 활성이 없는 상태가 됐다)
  insert into public.salary_split (space_id, owner_user_id, updated_by, name, is_active, checklist_from)
    values (sid, null, uid, coalesce(nm, '새 템플릿'), cnt = 0,
            (select checklist_from from public.salary_split
               where space_id = sid and owner_user_id is null and is_active))
    returning id into new_id;
  if src.id is not null then
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, category, memo)
      select new_id, l.space_id, l.kind, l.goal_id, l.user_id, l.name, l.amount, l.sort,
             l.in_checklist, l.category, l.memo
        from public.split_line l where l.split_id = src.id;
  end if;
  return new_id;
end;
$$;

-- 3) 이미 연결됐는데 공동 템플릿이 없는 공간(출시 전, 스테이징만)
insert into public.salary_split (space_id, owner_user_id, updated_by)
  select s.id, null, s.created_by from public.couple_space s
   where s.couple_state = 'connected'
     and not exists (select 1 from public.salary_split x
                       where x.space_id = s.id and x.owner_user_id is null);

-- 4) 한 벌만 남았으면 지울 수 없다(2026-12-15 사용자 결정 “템플릿이 한 개만 남아 있을 때는 무조건
--    이달의 템플릿이고, 삭제도 안 되게 하자 그냥”). 2026-12-14 ‘그냥 다 지울 수 있게 하자’를 두 벌 이상일
--    때만으로 좁힌 것이다. 공간에는 늘 템플릿이 한 벌 있고 그 한 벌이 이번 달 템플릿이다.
--    마지막 한 벌을 지울 때 확인 목록을 비우던 갈래는 닿지 않게 되지만 코드는 그대로 둔다(지우기는 2단계로).
create or replace function public.split_template_delete(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  was_active boolean := sp.is_active;
  nxt uuid;
  c public.pay_checklist;
  today date := public.kst_today();
  cnt integer;
begin
  select count(*) into cnt from public.salary_split
    where space_id = sp.space_id and owner_user_id is not distinct from sp.owner_user_id;
  if cnt <= 1 then
    raise exception 'last_template' using errcode = '22023';
  end if;
  delete from public.salary_split where id = sp.id;
  if not was_active then
    return;
  end if;
  select id into nxt from public.salary_split
    where space_id = sp.space_id and owner_user_id is not distinct from sp.owner_user_id
    order by created_at
    limit 1;
  if nxt is not null then
    update public.salary_split
      set is_active = true, updated_by = auth.uid(), updated_at = now(), version = version + 1
      where id = nxt;
    perform public.sync_checklist(nxt);
    return;
  end if;
  select c0.* into c from public.pay_checklist c0
    where c0.space_id = sp.space_id and c0.owner_user_id is not distinct from sp.owner_user_id
      and c0.cycle_start <= today and c0.cycle_end >= today;
  if c.id is null then
    return;
  end if;
  delete from public.pay_check_line where checklist_id = c.id and state = 'wait';
  perform public.checklist_restate(c.id);
end;
$$;
