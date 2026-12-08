-- ADR 0013: ‘같이’ 줄의 사람별 금액과 사람별 월급날 확인 (2026-12-07 사용자 결정)
--
-- 계약
-- 1. `split_line.amount`는 **총액(둘의 합)** 그대로다. 여기에 **시작한 사람(`couple_space.created_by`) 몫**
--    `starter_amount` 한 칸만 더한다. 합류한 사람 몫 = `amount − starter_amount`.
--    `amount`를 쓰는 기존 코드(계획 합계, 미계획 금액, 월급 넘김 판정, 공유 이미지)는 그대로 돈다.
-- 2. 주인 있는 줄(`user_id` 있음)은 `starter_amount`를 쓰지 않는다(늘 `amount` 그대로, 주인 혼자 낸다).
-- 3. 확인 목록: ‘같이’ 줄(`user_id is null`)이고 공간에 두 사람이면 **사람마다 확인 줄 하나씩**을 만든다.
--    각자 자기 몫(`planned`)만 확인하고 둘 다 해야 그 줄이 끝난다(`checklist_restate`가 wait 유무로 이미 판정).
--    한 사람 공간(연결 해제 뒤 혼자 쓰기)은 지금처럼 한 줄(`user_id` null).
--    펼치는 규칙은 `pay_line_shares` 한 곳에 두고 `make_checklist`·`sync_checklist`가 같이 쓴다.
-- 4. 확인 권한(`pay_line_mine`)은 **바꾸지 않는다**: 지금 식이 `p_user is null or p_user = p_uid`라
--    확인 줄에 사람이 채워지면 그대로 ‘자기 몫만 확인’이 된다. `check_pay_line`·`confirm_payday` 몸통도 그대로.
-- 5. 모은 금액(`goal_saved`)은 `sum(coalesce(actual, planned))`라 사람별로 쪼개도 둘 다 확인하면 합이 같다.
-- 6. 이미 확인한 줄(`state <> 'wait'`)은 `sync_checklist`의 delete에 걸리지 않아 기록이 그대로 남고,
--    그 줄이 남아 있는 동안에는 같은 계획 줄의 사람별 줄을 새로 만들지 않는다(아래 dedupe의 `x.user_id is null`).

-- ── 1. 시작한 사람 몫 ────────────────────────────────────────────────
alter table public.split_line add column if not exists starter_amount bigint;

comment on column public.split_line.starter_amount is
  '‘같이’ 줄에서 시작한 사람(couple_space.created_by)이 낼 금액. 합류한 사람 몫 = amount − starter_amount. '
  '주인 있는 줄(user_id 있음)은 쓰지 않음(null). ADR 0013(2026-12-07)';

-- 기존 ‘같이’ 줄은 총액의 절반으로 채운다(출시 전이라 운영 데이터 없음).
-- 홀수 원이면 시작한 사람이 적은 쪽을 가진다(floor).
update public.split_line
  set starter_amount = amount / 2
  where user_id is null and starter_amount is null;

-- 0 ≤ starter_amount ≤ amount. 주인 있는 줄은 null
alter table public.split_line drop constraint if exists split_line_starter_amount_ck;
alter table public.split_line add constraint split_line_starter_amount_ck check (
  (user_id is not null and starter_amount is null)
  or (user_id is null and starter_amount is not null and starter_amount >= 0 and starter_amount <= amount)
) not valid;

-- ── 2. 새 줄에 기본값 채우기 ─────────────────────────────────────────
-- 앱이 사람별 몫을 주지 않고 ‘같이’ 줄을 만들면 절반으로, 주인 있는 줄이 되면 비운다.
-- 총액만 바뀌면 사람별 비율을 지킨다(반반이면 계속 반반, 3 : 2면 계속 3 : 2).
create or replace function public.split_line_starter_amount()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is not null then
    new.starter_amount := null;
    return new;
  end if;
  if new.starter_amount is null then
    new.starter_amount := new.amount / 2;
  elsif tg_op = 'UPDATE' and new.amount <> old.amount and new.starter_amount = old.starter_amount then
    new.starter_amount := case when old.amount = 0 then new.amount / 2
      else round(old.starter_amount::numeric * new.amount / old.amount)::bigint end;
  end if;
  if new.starter_amount > new.amount then
    new.starter_amount := new.amount;
  elsif new.starter_amount < 0 then
    new.starter_amount := 0;
  end if;
  return new;
end;
$$;

-- 저금 줄 주인을 채우는 트리거(split_line_saving_owner)보다 뒤에 돌아야 user_id를 보고 판단한다.
-- 이름이 뒤(starter > saving)라 같은 before 단계에서 뒤에 돈다.
drop trigger if exists split_line_starter_amount_t on public.split_line;
create trigger split_line_starter_amount_t
  before insert or update of amount, user_id, starter_amount, goal_id on public.split_line
  for each row execute function public.split_line_starter_amount();

-- ── 3. 확인 줄을 사람별로 펼치는 규칙 한 곳 ──────────────────────────
-- 두 사람 공간의 ‘같이’ 줄 → 사람마다 (사람, 그 사람 몫) 한 행.
-- 주인 있는 줄과 한 사람 공간 → (줄 주인, 총액) 한 행(지금과 같음).
create or replace function public.pay_line_shares(p_space uuid, p_user uuid, p_amount bigint, p_starter bigint)
returns table (who uuid, planned bigint)
language sql stable security definer set search_path = '' as $$
  with members as (
    select u.id,
           row_number() over (order by (u.id = sp.created_by) desc nulls last, u.id) as rn,
           count(*) over () as n
      from public.app_user u
      join public.couple_space sp on sp.id = u.space_id
     where u.space_id = p_space and u.status = 'active'
  )
  select m.id,
         case when m.rn = 1 then coalesce(p_starter, p_amount / 2)
              else p_amount - coalesce(p_starter, p_amount / 2) end
    from members m
   where p_user is null and m.n = 2
  union all
  select p_user, p_amount
   where p_user is not null
      or (select coalesce(max(n), 0) from members) <> 2;
$$;
revoke all on function public.pay_line_shares(uuid, uuid, bigint, bigint) from public, anon, authenticated;

-- ── 4. 확인 목록 만들기·맞추기를 사람별로 ────────────────────────────
-- 20270122090000_plan_templates.sql의 몸통을 그대로 두고 insert만 pay_line_shares로 펼침
create or replace function public.make_checklist(p_space uuid, p_owner uuid, p_today date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sid uuid := p_space;
  split uuid;
  from_ date;
  dday smallint;
  today date := coalesce(p_today, public.kst_today());
  base date := date_trunc('month', coalesce(p_today, public.kst_today()))::date;
  k integer;
  mon date;
  s date;
  e date;
  nom date;
  cl uuid;
begin
  select id, checklist_from into split, from_ from public.salary_split
    where space_id = sid and owner_user_id is not distinct from p_owner and is_active;
  if split is null then
    raise exception 'no_split' using errcode = '22023';
  end if;
  -- 날짜 없는 사람은 cycle_day가 null(계약 3)
  dday := public.cycle_day(sid, p_owner);
  if dday is null then
    return null;
  end if;
  -- 오늘 이전(오늘 포함) 가장 늦은 앞당긴 기준일. 다음 달 1일이 앞당겨져 이번 달 말일 근처가 될 수 있어 다음 달까지 봄
  for k in reverse 1..-1 loop
    mon := (base + make_interval(months => k))::date;
    s := public.shifted_cycle_date(sid, dday, extract(year from mon)::int, extract(month from mon)::int);
    exit when s <= today;
  end loop;
  nom := public.cycle_date(dday, extract(year from mon)::int, extract(month from mon)::int);
  e := public.shifted_cycle_date(sid, dday, extract(year from mon + interval '1 month')::int,
                                 extract(month from mon + interval '1 month')::int) - 1;

  -- 이미 있으면 그것(앞당기기 전 원래 날로 만든 이번 사이클 목록 포함)
  select id into cl from public.pay_checklist
    where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start between s and nom
    order by cycle_start limit 1;
  if cl is not null then
    return cl;
  end if;
  -- 첫 사이클 소급 없음(계약 2, D1): 월급 계획을 만들기 전에 시작한 사이클은 만들지 않음
  if from_ is not null and s < from_ then
    return null;
  end if;
  -- 관리 방식을 바꾼 달: 옛 방식 체크리스트가 아직 이번 사이클이면 그대로 두고 새 방식은 다음 월급날부터(20 ‘다시 계산되는 때’)
  if exists (
    select 1 from public.pay_checklist
    where space_id = sid and state <> 'closed' and cycle_end >= today
      and (owner_user_id is null) <> (p_owner is null)
  ) then
    return null;
  end if;
  -- 끝난 옛 방식 체크리스트도 닫음
  update public.pay_check_line set state = 'skipped'
    where state = 'wait' and checklist_id in (
      select id from public.pay_checklist
      where space_id = sid and (owner_user_id is null) <> (p_owner is null) and cycle_end < today);
  update public.pay_checklist set state = 'closed'
    where space_id = sid and (owner_user_id is null) <> (p_owner is null) and cycle_end < today and state <> 'closed';
  -- 원래 날로 끝을 잡아 둔 지난 목록은 앞당긴 날 전날에 끝(두 목록이 겹치지 않게)
  update public.pay_checklist set cycle_end = least(cycle_end, s - 1)
    where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start < s and cycle_end >= s;
  -- 2026-11-23 사용자 결정(W-02 135): 사이클이 넘어가도 지난 달 손 줄은 바로 ‘건너뜀’이 되지 않고 대기로 남아
  -- 다음 사이클 끝(late_check_until)까지 늦게 확인할 수 있음(07 4장). 늦은 확인 기간이 끝난 목록만 닫고, 남은 줄을 건너뜀으로
  update public.pay_check_line set state = 'skipped'
    where state = 'wait' and checklist_id in (
      select id from public.pay_checklist
      where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start < s
        and today > public.late_check_until(id));
  update public.pay_checklist set state = 'closed'
    where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start < s and state <> 'closed'
      and today > public.late_check_until(id);
  insert into public.pay_checklist (space_id, split_id, owner_user_id, cycle_start, cycle_end, label)
    values (sid, split, p_owner, s, e, extract(month from s)::int || '월 월급')
    returning id into cl;
  -- ‘체크리스트에 넣기’를 끈 줄은 빼고(D2), 자동 줄은 나가는 날을 기다림(F7)
  insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, user_id, name, planned, sort,
                                     auto, auto_due)
    select cl, sid, l.id, l.kind, l.goal_id, p.who, l.name, p.planned, l.sort,
      l.auto_pay, case when l.auto_pay then public.auto_due_date(s, e, l.auto_day) end
    from public.split_line l
    -- ADR 0013: ‘같이’ 줄은 사람마다 자기 몫 한 줄
    cross join lateral public.pay_line_shares(l.space_id, l.user_id, l.amount, l.starter_amount) p
    where l.split_id = split and l.in_checklist and p.planned > 0;
  -- 예약 작업보다 늦게 만들어졌어도 이미 나간 자동 줄은 바로 확인
  perform public.confirm_auto_lines(cl, today);
  return cl;
end;
$$;

create or replace function public.sync_checklist(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.pay_checklist;
  today date := public.kst_today();
begin
  select c0.* into c from public.pay_checklist c0
    join public.salary_split s on s.id = p_split and s.is_active
    where c0.space_id = s.space_id and c0.owner_user_id is not distinct from s.owner_user_id
      and c0.cycle_start <= today and c0.cycle_end >= today;
  if c.id is null then
    return;
  end if;
  delete from public.pay_check_line where checklist_id = c.id and state = 'wait';
  insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, user_id, name, planned, sort,
                                     auto, auto_due)
    select c.id, l.space_id, l.id, l.kind, l.goal_id, p.who, l.name, p.planned, l.sort,
      l.auto_pay, case when l.auto_pay then public.auto_due_date(c.cycle_start, c.cycle_end, l.auto_day) end
    from public.split_line l
    -- ADR 0013: ‘같이’ 줄은 사람마다 자기 몫 한 줄
    cross join lateral public.pay_line_shares(l.space_id, l.user_id, l.amount, l.starter_amount) p
    where l.split_id = p_split and l.in_checklist and p.planned > 0
      -- 이미 확인한 줄은 그대로 둔다. 사람이 채워진 줄은 그 사람 것만,
      -- 아직 쪼개지지 않은 옛 줄(user_id null)은 두 사람 몫을 모두 막는다(계약 6)
      and not exists (
        select 1 from public.pay_check_line x
        where x.checklist_id = c.id
          and (x.user_id is not distinct from p.who or x.user_id is null)
          and (x.split_line_id = l.id or (x.kind = l.kind
            and x.goal_id is not distinct from l.goal_id
            and x.name is not distinct from l.name)));
  -- 체크·못 함 줄도 월급 계획 순서로(2026-11-09 W-01 순서 바꾸기)
  update public.pay_check_line x set sort = l.sort
    from public.split_line l
    where x.checklist_id = c.id and x.split_line_id = l.id and l.split_id = p_split and x.sort <> l.sort;
  update public.pay_checklist set split_id = p_split where id = c.id;
  perform public.checklist_restate(c.id);
  perform public.confirm_auto_lines(c.id, today);
end;
$$;

-- ── 5. ‘같이’ 줄의 사람별 금액 저장 ──────────────────────────────────
-- 금액 칸이 ‘같이’ 줄에서 둘(내 몫·상대 몫)이 된다. 상대 몫은 총액 − 내 몫이라 칸 하나만 더 받는다.
-- 둘 다 고칠 수 있다(2026-12-07 사용자 결정 “같이 모으기 상태일 때는 남의 몫도 정하고 편집 가능”).
-- 옛 시그니처는 지우고 새로 만든다(20270121090000_line_memo.sql과 같은 방식).
drop function public.split_line_set(uuid, bigint, text, text, text, boolean);
create function public.split_line_set(p_line uuid, p_amount bigint default null, p_name text default null,
  p_category text default null, p_memo text default null, p_clear_memo boolean default false,
  p_starter bigint default null)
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
revoke all on function public.split_line_set(uuid, bigint, text, text, text, boolean, bigint) from public, anon;
grant execute on function public.split_line_set(uuid, bigint, text, text, text, boolean, bigint) to authenticated;
