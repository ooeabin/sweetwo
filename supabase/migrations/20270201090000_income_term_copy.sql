-- 2026-12-14 사용자 결정 ‘월급 → 월 수입’ 전면 교체(docs/spec/README.md 용어): 서버가 만드는
-- 사용자 문구(알림 제목·본문, 활동 기록 한 줄, 주간 메일)의 ‘월급’을 ‘월 수입’으로 바꾼다.
-- 20261223090000_saving_term_copy.sql과 같은 방식: **현재 정의만** create or replace로 다시 쓰고,
-- 옛 마이그레이션 파일과 이미 보낸 알림 행(notification.title 등)은 고치지 않는다. 문구만 바뀌고 로직은 그대로다.
-- 앱 쪽 같은 말은 같은 PR의 features/*/copy.ts에서 바꿨다. 코드·기획서 안 말(pay_checklist.label ‘11월 월급’,
-- kind·topic 값, 주석)은 사용자에게 보이지 않아 그대로 둔다. 부르지 않는 함수(notify_first_goal —
-- 트리거는 20270130090000에서 없앰, nudge_starter — api가 부르지 않음)도 2단계 삭제 대상이라 그대로 둔다.


-- partner_change_title (최신 정의: 20270115090000_relation_dates.sql)
CREATE OR REPLACE FUNCTION public.partner_change_title(p_topic text, p_noun text, who text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(nullif(who, '') || '님이', '파트너가') || ' ' || case
    when p_topic = 'split' then '월 수입 계획을 바꿨어요'
    when p_topic = 'income' then '월 수입을 바꿨어요' -- [확인 필요]
    when p_topic in ('goal', 'goal_meta', 'goal_move') then p_noun || ' 저축·투자를 바꿨어요' -- [확인 필요] 2026-11-09 사용자에게는 ‘저금’
    when p_topic = 'asset' then '자산을 바꿨어요' -- [확인 필요] 2026-11-09 ‘우리 자산’ 대신
    when p_topic = 'care' then '경조사·기념일을 바꿨어요' -- [확인 필요] 2026-11-15 3차 검토(제목 ‘경조사·기념일’)
    when p_topic = 'cycle_day' then '월 수입날 확인 목록 만드는 날을 바꿨어요' -- [확인 필요] 2026-11-15 3차 검토
    when p_topic = 'couple' then '두 사람 정보를 바꿨어요' -- [확인 필요] 2026-11-30 연애 중도 날짜를 넣음
    else '바꿨어요' end;
$function$;


-- partner_change_line (최신 정의: 20270123090000_template_change_line.sql)
create or replace function public.partner_change_line(p_topic text, p_field text, p_noun text, p_before text, p_after text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_topic = 'split' and p_field = 'order' then '월 수입 계획 순서를 바꿨어요' -- [확인 필요] 2026-11-09 W-01 편집
    -- 2026-12-03 ADR 0012: 이번 달 쓰는 템플릿 바꾸기(금액 줄보다 먼저 봐야 함)
    when p_topic = 'split' and p_field = 'template' then
      '이번 달 템플릿 ' || coalesce(nullif(p_before, ''), '없음') || ' → ' || coalesce(nullif(p_after, ''), '없음')
    when p_topic = 'split' and p_field like 'name:%' then '이름 ' || coalesce(p_before, '') || ' → ' || coalesce(p_after, '') -- [확인 필요]
    when p_topic = 'split' then p_noun || ' ' || coalesce(p_before, '0원') || ' → ' || coalesce(p_after, '0원')
    when p_topic = 'income' then coalesce(p_before, '0원') || ' → ' || coalesce(p_after, '0원')
    when p_topic in ('goal', 'goal_meta') and p_field = 'deleted' then '저축·투자를 지웠어요' -- [확인 필요] 2026-11-09
    when p_topic in ('goal', 'goal_meta') and p_field = 'restored' then '저축·투자를 되살렸어요' -- [확인 필요] 2026-11-09
    when p_topic = 'goal_meta' and p_field = 'added' then '저축·투자를 추가했어요' -- [확인 필요] 2026-11-09
    when p_topic = 'goal_meta' and p_field = 'closed' then
      case when p_after = '0' then '다시 모으기로 했어요' else '그만 모으기로 했어요' end -- [확인 필요]
    when p_topic = 'goal_meta' and p_field = 'order' then '목표 순서를 바꿨어요' -- (예전 기록)
    when p_topic = 'goal_meta' and p_field = 'photo' then '목표 사진을 바꿨어요' -- (예전 기록)
    when p_topic in ('goal', 'goal_meta') then
      case p_field when 'amount' then '목표 금액' when 'deadline' then '기한' when 'name' then '이름'
        when 'status' then '상태' when 'kind' then '형태' when 'owner' then '종류' else p_field end
      || ' ' || coalesce(p_before, '없음') || ' → ' || coalesce(p_after, '없음')
    when p_topic = 'goal_move' then coalesce(p_after, '') -- (예전 기록)
    when p_topic = 'asset' and p_field = 'amount_hidden' then '개인 자산 금액이 바뀌었어요'
    when p_topic = 'asset' and p_field = 'amount' then p_noun || ' ' || p_before || ' → ' || p_after
    when p_topic = 'asset' and p_field = 'added' then p_noun || ' 추가' -- [확인 필요]
    when p_topic = 'asset' and p_field = 'deleted' then p_noun || ' 삭제' -- [확인 필요]
    when p_topic = 'asset' and p_field = 'restored' then p_noun || ' 되살림' -- [확인 필요]
    when p_topic = 'care' and p_field = 'added' then p_noun || ' 추가' -- [확인 필요]
    when p_topic = 'care' then p_noun || ' 메모' -- [확인 필요]
    when p_topic = 'cycle_day' then '월 수입날 확인 목록 만드는 날 ' || p_before || ' → ' || p_after -- [확인 필요] 2026-11-15 3차 검토
    when p_topic = 'couple' then
      case p_field when 'marriage' then '두 사람 사이' when 'dating_date' then '연애를 시작한 날' else '결혼한 날' end -- 2026-11-30
      || ' ' || coalesce(p_before, '없음') || ' → ' || coalesce(p_after, '없음') -- [확인 필요]
    else p_noun
  end;
$$;


-- check_pay_line (최신 정의: 20261224090000_auto_salary_income.sql)
CREATE OR REPLACE FUNCTION public.check_pay_line(p_line uuid, p_state text, p_actual bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  today date := public.kst_today();
  l public.pay_check_line;
  c public.pay_checklist;
  late_ boolean;
  manual_before integer;
  manual_after integer;
  who text := (select nickname from public.app_user where id = auth.uid());
  other uuid;
  mixed boolean;
  to_state text;
begin
  select * into l from public.pay_check_line where id = p_line for update;
  if l.id is null or l.space_id is distinct from sid then
    raise exception 'no_line' using errcode = '42501';
  end if;
  select * into c from public.pay_checklist where id = l.checklist_id;
  -- 2026-11-03 대신 체크 없앰: 각자 모드 체크리스트는 주인만 체크(합쳐서 모드 공동 체크리스트는 둘 다)
  if c.owner_user_id is not null and c.owner_user_id <> uid then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  -- 합쳐서 용돈 줄은 그 주인만(B7, 한 사람 관리형은 관리하는 사람도). 한 사람 관리형 관리하지 않는 쪽은 자기 줄만(2026-11-13 UX B H2)
  if c.owner_user_id is null and not public.pay_line_mine(l.kind::text, l.user_id, null, c.space_id, uid) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  late_ := c.cycle_end < today;
  if (late_ and today > public.late_check_until(c.id)) or (not late_ and c.state = 'closed') then
    raise exception 'closed' using errcode = '22023';
  end if;
  if p_state not in ('checked', 'wait', 'skipped') then
    raise exception 'bad_state' using errcode = '22023';
  end if;
  -- 남이 체크한 줄(자동 확인 줄은 checked_by가 없어 고칠 수 있음)
  if p_state = 'checked' and l.state = 'checked' and l.checked_by is not null and l.checked_by <> uid then
    raise exception 'already_checked' using errcode = 'P0001';
  end if;
  if p_actual is not null and (p_actual < 0 or p_actual > 99999999999) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  select count(*) filter (where state = 'wait' and not auto) into manual_before
    from public.pay_check_line where checklist_id = c.id;
  to_state := case when p_state = 'checked' and p_actual = 0 then 'skipped'
                   when p_state = 'wait' and (late_ or c.state = 'closed') then 'skipped'
                   else p_state end;
  update public.pay_check_line set
    state = to_state,
    actual = case when p_state = 'checked' and p_actual is not null and p_actual > 0 then p_actual end,
    checked_by = case when to_state = 'wait' or (p_state = 'wait' and late_) then null else uid end,
    checked_at = case when to_state = 'wait' or (p_state = 'wait' and late_) then null else now() end,
    on_behalf = false,
    late = late_ and p_state <> 'wait'
  where id = p_line
  returning * into l;
  perform public.checklist_restate(c.id);
  -- 2026-11-20: 확인·건너뜀·다른 금액이면(체크를 푸는 것은 아님) 그 사이클 월급을 수입 기록으로 한 번 넣음
  if p_state <> 'wait' then
    perform public.pay_auto_income(c.id);
  end if;
  select count(*) filter (where state = 'wait' and not auto) into manual_after
    from public.pay_check_line where checklist_id = c.id;

  -- 파트너 체크 다 함(14, 인앱만, B2): 각자 모드에서 주인이 마지막 손 줄을 끝냈을 때 상대에게, 사이클마다 한 번.
  -- 자동 확인으로는 없음. ‘건너뜀’이 섞이면 “마쳤어요”, 모두 체크면 “다 했어요”(2026-11-12 D4)
  if not late_ and manual_before > 0 and manual_after = 0 and c.owner_user_id = uid then
    select id into other from public.app_user
      where space_id = c.space_id and status = 'active' and id <> uid limit 1;
    if other is not null then
      mixed := exists (select 1 from public.pay_check_line where checklist_id = c.id and state = 'skipped');
      perform public.notify(other, c.space_id, 'partner_done',
        coalesce(who || '님이', '파트너가') || ' ' || public.md_label(c.cycle_start) || ' 월 수입 확인을 마쳤어요', -- [확인 필요] 14 v2.2 표(2026-11-13 UX B)
        null, '/salary?who=' || uid, null, uid, 'done:' || c.id);
    end if;
  end if;
  -- 2026-11-09: 체크를 풀거나 못 함으로 바꿔 모은 금액이 목표 금액 아래로 내려가면 달성을 되돌림
  if l.kind = 'saving' and l.goal_id is not null then
    perform public.saving_unachieve(l.goal_id);
  end if;
end;
$function$;


-- confirm_payday (최신 정의: 20261224090000_auto_salary_income.sql)
CREATE OR REPLACE FUNCTION public.confirm_payday(p_checklist uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  today date := public.kst_today();
  c public.pay_checklist;
  late_ boolean;
  n integer;
  manual_before integer;
  manual_after integer;
  who text := (select nickname from public.app_user where id = auth.uid());
  other uuid;
  mixed boolean;
begin
  select * into c from public.pay_checklist where id = p_checklist for update;
  if c.id is null or c.space_id is distinct from sid then
    raise exception 'no_checklist' using errcode = '42501';
  end if;
  if c.owner_user_id is not null and c.owner_user_id <> uid then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if (select couple_state from public.couple_space where id = sid) = 'unlink_pending' and c.owner_user_id is null then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  late_ := c.cycle_end < today;
  if (late_ and today > public.late_check_until(c.id)) or (not late_ and c.state = 'closed') then
    raise exception 'closed' using errcode = '22023';
  end if;
  select count(*) filter (where state = 'wait' and not auto) into manual_before
    from public.pay_check_line where checklist_id = c.id;
  -- 남은 손 줄: 지금 사이클은 wait, 지난 사이클은 닫을 때 서버가 건너뜀으로 바꾼 줄(checked_by 없음)도
  update public.pay_check_line set state = 'checked', actual = null, checked_by = uid, checked_at = now(),
      on_behalf = false, late = late_
    where checklist_id = c.id and not auto
      and (state = 'wait' or (late_ and state = 'skipped' and checked_by is null))
      and public.pay_line_mine(kind::text, user_id, c.owner_user_id, c.space_id, uid);
  get diagnostics n = row_count;
  update public.pay_checklist set confirmed_at = now(), confirmed_by = uid where id = c.id;
  perform public.checklist_restate(c.id);
  -- 2026-11-20: 사람이 확인한 순간 그 사이클 월급을 수입 기록으로 한 번 넣음(자동 확인은 이 함수를 안 지남)
  perform public.pay_auto_income(c.id);
  select count(*) filter (where state = 'wait' and not auto) into manual_after
    from public.pay_check_line where checklist_id = c.id;
  if not late_ and manual_before > 0 and manual_after = 0 and c.owner_user_id = uid then
    select id into other from public.app_user
      where space_id = c.space_id and status = 'active' and id <> uid limit 1;
    if other is not null then
      mixed := exists (select 1 from public.pay_check_line where checklist_id = c.id and state = 'skipped');
      perform public.notify(other, c.space_id, 'partner_done',
        coalesce(who || '님이', '파트너가') || ' ' || public.md_label(c.cycle_start) || ' 월 수입 확인을 마쳤어요', -- [확인 필요] 14 v2.2 표(2026-11-13 UX B ‘체크’ 말 없앰)
        null, '/salary?who=' || uid, null, uid, 'done:' || c.id);
    end if;
  end if;
  return n;
end;
$function$;


-- send_morning_notifications (최신 정의: 20261217090000_r3_server_copy.sql)
CREATE OR REPLACE FUNCTION public.send_morning_notifications(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  c public.care_day;
  cl public.pay_checklist;
  a public.asset;
  iv public.invite;
  sp public.couple_space;
  u public.app_user;
  d date;
  n integer;
  title text;
  cnt integer := 0;
begin
  -- 경조사: 두 사람 모두(미합류면 있는 사람). 서프라이즈는 재기획으로 새로 안 만들지만 남은 것은 만든 사람만, OS 알림 숨김
  for c in
    select x.* from public.care_day x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.deleted_at is null and coalesce(array_length(x.alerts, 1), 0) > 0
  loop
    d := public.care_next_date(c, today);
    continue when d is null;
    n := d - today;
    continue when not (n = any (c.alerts));
    title := case n
      when 0 then '오늘은 ' || public.ko_is(c.name)
      when 7 then public.ko_subj(c.name) || ' 일주일 남았어요'
      when 14 then public.ko_subj(c.name) || ' 2주 남았어요'
      when 30 then public.ko_subj(c.name) || ' 한 달 남았어요'
      else public.ko_subj(c.name) || ' ' || n || '일 남았어요' end;
    for u in
      select x.* from public.app_user x
      where x.space_id = c.space_id and x.status = 'active' and (not c.secret or x.id = c.created_by)
    loop
      perform public.notify(
        u.id, c.space_id, 'care_day', title, case when n = 7 then '준비는 어떻게 되고 있나요?' end,
        '/calendar/day/' || c.id, 'gift', null,
        'care:' || c.id || ':' || d || ':' || n || ':' || u.id,
        case when c.secret then '경조사·기념일 알림이 있어요' end, c.secret);
      cnt := cnt + 1;
    end loop;
  end loop;

  -- 월급날: 오늘 시작한 체크리스트의 주인(합쳐서 = 둘 다). v2.2: 그 사람이 확인을 맡은 손 줄(pay_line_mine)이 1개 이상일 때만(F8).
  -- 한 사람 관리형 관리하지 않는 쪽은 관리하는 사람 줄로는 받지 않음(2026-11-13 UX B H2). 없으면 진행 소식(send_progress_news)
  for cl in
    select x.* from public.pay_checklist x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.cycle_start = today and x.state <> 'closed'
      and exists (select 1 from public.pay_check_line l where l.checklist_id = x.id and not l.auto)
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = cl.space_id and x.status = 'active' and (cl.owner_user_id is null or x.id = cl.owner_user_id)
    loop
      continue when not exists (select 1 from public.pay_check_line l
        where l.checklist_id = cl.id and not l.auto and public.pay_line_mine(l.kind::text, l.user_id, cl.owner_user_id, cl.space_id, u.id));
      perform public.notify(u.id, cl.space_id, 'payday', '오늘은 월 수입날이에요',
        '계획대로 됐는지 한 번만 확인해 주세요', -- [확인 필요] v2.2 7-2
        '/salary', 'calendar-check', null, 'payday:' || cl.id || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end loop;

  -- 만기 D-60(명의자, 공동 명의면 둘 다) / 전세 계약 만기 6개월 전(둘 다)
  for a in
    select x.* from public.asset x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.deleted_at is null and x.status = 'held' and x.side = 'asset' and x.maturity_date is not null
      and ((x.kind = 'deposit_money' and x.maturity_date = (today + interval '6 months')::date)
        or (x.kind <> 'deposit_money' and x.maturity_date = today + 60))
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = a.space_id and x.status = 'active'
        and (a.kind = 'deposit_money' or a.owner <> 'person' or x.id = a.owner_user_id)
    loop
      if a.kind = 'deposit_money' then
        perform public.notify(u.id, a.space_id, 'jeonse_end', '전세 계약이 6개월 뒤 끝나요',
          '연장할지, 이사나 매수할지 정해 볼까요?', '/assets/' || a.id, 'house', null,
          'jeonse:' || a.id || ':' || a.maturity_date || ':' || u.id);
      else
        perform public.notify(u.id, a.space_id, 'maturity', public.ko_subj(a.name) || ' 두 달 뒤 만기예요', null,
          '/assets/' || a.id, 'piggy-bank', null, 'maturity:' || a.id || ':' || a.maturity_date || ':' || u.id);
      end if;
      cnt := cnt + 1;
    end loop;
  end loop;

  -- 만기일 당일: 만기된 돈 정리(F-04a) → 명의자(공동 명의면 둘 다). 전세 보증금은 빼고
  for a in
    select x.* from public.asset x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.deleted_at is null and x.status = 'held' and x.side = 'asset'
      and x.kind <> 'deposit_money' and x.maturity_date = today
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = a.space_id and x.status = 'active' and (a.owner <> 'person' or x.id = a.owner_user_id)
    loop
      perform public.notify(u.id, a.space_id, 'matured', public.ko_subj(a.name) || ' 만기됐어요',
        '어디로 옮겼는지 알려 주세요', '/assets/' || a.id || '/matured', 'piggy-bank', null,
        'matured:' || a.id || ':' || a.maturity_date || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end loop;

  -- 연말정산 준비: 1월 둘째 주 월요일(8~14일 월요일), 결혼한 부부 두 사람 → 체크리스트 ‘연말정산’ 항목
  if extract(month from today) = 1 and extract(isodow from today) = 1 and extract(day from today) between 8 and 14 then
    for u in
      select x.* from public.app_user x
      join public.couple_space s on s.id = x.space_id and s.deleted_at is null and s.marriage_status = 'married'
      where x.status = 'active'
    loop
      perform public.notify(u.id, u.space_id, 'year_end_tax', '연말정산을 준비할 때예요',
        '공제를 누구에게 모을지 정해 볼까요?', '/settings/guides/check/year-end-tax', 'receipt', null,
        'tax:' || u.space_id || ':' || extract(year from today)::int || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end if;

  -- 초대 코드: 만료 3일·1일 전 리마인드, 만료 다음 날(아직 합류 전일 때만, 가장 최근 코드만)
  for iv in
    select distinct on (x.space_id) x.* from public.invite x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null and s.couple_state = 'not_joined'
    where x.used_at is null and x.created_by is not null
    order by x.space_id, x.created_at desc
  loop
    -- 누군가 합류하는 중(코드를 잡아 둠)이면 보내지 않음(D1)
    continue when iv.used_by is not null or (iv.reserved_by is not null and iv.reserved_until > now());
    select * into sp from public.couple_space where id = iv.space_id;
    n := (iv.expires_at at time zone 'Asia/Seoul')::date - today;
    if n in (3, 1) then
      perform public.notify(iv.created_by, iv.space_id, 'invite_remind', '초대 코드가 ' || n || '일 뒤 만료돼요',
        coalesce(sp.partner_nickname || '님에게', '파트너에게') || ' 다시 보내 볼까요?',
        '/settings/couple', 'user-plus', null, 'invite:' || iv.id || ':remind:' || n);
      cnt := cnt + 1;
    elsif n = -1 then
      perform public.notify(iv.created_by, iv.space_id, 'invite_expired', '초대 코드가 만료됐어요',
        '새 코드를 만들어 다시 보낼까요?', '/settings/couple', 'user-plus', null, 'invite:' || iv.id || ':expired');
      cnt := cnt + 1;
    end if;
  end loop;
  return cnt;
end;
$function$;


-- send_evening_notifications (최신 정의: 20261212090000_ux_b_home_notify.sql)
CREATE OR REPLACE FUNCTION public.send_evening_notifications(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  cl public.pay_checklist;
  u public.app_user;
  left_n integer;
  cnt integer := 0;
begin
  for cl in
    select x.* from public.pay_checklist x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    where x.cycle_end - 2 = today and x.state = 'open'
  loop
    for u in
      select x.* from public.app_user x
      where x.space_id = cl.space_id and x.status = 'active' and (cl.owner_user_id is null or x.id = cl.owner_user_id)
    loop
      -- 그 사람이 확인을 맡은 손 줄만(pay_line_mine: 합쳐서 남의 용돈 줄 빼고, 한 사람 관리형 관리하지 않는 쪽은 자기 줄만)
      select count(*) into left_n from public.pay_check_line l
        where l.checklist_id = cl.id and l.state = 'wait' and not l.auto
          and public.pay_line_mine(l.kind::text, l.user_id, cl.owner_user_id, cl.space_id, u.id);
      continue when left_n = 0;
      -- 2026-11-12 D3: 알림이 가리킨 체크리스트만 W-05에(기간이 지났거나 끝난 사이클이면 앱이 W-02로)
      perform public.notify(u.id, cl.space_id, 'review_due',
        public.md_label(cl.cycle_start) || ' 월 수입에서 확인할 게 ' || left_n || '개 남았어요', null, -- [확인 필요] v2.2 7-2
        '/salary/review?checklist=' || cl.id, 'clipboard-text', null, 'review:' || cl.id || ':' || u.id);
      cnt := cnt + 1;
    end loop;
  end loop;
  return cnt;
end;
$function$;


-- send_progress_news (최신 정의: 20270117090000_joint_only_step2.sql)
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
        h.name || ', 목표 금액의 ' || h.pct || '%까지 모았어요', '/', 'piggy-bank', null,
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
        h.name || ', 목표 금액의 ' || h.pct || '%까지 모았어요', '/', 'piggy-bank', null,
        'progress:none:' || u.id || ':' || to_char(today, 'YYYY-MM'));
      cnt := cnt + 1;
      h := null;
    end loop;
  end if;
  return cnt;
end;
$function$;


-- apply_salary_change_row (최신 정의: 20270117090000_joint_only_step2.sql)
create or replace function public.apply_salary_change_row(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c public.salary_change;
  u public.app_user;
begin
  select * into c from public.salary_change where id = p_id and applied_at is null and cancelled_at is null for update;
  if c.id is null then
    return false;
  end if;
  select * into u from public.app_user where id = c.user_id and status = 'active';
  if u.id is null or u.space_id is distinct from c.space_id then
    return false;
  end if;
  update public.salary_change set applied_at = now(), revert_amount = coalesce(u.monthly_income, 0) where id = c.id;
  update public.app_user set monthly_income = c.amount where id = c.user_id;
  perform public.notify(c.user_id, c.space_id, 'salary_changed', '월 수입이 바뀌었어요. 월 수입 계획을 다시 맞춰 볼까요?', -- [확인 필요] 4-3 6번
    null, '/salary?view=plan', 'wallet', null, 'salary_changed:' || c.id || ':' || c.user_id);
  if exists (select 1 from public.couple_space s where s.id = c.space_id and true
               and s.couple_state = 'connected') then
    perform public.notify(x.id, c.space_id, 'salary_changed',
        coalesce(u.nickname || '님', '파트너') || ' 월 수입이 바뀌었어요. 월 수입 계획을 다시 맞춰 볼까요?', -- [확인 필요]
        null, '/salary?view=plan', 'wallet', c.user_id, 'salary_changed:' || c.id || ':' || x.id)
      from public.app_user x where x.space_id = c.space_id and x.id <> c.user_id and x.status = 'active';
  end if;
  return true;
end;
$function$;


-- apply_salary_changes (최신 정의: 20261208090000_v22_followups.sql)
create or replace function public.apply_salary_changes(p_today date default null, p_user uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  today date := coalesce(p_today, public.kst_today());
  c public.salary_change;
  cnt integer := 0;
begin
  for c in
    select x.* from public.salary_change x
    where x.applied_at is null and x.cancelled_at is null and (p_user is null or x.user_id = p_user)
      and public.salary_change_day(x.user_id, x.effective_from) <= today
    order by x.effective_from, x.created_at
  loop
    if public.apply_salary_change_row(c.id) then
      cnt := cnt + 1;
    end if;
  end loop;
  for c in
    select x.* from public.salary_change x
    where x.applied_at is not null and x.reverted_at is null and x.cancelled_at is null and x.until_month is not null
      and (p_user is null or x.user_id = p_user)
      and public.salary_change_day(x.user_id, (x.until_month + interval '1 month')::date) <= today
  loop
    update public.salary_change set reverted_at = now() where id = c.id;
    if not exists (select 1 from public.salary_change y where y.user_id = c.user_id and y.applied_at > c.applied_at
                     and y.cancelled_at is null) then
      update public.app_user set monthly_income = c.revert_amount where id = c.user_id and status = 'active';
      perform public.notify(c.user_id, c.space_id, 'salary_changed', '월 수입이 바뀌었어요. 월 수입 계획을 다시 맞춰 볼까요?', -- [확인 필요]
        null, '/salary?view=plan', 'wallet', null, 'salary_changed:' || c.id || ':revert');
    end if;
    cnt := cnt + 1;
  end loop;
  return cnt;
end;
$$;


-- weekly_mail_body (최신 정의: 20261126090000_s10_noti.sql)
CREATE OR REPLACE FUNCTION public.weekly_mail_body(p_receiver uuid, p_actor uuid, p_today date)
 RETURNS TABLE(body_text text, body_html text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me public.app_user;
  who text := coalesce(nullif((select nickname from public.app_user where id = p_actor), '') || '님이', '파트너가');
  lines text[];
  checks text[];
  todo text;
  open_url text := 'https://sweetwo.kr/n';
  settings_url text := 'https://sweetwo.kr/n/settings';
begin
  select * into me from public.app_user where id = p_receiver;
  with w as (
    select c.* from public.partner_change c
    where c.receiver_id = p_receiver and c.actor_id = p_actor
      and (c.created_at at time zone 'Asia/Seoul')::date between p_today - 7 and p_today - 1
  ),
  m as (
    select w.topic, w.ref_id, w.field, min(w.id) as first_id,
      (array_agg(w.noun order by w.id desc))[1] as noun,
      (array_agg(w.before_v order by w.id))[1] as b, (array_agg(w.after_v order by w.id desc))[1] as a
    from w group by w.topic, w.ref_id, w.field
  )
  select array_agg(public.partner_change_line(m.topic, m.field, m.noun, m.b, m.a) order by m.first_id)
    into lines
  from (select * from m where m.b is distinct from m.a order by m.first_id limit 20) m;

  -- 이번 달 월급: 지금 사이클 체크리스트마다 “10월 월급(찬우) 5개 중 2개 완료” [확인 필요]
  select array_agg(
      c.label || case when c.owner_user_id is not null
        then '(' || coalesce((select nickname from public.app_user where id = c.owner_user_id), '') || ')' else '' end
      || ' ' || (select count(*) from public.pay_check_line l where l.checklist_id = c.id) || '개 중 '
      || (select count(*) from public.pay_check_line l where l.checklist_id = c.id and l.state = 'checked') || '개 완료'
      order by c.owner_user_id nulls first)
    into checks
  from public.pay_checklist c
  where c.space_id = me.space_id and c.state <> 'closed' and c.cycle_start <= p_today and c.cycle_end >= p_today;

  -- 남은 할 일: 내 월말 확인(다음 월급날 3일 전부터, 체크 안 한 줄이 있을 때)
  select c.label || '에서 체크 안 한 게 ' || count(l.id) || '개 있어요'
    into todo
  from public.pay_checklist c
  join public.pay_check_line l on l.checklist_id = c.id and l.state = 'wait'
  where c.space_id = me.space_id and c.state = 'open' and c.cycle_end >= p_today and c.cycle_end - 2 <= p_today
    and (c.owner_user_id is null or c.owner_user_id = p_receiver)
  group by c.id, c.label
  limit 1;

  body_text := concat_ws(E'\n',
    who || ' 바꾼 것',
    array_to_string(array(select '- ' || x from unnest(lines) x), E'\n'),
    case when checks is not null then E'\n이번 달 월 수입\n' || array_to_string(array(select '- ' || x from unnest(checks) x), E'\n') end,
    case when todo is not null then E'\n남은 할 일\n- ' || todo end,
    E'\n앱에서 보기: ' || open_url,
    '알림 설정: ' || settings_url);
  body_html := concat(
    '<p><b>', public.html_esc(who), ' 바꾼 것</b></p><ul>',
    (select string_agg('<li>' || public.html_esc(x) || '</li>', '') from unnest(lines) x),
    '</ul>',
    case when checks is not null then '<p><b>이번 달 월 수입</b></p><ul>'
      || (select string_agg('<li>' || public.html_esc(x) || '</li>', '') from unnest(checks) x) || '</ul>' end,
    case when todo is not null then '<p><b>남은 할 일</b></p><ul><li>' || public.html_esc(todo) || '</li></ul>' end,
    '<p><a href="', open_url, '">앱에서 보기</a></p>',
    '<p><a href="', settings_url, '">알림 설정</a></p>');
  return next;
end;
$function$;


-- notify_joined (최신 정의: 20270117090000_joint_only_step2.sql)
create or replace function public.notify_joined()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  joiner public.app_user;
begin
  if old.couple_state = 'not_joined' and new.couple_state = 'connected' then
    select * into joiner from public.app_user
      where space_id = new.id and status = 'active' and id <> new.created_by limit 1;
    if joiner.id is null or new.created_by is null then return new; end if;
    perform public.notify(
      new.created_by, new.id, 'partner_joined',
      coalesce(coalesce(joiner.nickname, new.partner_nickname) || '님이', '파트너가') || ' 합류했어요',
      -- 2026-11-13 UX B M4: 합류한 사람이 실제로 보여 주는 만큼만(같이 계열·모두 = 월급 계획과 저금, 저금만, 했어요만) [확인 필요]
      case
        when true then '이제 월 수입 계획과 저축·투자를 같이 봐요'
      end, '/', null, joiner.id, 'joined:' || new.id || ':' || joiner.id);
  end if;
  return new;
end;
$function$;


-- inquiry_copy_mail (최신 정의: 20261217090000_r3_server_copy.sql)
create or replace function public.inquiry_copy_mail()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.inquiry;
  first boolean;
  label text;
  link text;
  t text;
begin
  if new.author <> 'user' then
    return new;
  end if;
  select * into q from public.inquiry where id = new.inquiry_id;
  if q.id is null or q.channel <> 'app' then
    return new;
  end if;
  first := not exists (select 1 from public.inquiry_message m where m.inquiry_id = q.id and m.id <> new.id);
  label := case q.category
    when 'account' then '계정·로그인' when 'couple' then '커플 연결' when 'calc' then '월 수입 계획·월 수입날 확인 목록'
    when 'sync' then '동기화' when 'billing' then '결제·환불' when 'privacy' then '개인정보' else '기타' end;
  link := 'https://ops.sweetwo.kr/inquiries/' || q.id;
  t := concat_ws(E'\n', '앱에서 온 문의예요. 답변은 어드민에서 써 주세요.', '문의 번호: ' || q.no, '분류: ' || label,
    '', new.body, '', '어드민에서 보기: ' || link);
  insert into public.mail_outbox (user_id, to_email, kind, subject, body_text, body_html, capped, dedupe, headers)
  values (q.user_id, 'help@sweetwo.kr', 'inquiry_copy',
    '[' || q.no || '] ' || case when first then '앱 문의 사본' else '앱 문의 덧붙임' end,
    t,
    concat('<p>앱에서 온 문의예요. 답변은 어드민에서 써 주세요.</p><p>문의 번호: ', public.html_esc(q.no),
      '<br>분류: ', public.html_esc(label), '</p><p>', replace(public.html_esc(new.body), E'\n', '<br>'),
      '</p><p><a href="', link, '">어드민에서 보기</a></p>'),
    false, 'inquiry_copy:' || new.id, jsonb_build_object('X-Sweetwo-Copy', q.no))
  on conflict (dedupe) do nothing;
  update public.inquiry set mail_copied_at = now() where id = q.id;
  return new;
end;
$$;
