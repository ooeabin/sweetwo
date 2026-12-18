-- 2026-12-18 사용자 결정 “이미 체크한 항목을 템플릿에서 지우면 체크한 기록도 삭제돼야지”
--
-- 그동안은 `sync_checklist`가 대기 줄만 다시 만들어서, 템플릿에서 줄을 지워도 **이번 달에 이미 체크한
-- 줄은 확인 목록에 그대로 남았다**(20270125090000 계약 6). 지운 항목이 체크 목록에 계속 보이는 건
-- 사용자가 기대하는 바가 아니라, 줄을 지우면 그 줄의 이번 사이클 확인 기록도 같이 지운다.
--
-- 지우는 길은 둘뿐이다: 지출 줄 `split_line_delete`, 저축·투자 줄 ‘이 템플릿에서 빼기’ `split_saving_off`.
-- (템플릿 바꾸기 `split_template_use`는 그대로 — 그때는 이미 확인한 줄을 남긴다, 20 W-01t 6번.)
-- 둘 다 줄을 지우기 **전에** `drop_line_checks`를 부른다(pay_check_line.split_line_id는 on delete set null이라
-- 지운 뒤에는 어느 줄이었는지 알 수 없다).

-- ─────────────────────────── 1) 줄의 이번 사이클 확인 기록 지우기 ───────────────────────────
create or replace function public.drop_line_checks(p_line uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  l public.split_line;
  s public.salary_split;
  today date := public.kst_today();
begin
  select * into l from public.split_line where id = p_line;
  if l.id is null then
    return;
  end if;
  select * into s from public.salary_split where id = l.split_id;
  -- 확인 목록은 이번 달 쓰는 템플릿에서만 나온다. 다른 템플릿의 줄은 지워도 기록이 없다
  if s.id is null or not s.is_active then
    return;
  end if;
  delete from public.pay_check_line x
    using public.pay_checklist c
    where x.checklist_id = c.id
      and c.space_id = l.space_id
      and c.owner_user_id is not distinct from s.owner_user_id
      and c.state <> 'closed'
      and c.cycle_start <= today and c.cycle_end >= today
      -- 줄을 그대로 고쳐 온 기록은 split_line_id로, 옛 기록(줄을 지웠다 다시 만든 적이 있어 null)은
      -- sync_checklist와 같은 방식(kind + goal_id + name)으로 찾는다
      and (x.split_line_id = l.id
        or (x.split_line_id is null and x.kind = l.kind
          and x.goal_id is not distinct from l.goal_id
          and x.name is not distinct from l.name));
end;
$$;
revoke all on function public.drop_line_checks(uuid) from public, anon;
grant execute on function public.drop_line_checks(uuid) to authenticated;

-- ─────────────────────────── 2) 지출 줄 지우기 ───────────────────────────
-- 최신 정본 20270116090000_drop_allowance_lines.sql의 split_line_delete에 drop_line_checks 한 줄만 더한다.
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
  old := public.split_lines_json(sp.id);
  -- 2026-12-18: 지운 줄의 이번 사이클 확인 기록도 같이 지운다(줄을 지우기 전에)
  perform public.drop_line_checks(l.id);
  delete from public.split_line where id = l.id;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
end;
$$;

-- ─────────────────────────── 3) 저축·투자 줄을 이 템플릿에서 빼기 ───────────────────────────
-- 최신 정본 20270206090000_template_saving_lines.sql의 split_saving_off에 drop_line_checks 한 줄만 더한다.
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
  -- 2026-12-18: 뺀 줄의 이번 사이클 확인 기록도 같이 지운다(줄을 지우기 전에)
  perform public.drop_line_checks(l.id);
  delete from public.split_line where id = l.id;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
end;
$$;
