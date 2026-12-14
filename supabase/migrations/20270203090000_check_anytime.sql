-- 2026-12-14 ADR 0014(사용자 결정 “체크는 언제든 가능하게(월급 전날 X)”): 확인 목록을 미리 만든다.
-- ① make_checklist: 첫 사이클을 소급하지 않는 것은 그대로지만, 그때 아무것도 만들지 않는 대신
--    **다가오는 사이클**의 목록을 만든다(cycle_start = 그 월 수입날, 오늘보다 뒤일 수 있음).
--    그래서 W-02의 ‘첫 월 수입날 전 미리 보기’ 대신 진짜 목록을 체크한다.
-- ② pay_auto_income: 월 수입날이 아직 오지 않은 목록(cycle_start > 오늘)에서는 자동 입금 기록을 넣지 않는다
--    (아직 들어오지 않은 돈이다). 날짜가 지난 뒤 첫 확인에서 평소처럼 한 번 넣는다.
-- 사이클 경계·늦은 확인·줄 주인·모은 금액 계산은 그대로다.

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
  -- 첫 사이클 소급 없음(계약 2, D1): 월급 계획을 만들기 전에 시작한 사이클은 만들지 않는다.
  -- 2026-12-14 ADR 0014(사용자 결정 ‘체크는 언제든’): 대신 **다가오는 사이클 목록을 미리 만든다**.
  -- cycle_start는 그대로 그 월 수입날이고, 날짜가 되기 전에도 그 줄을 체크할 수 있다
  if from_ is not null and s < from_ then
    mon := (mon + interval '1 month')::date;
    s := public.shifted_cycle_date(sid, dday, extract(year from mon)::int, extract(month from mon)::int);
    nom := public.cycle_date(dday, extract(year from mon)::int, extract(month from mon)::int);
    e := public.shifted_cycle_date(sid, dday, extract(year from mon + interval '1 month')::int,
                                   extract(month from mon + interval '1 month')::int) - 1;
    select id into cl from public.pay_checklist
      where space_id = sid and owner_user_id is not distinct from p_owner and cycle_start between s and nom
      order by cycle_start limit 1;
    if cl is not null then
      return cl;
    end if;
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

-- ② 아직 월 수입날이 오지 않은 사이클에서는 자동 입금 기록 없음(ADR 0014 결정 2)
create or replace function public.pay_auto_income(p_checklist uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  c public.pay_checklist;
  u record;
  on_ date;
  n integer := 0;
begin
  select * into c from public.pay_checklist where id = p_checklist for update;
  if c.id is null or c.auto_income_at is not null then
    return 0;
  end if;
  -- 미리 체크한 것(월 수입날 전)은 기록하지 않는다. 날짜가 지난 뒤 첫 확인에서 넣는다
  if c.cycle_start > public.kst_today() then
    return 0;
  end if;
  on_ := least(c.cycle_start, public.kst_today());
  for u in
    select a.id, a.monthly_income from public.app_user a
    where a.space_id = c.space_id and a.status = 'active'
      and (c.owner_user_id is null or a.id = c.owner_user_id)
      and coalesce(a.monthly_income, 0) > 0
  loop
    if not exists (select 1 from public.money_in m
        where m.owner_user_id = u.id and m.source = 'payday_auto' and m.received_on = on_) then
      insert into public.money_in (space_id, owner_user_id, amount, received_on, kind, source)
        values (c.space_id, u.id, u.monthly_income, on_, 'salary', 'payday_auto');
      n := n + 1;
    end if;
  end loop;
  if n > 0 then
    update public.pay_checklist set auto_income_at = now() where id = c.id;
  end if;
  return n;
end;
$$;
revoke all on function public.pay_auto_income(uuid) from public, anon, authenticated;
