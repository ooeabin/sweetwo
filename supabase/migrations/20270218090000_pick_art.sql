-- 2026-12-18 사용자 결정 ‘직접 정하기 아이콘’(docs/spec/20 W-11·W-01e·W-01d, Illustrations.md ‘직접 정하기 아이콘’).
-- 이름을 직접 입력해 만든 저축·투자·지출 줄에 이름 시트에서 아이콘 하나를 같이 고른다.
--
-- ■ 스키마(추가만): goal.art(저축·투자), split_line.art(지출) text null. null = 고른 적 없음(옛 줄·칩으로 만든 줄) →
--   앱이 지금처럼 이름으로 그림을 찾는다.
-- ■ 허용 키는 core `rules/pick-art.ts`와 같은 목록(public.pick_art_ok). 저축·투자 세트 = 공유 8 + 저축·투자 전용 4,
--   지출 세트 = 공유 8 + 지출 전용 4. 목록을 바꾸면 두 곳을 같이 바꾼다(pgTAP pick_art가 목록을 검사).
-- ■ RPC 인자 추가(모두 기본 null이라 옛 앱과 하위호환): add_saving_item(p_art), split_line_add(p_art), split_line_set(p_art),
--   save_template_lines(줄 json의 art, new_goal.art). save_split은 다시 넣는 줄에 지우기 전 아이콘을 그대로 남긴다.
--   템플릿 복사(split_template_add)도 아이콘을 복사한다. 가린 저금(space_goals)은 이름처럼 아이콘도 가린다.
-- ■ 고치기 권한은 이름 고치기와 같다(ADR 0015: 공간 구성원이면 누구나). goal.art는 앱이 바로 고친다(grant update(art),
--   goal_update 정책 그대로), split_line.art는 RPC로만.

-- ─────────────────────────── 1) 허용 키 ───────────────────────────
create or replace function public.pick_art_ok(p_set text, p_art text)
returns boolean language sql immutable set search_path = '' as $$
  select p_art = any (array['pick-travel', 'pick-anniversary', 'pick-celebrate', 'pick-hobby',
                            'pick-camping', 'pick-gathering', 'pick-culture', 'pick-default']
    || case p_set
         when 'saving' then array['pick-wedding', 'pick-emergency', 'pick-home', 'pick-goal']
         when 'spend' then array['pick-shopping', 'pick-game', 'pick-donation', 'pick-etc']
         else array[]::text[]
       end);
$$;
grant execute on function public.pick_art_ok(text, text) to authenticated;

-- ─────────────────────────── 2) 열 ───────────────────────────
alter table public.goal add column if not exists art text;
alter table public.goal add constraint goal_art_ok check (art is null or public.pick_art_ok('saving', art));
alter table public.split_line add column if not exists art text;
alter table public.split_line add constraint split_line_art_ok
  check (art is null or (kind = 'custom' and public.pick_art_ok('spend', art)));
comment on column public.goal.art is '직접 정하기 아이콘 키(저축·투자 세트, 2026-12-18). null이면 이름으로 그림을 찾음';
comment on column public.split_line.art is '직접 정하기 아이콘 키(지출 세트, 지출 줄만, 2026-12-18). null이면 이름으로 그림을 찾음';

grant update (art) on public.goal to authenticated;

-- ─────────────────────────── 3) add_saving_item(+ p_art) ───────────────────────────
drop function if exists public.add_saving_item(text, bigint, uuid, text, uuid);
create or replace function public.add_saving_item(
  p_name text, p_monthly bigint, p_owner uuid default null, p_memo text default null,
  p_split uuid default null, p_art text default null)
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
  -- 2026-12-18 직접 정하기 아이콘(저축·투자 세트만, 없으면 null = 이름으로 그림을 찾음)
  if p_art is not null and not public.pick_art_ok('saving', p_art) then
    raise exception 'bad_art' using errcode = '22023';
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
  insert into public.goal (space_id, template, name, kind, priority, owner_user_id, created_by, memo, freed_lines, art)
    values (sp.id, 'custom', nm, 'once',
      coalesce((select max(priority) + 1 from public.goal where space_id = sp.id), 1),
      p_owner, uid, mm, off, p_art)
    returning id into gid;
  update public.split_line set amount = p_monthly where split_id = split and goal_id = gid;
  perform public.sync_checklist(split);
  return gid;
end;
$$;
revoke all on function public.add_saving_item(text, bigint, uuid, text, uuid, text) from public, anon;
grant execute on function public.add_saving_item(text, bigint, uuid, text, uuid, text) to authenticated;

-- ─────────────────────────── 4) split_line_add(+ p_art) ───────────────────────────
drop function if exists public.split_line_add(uuid, public.split_line_kind, bigint, text, uuid, integer, text, text);
create function public.split_line_add(p_split uuid, p_kind public.split_line_kind, p_amount bigint,
  p_name text default null, p_user uuid default null, p_sort integer default null, p_category text default null,
  p_memo text default null, p_art text default null)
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
  if p_art is not null and not public.pick_art_ok('spend', p_art) then
    raise exception 'bad_art' using errcode = '22023';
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
  insert into public.split_line (split_id, space_id, kind, user_id, name, amount, sort, category, memo, art)
    values (sp.id, sp.space_id, p_kind, who, nm, p_amount, pos, p_category, mm, p_art)
    returning id into nid;
  perform public.split_touch(sp.id);
  perform public.log_split_changes(sp.id, old);
  perform public.sync_checklist(sp.id);
  return nid;
end;
$$;
revoke all on function public.split_line_add(uuid, public.split_line_kind, bigint, text, uuid, integer, text, text, text)
  from public, anon;
grant execute on function public.split_line_add(uuid, public.split_line_kind, bigint, text, uuid, integer, text, text, text)
  to authenticated;

-- ─────────────────────────── 5) split_line_set(+ p_art) ───────────────────────────
drop function if exists public.split_line_set(uuid, bigint, text, text, text, boolean, bigint);
create function public.split_line_set(p_line uuid, p_amount bigint default null, p_name text default null,
  p_category text default null, p_memo text default null, p_clear_memo boolean default false,
  p_starter bigint default null, p_art text default null)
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
  -- 2026-12-18 직접 정하기 아이콘: 지출 줄만(저축·투자 아이콘은 goal.art)
  if p_art is not null and (l.kind <> 'custom' or not public.pick_art_ok('spend', p_art)) then
    raise exception 'bad_art' using errcode = '22023';
  end if;
  if p_category is not null and l.kind <> 'custom' then
    raise exception 'bad_category' using errcode = '22023';
  end if;
  -- ADR 0013: 시작한 사람 몫은 ‘같이’ 줄만, 0 이상 총액 이하(만 원 단위가 아니어도 됨 — 절반이 5천 원일 수 있음)
  if p_starter is not null then
    if l.user_id is not null then
      raise exception 'bad_owner' using errcode = '22023';
    end if;
    if p_starter < 0 or p_starter > coalesce(p_amount, l.amount) then
      raise exception 'bad_amount' using errcode = '22023';
    end if;
  end if;
  if p_category is not null and p_category is distinct from l.category then
    update public.split_line set category = p_category where id = l.id;
    perform public.split_touch(sp.id);
  end if;
  if p_art is not null and p_art is distinct from l.art then
    update public.split_line set art = p_art where id = l.id;
    perform public.split_touch(sp.id);
  end if;
  -- 메모: 값을 주면 바꾸고, p_clear_memo면 지움(금액·이름이 그대로여도 저장)
  if p_clear_memo or (mm is not null and mm is distinct from l.memo) then
    update public.split_line set memo = case when p_clear_memo then null else mm end where id = l.id;
    perform public.split_touch(sp.id);
  end if;
  if coalesce(p_amount, l.amount) = l.amount and coalesce(nm, l.name) is not distinct from l.name
      and coalesce(p_starter, l.starter_amount) is not distinct from l.starter_amount then
    return;
  end if;
  -- 금액과 사람별 몫을 한 번에(줄어든 총액보다 큰 몫은 트리거가 총액으로 깎는다)
  update public.split_line set amount = coalesce(p_amount, amount), name = coalesce(nm, name),
      starter_amount = coalesce(p_starter, starter_amount)
    where id = l.id;
  perform public.split_touch(sp.id);
  old := public.split_lines_json(sp.id, l.id, l.amount);
  perform public.log_split_changes(sp.id, old);
  if nm is not null and nm is distinct from l.name then
    perform public.log_partner_change(sp.space_id, 'split', sp.id, 'name:' || l.id, l.name, l.name, nm, true, '/salary?view=plan');
  end if;
  perform public.sync_checklist(sp.id);
end;
$$;
revoke all on function public.split_line_set(uuid, bigint, text, text, text, boolean, bigint, text) from public, anon;
grant execute on function public.split_line_set(uuid, bigint, text, text, text, boolean, bigint, text) to authenticated;

-- ─────────────────────────── 6) save_template_lines: 줄 json의 art·new_goal.art ───────────────────────────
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
          ng->>'name', (l->>'amount')::bigint, (ng->>'owner')::uuid, ng->>'memo', sp.id, ng->>'art');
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
          p_clear_memo => (l ? 'memo') and (l->>'memo') is null, p_starter => (l->>'starter')::bigint,
          p_art => l->>'art');
        -- 누구 몫(초안에서 바꿨으면). 금액·이름을 저장한 뒤 맨 마지막(상대 몫이 되면 그 뒤로 못 고친다)
        if (l ? 'user_id') and (l->>'user_id')::uuid is distinct from
             (select user_id from public.split_line where id = lid) then
          perform public.split_line_set_owner(lid, (l->>'user_id')::uuid);
        end if;
      else
        lid := public.split_line_add(sp.id, 'custom', (l->>'amount')::bigint, l->>'name',
          (l->>'user_id')::uuid, null, l->>'category', l->>'memo', l->>'art');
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

-- ─────────────────────────── 7) save_split: 다시 넣는 지출 줄에 아이콘 남기기 ───────────────────────────
-- 정본 20270209090000의 save_split에 art(받은 값 → 없으면 지우기 전 같은 줄의 값)만 더한다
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
             'in_checklist', in_checklist, 'auto_pay', auto_pay, 'auto_day', auto_day, 'category', category,
             'art', art)), '[]'::jsonb)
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
    if (l->>'art') is not null and (k <> 'custom' or not public.pick_art_ok('spend', l->>'art')) then
      raise exception 'bad_art' using errcode = '22023';
    end if;
    if (l->>'category') is not null and k not in ('custom', 'living') then
      raise exception 'bad_category' using errcode = '22023';
    end if;
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, auto_pay, auto_day, category, art)
    values (
      split, sid, k, g, u, nm, (l->>'amount')::bigint, i,
      coalesce((l->>'in_checklist')::boolean, (prev->>'in_checklist')::boolean),
      coalesce((l->>'auto_pay')::boolean, (prev->>'auto_pay')::boolean),
      case when l ? 'auto_day' then (l->>'auto_day')::smallint else (prev->>'auto_day')::smallint end,
      case when l ? 'category' then l->>'category' else prev->>'category' end,
      -- 2026-12-18 직접 정하기 아이콘: 지출 줄만, 받은 값이 없으면 지우기 전 같은 줄의 값을 그대로
      case when k <> 'custom' then null when l ? 'art' then l->>'art' else prev->>'art' end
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


-- ─────────────────────────── 8) 템플릿 복사: 아이콘도 ───────────────────────────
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
                                   in_checklist, category, memo, art)
      select new_id, l.space_id, l.kind, l.goal_id, l.user_id, l.name, l.amount, l.sort,
             l.in_checklist, l.category, l.memo, l.art
        from public.split_line l where l.split_id = src.id;
  end if;
  return new_id;
end;
$$;

-- ─────────────────────────── 9) space_goals: 가린 저금은 아이콘도 가림 ───────────────────────────
create or replace function public.space_goals()
 RETURNS SETOF goal
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when x.partner and x.hidden
      then jsonb_populate_record(g, jsonb_build_object('name', '개인 저축·투자', 'template', 'custom', 'details', '{}'::jsonb,
        'photo_path', null, 'photo_preset', null, 'art', null) -- [확인 필요]
        || case when x.hidden then jsonb_build_object('target_amount', null, 'deadline', null, 'start_saved', 0,
             'other_held', 0, 'freed_lines', '[]'::jsonb, 'amount_estimated', false, 'deadline_estimated', false)
           else '{}'::jsonb end)
    else g
  end
  from public.goal g
  join public.couple_space s on s.id = g.space_id
  cross join lateral (select g.owner_user_id is not null and g.owner_user_id <> auth.uid() as partner,
                             public.saving_owner_hidden(g.space_id, g.owner_user_id) as hidden) x
  where public.is_space_member(g.space_id)
    and not (x.partner and s.couple_state = 'unlink_pending');
$function$;
