-- 2026-12-30 ‘없앤 개념 정리’: 알림 본문의 ‘모은 금액’(2026-12-17 없앤 개념) 문구를 뺀다.
-- 함수 본문은 최신 정의(send_month_us 20270117090000, send_progress_news 20270212090000)를 그대로 두고 문구만 바꿈.
-- 14 알림 표: 이번 달 우리 둘 “이번 달 수입 체크와 다가올 일정을 확인해 보세요”, 진행 소식 “{이름}, 이번 달 저축·투자를 확인해 보세요”.

create or replace function public.send_month_us(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  y date := today - 1;
  u public.app_user;
  sp public.couple_space;
  d smallint;
  mon date;
  key text;
  rid uuid;
  cnt integer := 0;
begin
  for u in select x.* from public.app_user x where public.month_us_for(x.id) loop
    select * into sp from public.couple_space where id = u.space_id;
    d := public.cycle_day(sp.id, case when true then null else u.id end);
    key := null;
    if d is null then
      if extract(day from today) = 1 then
        key := to_char(y, 'YYYY-MM');
      end if;
    else
      -- 어제의 달, 또는 앞당겨 어제(전 달 말일 근처)가 된 다음 달 월급날
      for k in 0..1 loop
        mon := (date_trunc('month', y) + make_interval(months => k))::date;
        if public.shifted_cycle_date(sp.id, d, extract(year from mon)::int, extract(month from mon)::int) = y then
          key := to_char(mon, 'YYYY-MM');
          exit;
        end if;
      end loop;
    end if;
    continue when key is null;
    rid := public.month_us_build_key(u.id, today, key);
    continue when rid is null;
    if public.push_kind_on(u.push_kinds, 'month_us') then
      perform public.notify(u.id, sp.id, 'month_us', '이번 달 우리 둘', -- [확인 필요] 14 month_us(2026-12-30 ‘모은 금액’ 뺌)
        '이번 달 수입 체크와 다가올 일정을 확인해 보세요', '/', 'users', null, 'month_us:' || u.id || ':' || key);
    end if;
    cnt := cnt + 1;
  end loop;
  return cnt;
end;
$function$;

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
        h.name || ', 이번 달 저축·투자를 확인해 보세요', '/', 'piggy-bank', null,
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
        h.name || ', 이번 달 저축·투자를 확인해 보세요', '/', 'piggy-bank', null,
        'progress:none:' || u.id || ':' || to_char(today, 'YYYY-MM'));
      cnt := cnt + 1;
      h := null;
    end loop;
  end if;
  return cnt;
end;
$function$;
