-- 2026-12-03 사용자 결정: 지출 줄·저축·투자 항목마다 **메모** 한 줄(“모든 지출 저금 항목들에 대해서 메모가 가능하도록”).
-- 추가 화면(W-01e·W-11)에서 바로 넣고, 줄 금액 시트(W-01)·저금 고치기(W-10a)에서 고친다.
-- 쓸 곳 메모(saving_note, W-14)와는 다른 것: 그건 ‘무엇에 쓸지 + 금액 + 날짜’ 목록이고, 이것은 줄에 붙는 한 줄 설명.
-- spec 20 W-01e·W-11, 09 데이터 항목.

alter table public.split_line
  add column memo text check (memo is null or char_length(btrim(memo)) between 1 and 40);
alter table public.goal
  add column memo text check (memo is null or char_length(btrim(memo)) between 1 and 40);
comment on column public.split_line.memo is '줄 메모 한 줄(40자, 2026-12-03). 사람이 적는 설명';
comment on column public.goal.memo is '저축·투자 메모 한 줄(40자, 2026-12-03). 사람이 적는 설명';

-- 줄 추가·고치기에 p_memo(옛 시그니처는 지우고 새로 만듦)
drop function public.split_line_add(uuid, public.split_line_kind, bigint, text, uuid, integer, text);
create function public.split_line_add(p_split uuid, p_kind public.split_line_kind, p_amount bigint,
  p_name text default null, p_user uuid default null, p_sort integer default null, p_category text default null,
  p_memo text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split;
  nm text := nullif(btrim(p_name), '');
  mm text := nullif(btrim(p_memo), '');
  who uuid;
  last integer;
  pos integer;
  old jsonb;
  nid uuid;
begin
  sp := public.split_editable(p_split);
  if p_kind <> 'custom' then
    raise exception 'bad_kind' using errcode = '22023';
  end if;
  if not public.split_amount_ok(p_amount) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if mm is not null and char_length(mm) > 40 then
    raise exception 'bad_memo' using errcode = '22023';
  end if;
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
  old := public.split_lines_json(sp.id);
  select coalesce(max(sort), -1) into last from public.split_line where split_id = sp.id;
  pos := case when p_sort is null then last + 1 else greatest(0, least(p_sort, last + 1)) end;
  update public.split_line set sort = sort + 1 where split_id = sp.id and sort >= pos;
  insert into public.split_line (split_id, space_id, kind, user_id, name, amount, sort, category, memo)
    values (sp.id, sp.space_id, p_kind, who, nm, p_amount, pos, p_category, mm)
    returning id into nid;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
  return nid;
end;
$$;
revoke all on function public.split_line_add(uuid, public.split_line_kind, bigint, text, uuid, integer, text, text)
  from public, anon;
grant execute on function public.split_line_add(uuid, public.split_line_kind, bigint, text, uuid, integer, text, text)
  to authenticated;

drop function public.split_line_set(uuid, bigint, text, text);
create function public.split_line_set(p_line uuid, p_amount bigint default null, p_name text default null,
  p_category text default null, p_memo text default null, p_clear_memo boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  l public.split_line;
  sp public.salary_split;
  nm text := nullif(btrim(p_name), '');
  mm text := nullif(btrim(p_memo), '');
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
  if mm is not null and char_length(mm) > 40 then
    raise exception 'bad_memo' using errcode = '22023';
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
  -- 메모: 값을 주면 바꾸고, p_clear_memo면 지움(금액·이름이 그대로여도 저장)
  if p_clear_memo or (mm is not null and mm is distinct from l.memo) then
    update public.split_line set memo = case when p_clear_memo then null else mm end where id = l.id;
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
revoke all on function public.split_line_set(uuid, bigint, text, text, text, boolean) from public, anon;
grant execute on function public.split_line_set(uuid, bigint, text, text, text, boolean) to authenticated;

-- 저축·투자도 만들 때 메모를 같이 받음(옛 시그니처는 지우고 새로 만듦)
drop function public.add_saving_item(text, bigint, bigint, date, bigint, uuid);
create function public.add_saving_item(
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
revoke all on function public.add_saving_item(text, bigint, bigint, date, bigint, uuid, text) from public, anon;
grant execute on function public.add_saving_item(text, bigint, bigint, date, bigint, uuid, text) to authenticated;
