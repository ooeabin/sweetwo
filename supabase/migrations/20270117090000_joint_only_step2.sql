-- 월급 ‘각자’ 없애기 2단계(ADR 0011, DEV_GUIDE ‘월급 각자 없애기’ 2단계에서 지울 것). 앱이 읽는 곳이 0인 것을 확인한 뒤(PR 3·4) 지움.
-- 1) 함수 다시 쓰기: 지울 열·표·함수를 읽던 함수에서 그 부분을 뺌(늘 ‘둘이 같이’ = 예전 salary_mode joint 분기만 남김).
--    응답에서 뺀 키: join_context의 salary_mode·shared_living·shared_saving·manager·style, admin_user_detail의 salary_mode,
--    join_saving_offer·join_saving_start의 bundle_id. admin_metrics는 응답 모양 그대로(묶음률·분담 수락률·요청 거절은 0/0)
-- 2) RLS: 월급 계획 줄·확인 목록 줄은 공간 구성원이면 봄(plan_row_visible 계열 지움), 쓸 곳 메모는 저금 메모만,
--    사진은 볼 수 있는 저금이면(goal.visibility 지움), 월급 변경은 공간 구성원이 연결 중이면
-- 3) 함수·트리거 지움: 관리 형태(request/answer/cancel_mode_change, resolve/my/apply_manage_style, set_salary_mode,
--    set_join_salary_mode, claim_pending_manager), 공개 필터(partner_plan_view, plan_row_visible 계열, plan_share_all),
--    보내기 줄(recalc_send_line 계열, mode_request_send_intent, app_user_space_send), 분담(propose_split, answer_split,
--    apply_shared_account), 묶음(bundle_*, achieve_bundle), notify_my_allowance, 각자 데이터 바꾸기(joint_only_convert,
--    joint_merge_space)
-- 4) 열·표 지움: couple_space.salary_mode·shared_living·shared_saving·manager_user_id·manager_pending_partner,
--    app_user.plan_share·default_visibility·send_intent_space, goal.visibility·bundle_id, saving_note.bundle_id,
--    split_line.shared_account_id, 표 mode_change_request·shared_account·saving_bundle.
--    enum 값(split_line_kind send·shared_account, plan_share, salary_mode 형)은 값 지우기가 어려워 남김(서버가 받지 않음)

-- ── 1. 함수 다시 쓰기 ──
-- notify_joined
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
        when true then '이제 월급 계획과 저축·투자를 같이 봐요'
      end, '/', null, joiner.id, 'joined:' || new.id || ':' || joiner.id);
  end if;
  return new;
end;
$function$;

-- admin_user_detail
create or replace function public.admin_user_detail(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  a public.admin_user := public.admin_require(array['super', 'ops', 'cs']::public.admin_role[]);
  u public.app_user;
  au record;
  sp public.couple_space;
  partner uuid;
begin
  select * into u from public.app_user where id = p_user;
  if u.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select email::text as email, created_at, last_sign_in_at into au from auth.users where id = p_user;
  select * into sp from public.couple_space where id = u.space_id;
  select x.id into partner from public.app_user x where x.space_id = u.space_id and x.id <> u.id and x.status = 'active' limit 1;
  perform public.admin_log(a, 'view', 'AD-03', p_user::text);
  return jsonb_build_object(
    'user_id', u.id,
    'email_masked', public.mask_email(au.email),
    'provider', u.provider,
    'created_at', au.created_at,
    'last_sign_in_at', au.last_sign_in_at,
    'status', u.status,
    'deletion_requested_at', u.deletion_requested_at,
    'space_id', u.space_id,
    'couple_state', sp.couple_state,
    'marriage_status', sp.marriage_status,
    'partner_id', partner,
    'subscription', '무료',
    'invites', coalesce((select jsonb_agg(jsonb_build_object('created_at', i.created_at, 'expires_at', i.expires_at, 'used_at', i.used_at) order by i.created_at desc)
                         from public.invite i where i.space_id = u.space_id), '[]'::jsonb),
    'consents', coalesce((select jsonb_agg(jsonb_build_object('kind', c.kind, 'version', c.terms_version, 'agreed', c.agreed, 'at', c.created_at) order by c.created_at desc)
                          from public.consent c where c.user_id = u.id), '[]'::jsonb),
    'counts', jsonb_build_object(
      'assets', (select count(*) from public.asset x where x.space_id = u.space_id and x.deleted_at is null),
      'assets_estimated', (select count(*) from public.asset x where x.space_id = u.space_id and x.deleted_at is null and x.estimated),
      'goals', (select count(*) from public.goal g where g.space_id = u.space_id and g.deleted_at is null),
      'closes', (select count(*) from public.pay_checklist k where k.space_id = u.space_id and k.state = 'closed')),
    'plan_status', (select k.state from public.pay_checklist k where k.space_id = u.space_id
                     and (k.owner_user_id is null or k.owner_user_id = u.id) order by k.cycle_start desc limit 1),
    'checklist', (select jsonb_build_object('state', k.state, 'label', k.label,
                    'checked', (select count(*) from public.pay_check_line l where l.checklist_id = k.id and l.state = 'checked'),
                    'total', (select count(*) from public.pay_check_line l where l.checklist_id = k.id))
                  from public.pay_checklist k where k.space_id = u.space_id
                   and (k.owner_user_id is null or k.owner_user_id = u.id) order by k.cycle_start desc limit 1),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('platform', d.platform, 'app_version', d.app_version, 'last_seen_at', d.last_seen_at) order by d.last_seen_at desc)
                         from public.app_device d where d.user_id = u.id), '[]'::jsonb),
    'sessions', (select count(*) from auth.sessions s where s.user_id = u.id),
    'access', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'status', x.status, 'scope', to_jsonb(x.scope), 'expires_at', x.expires_at) order by x.created_at desc)
                        from public.access_request x where x.user_id = u.id and x.status in ('requested', 'approved')), '[]'::jsonb));
end;
$function$;

-- goal_lines_sync
create or replace function public.goal_lines_sync(p_goal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.goal;
  s record;
  last smallint;
  pos smallint;
  want boolean;
  has boolean;
  amt bigint;
  was smallint;
  freed jsonb;
begin
  select * into g from public.goal where id = p_goal;
  if g.id is null then
    return;
  end if;
  freed := coalesce(g.freed_lines, '{}'::jsonb);
  for s in select * from public.salary_split where space_id = g.space_id loop
    want := g.deleted_at is null and g.closed_at is null and g.status in ('active', 'delayed', 'achieved') and (
      s.owner_user_id is null);
    has := exists (select 1 from public.split_line where split_id = s.id and goal_id = g.id);
    if want and not has then
      select coalesce(max(sort), -1) into last from public.split_line where split_id = s.id and kind = 'saving';
      -- 원래 자리(그만 모으기 전)가 있으면 그 자리, 없거나 저금 묶음 밖이면 저금 묶음 맨 아래
      pos := least(coalesce((freed ->> ('sort:' || s.id::text))::smallint, last + 1), last + 1);
      update public.split_line set sort = sort + 1 where split_id = s.id and sort >= pos;
      insert into public.split_line (split_id, space_id, kind, goal_id, amount, sort)
        values (s.id, g.space_id, 'saving', g.id, coalesce((freed ->> s.id::text)::bigint, 0), pos);
      freed := freed - s.id::text - ('sort:' || s.id::text);
      perform public.sync_checklist(s.id);
    elsif not want and has then
      select coalesce(sum(amount), 0), min(sort) into amt, was from public.split_line where split_id = s.id and goal_id = g.id;
      if amt > 0 then
        freed := freed || jsonb_build_object(s.id::text, amt);
      end if;
      freed := freed || jsonb_build_object('sort:' || s.id::text, was);
      delete from public.split_line where split_id = s.id and goal_id = g.id;
      perform public.sync_checklist(s.id);
    end if;
    -- 저금 줄이 있는(또는 방금 빠진) 월급 계획에 변경 신호(S5-04). 줄이 생기거나 빠졌으면 고친 사람·때도
    -- (W-02 ‘상대가 월급 계획을 바꿨어요’ 안내), 저금 항목만 바뀌었으면(목표 금액 등) 버전만
    if want <> has then
      update public.salary_split set updated_by = coalesce(auth.uid(), updated_by), updated_at = now(),
        version = version + 1 where id = s.id;
    elsif want then
      update public.salary_split set version = version + 1 where id = s.id;
    end if;
  end loop;
  if freed is distinct from coalesce(g.freed_lines, '{}'::jsonb) then
    update public.goal set freed_lines = freed where id = g.id;
  end if;
end;
$function$;

-- set_joint_cycle_day
create or replace function public.set_joint_cycle_day(p_day smallint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  sp public.couple_space;
  today date := public.kst_today();
  nxt date;
begin
  select * into sp from public.couple_space where id = sid for update;
  if sp.id is null or false then
    raise exception 'not_joint' using errcode = '22023';
  end if;
  if sp.couple_state = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if p_day is null or p_day not in (
    select case when u.payday_last then 31 else u.payday end from public.app_user u where u.space_id = sid and u.status = 'active'
  ) then
    raise exception 'bad_day' using errcode = '22023';
  end if;
  update public.couple_space set joint_cycle_day = p_day where id = sid;
  -- 이번 사이클 끝 = 새 기준일 전날(오늘 뒤 처음 오는 새 기준일)
  nxt := public.cycle_date(p_day, extract(year from today)::int, extract(month from today)::int);
  if nxt <= today then
    nxt := public.cycle_date(p_day, extract(year from today + interval '1 month')::int, extract(month from today + interval '1 month')::int);
  end if;
  update public.pay_checklist set cycle_end = greatest(nxt - 1, cycle_start)
    where space_id = sid and owner_user_id is null and state <> 'closed' and cycle_end >= today;
  perform public.log_partner_change(sid, 'cycle_day', sid, 'cycle_day', '',
    case when sp.joint_cycle_day is null then '자동' when sp.joint_cycle_day = 31 then '말일' else sp.joint_cycle_day || '일' end,
    case when p_day = 31 then '말일' else p_day || '일' end, false, '/settings/me/plan-day');
end;
$function$;

-- finish_unlink
create or replace function public.finish_unlink(p_id uuid, p_how text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u public.couple_unlink;
  x uuid;
  n uuid;
begin
  select * into u from public.couple_unlink where id = p_id and status = 'pending' for update;
  if u.id is null then
    raise exception 'no_request' using errcode = 'P0001';
  end if;
  update public.couple_unlink
    set status = 'confirmed', confirmed_at = now(), how = p_how
    where id = u.id;
  delete from public.notification where space_id = u.space_id;
  foreach x in array array[u.requested_by, u.partner_id] loop
    if x is null or not exists (select 1 from public.app_user where id = x and space_id = u.space_id) then
      continue;
    end if;
    insert into public.couple_space (couple_state, created_by, unlinked_from)
      values ('solo', x, u.space_id) returning id into n;
    perform public.move_owned_rows(u.space_id, x, n);
    -- 이름·로그인은 남김. 해제 안내(S-12h)를 먼저 보고 ‘시작하기’로 온보딩 O-11부터
    update public.app_user set space_id = n, onboarding_step = 'S-12H', rank_consent = false, rank_badge_home = false
      where id = x;
    perform public.notify(x, n, 'unlink_confirmed', '연결이 해제됐어요',
      '내 명의와 내 저축·투자는 그대로 남았어요', '/settings/couple/unlinked', null, null, -- [확인 필요] v2.2 D5
      'unlink:' || u.id || ':confirmed:' || x);
  end loop;
  update public.couple_space set couple_state = 'solo', deleted_at = now() where id = u.space_id;
end;
$function$;

-- run_cycle_checklists
create or replace function public.run_cycle_checklists(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  cnt integer := 0;
begin
  begin
    perform public.apply_salary_changes(p_today);
  exception when others then
    raise warning 'run_cycle_checklists apply_salary_changes: %', sqlerrm;
  end;
  for r in
    select s.space_id, s.owner_user_id
    from public.salary_split s
    join public.couple_space sp on sp.id = s.space_id and sp.deleted_at is null
    where s.owner_user_id is null
  loop
    begin
      if public.make_checklist(r.space_id, r.owner_user_id, p_today) is not null then
        cnt := cnt + 1;
      end if;
    exception when others then
      raise warning 'run_cycle_checklists % %: %', r.space_id, r.owner_user_id, sqlerrm;
    end;
  end loop;
  return cnt;
end;
$function$;

-- goal_partner_change
create or replace function public.goal_partner_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t text;
begin
  t := '/salary/items/' || new.id;
  -- 주인이 바뀌는 것은 관리 방식 바꾸기(set_salary_mode)뿐이라 그 알림으로 충분
  if tg_op = 'UPDATE' and new.owner_user_id is distinct from old.owner_user_id then
    return null;
  end if;
  if coalesce(new.owner_user_id, old.owner_user_id) is not null and not (
       true) then
    return null;
  end if;
  if tg_op = 'INSERT' then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'added', new.name, null, '1', false, t);
    return null;
  end if;
  if old.deleted_at is null and new.deleted_at is not null then
    perform public.log_partner_change(new.space_id, 'goal', new.id, 'deleted', new.name, null, '1', true, '/salary');
    return null;
  end if;
  if old.deleted_at is not null and new.deleted_at is null then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'restored', new.name, null, '1', false, t);
    return null;
  end if;
  if new.closed_at is distinct from old.closed_at then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'closed', new.name, null,
      case when new.closed_at is null then '0' else '1' end, false, t);
    return null;
  end if;
  -- 달성 상태로 바뀌는 것은 achieve_goal 알림으로
  if new.status is distinct from old.status and new.status = 'achieved' then
    return null;
  end if;
  -- 2026-11-13 PR 14 후속: 목표 금액·기한·이름은 돌리기용 원래 값도
  if new.target_amount is distinct from old.target_amount then
    perform public.log_partner_change(new.space_id, 'goal', new.id, 'amount', new.name,
      case when old.target_amount is not null then public.read_won(old.target_amount) end,
      case when new.target_amount is not null then public.read_won(new.target_amount) end, true, t,
      public.raw_of(old.target_amount), public.raw_of(new.target_amount));
  end if;
  if new.deadline is distinct from old.deadline then
    perform public.log_partner_change(new.space_id, 'goal', new.id, 'deadline', new.name,
      public.ym_label(old.deadline), public.ym_label(new.deadline), true, t,
      public.raw_of(old.deadline), public.raw_of(new.deadline));
  end if;
  if new.name is distinct from old.name then
    perform public.log_partner_change(new.space_id, 'goal_meta', new.id, 'name', new.name, old.name, new.name, false, t,
      public.raw_of(old.name), public.raw_of(new.name));
  end if;
  return null;
end;
$function$;

-- income_partner_change
create or replace function public.income_partner_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.monthly_income is distinct from old.monthly_income and new.id = auth.uid()
     and exists (select 1 from public.couple_space where id = new.space_id and true) then
    perform public.log_partner_change(new.space_id, 'income', new.id, 'income', coalesce(new.nickname, ''),
      '바꾸기 전', '바꾼 뒤', true, '/settings/me/salary'); -- 금액 없이(B8)
  end if;
  return null;
end;
$function$;

-- payday_cut_cycle
create or replace function public.payday_cut_cycle()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sp public.couple_space;
  auto smallint;
begin
  if new.space_id is null or (new.payday is not distinct from old.payday and new.payday_last = old.payday_last) then
    return new;
  end if;
  select * into sp from public.couple_space where id = new.space_id;
  if true then
    if sp.joint_cycle_day is null then
      select max(case when u.payday_last then 31 else u.payday end)::smallint into auto
        from public.app_user u where u.space_id = new.space_id and u.status = 'active';
      perform public.cut_cycle(new.space_id, null, auto);
    end if;
  else
    perform public.cut_cycle(new.space_id, new.id,
      (case when new.payday_last then 31 else new.payday end)::smallint);
  end if;
  return new;
end;
$function$;

-- account_deletion_for
create or replace function public.account_deletion_for(uid uuid)
 RETURNS date
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me public.app_user;
  sp public.couple_space;
  other uuid;
  ns uuid;
  x uuid;
begin
  select * into me from public.app_user where id = uid and status = 'active' for update;
  if me.id is null then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  select * into sp from public.couple_space where id = me.space_id for update;
  select id into other from public.app_user
    where space_id = sp.id and status = 'active' and id <> uid limit 1;

  if sp.id is not null and other is not null and sp.couple_state in ('connected', 'unlink_pending') then
    -- 연결 해제 확정과 같음(v2.2 D5): 상대 것은 상대 새 공간으로 옮겨 남기고, 같이 쓰던 것은 원래 공간째 30일 보관 뒤 지움
    update public.couple_unlink set status = 'cancelled', cancelled_at = now()
      where space_id = sp.id and status = 'pending';
    insert into public.couple_unlink (space_id, requested_by, partner_id, deadline, ratio, plan, status, how, confirmed_at)
      values (sp.id, uid, other, public.kst_today(), 50, '[]'::jsonb, 'confirmed', 'deleted', now());
    delete from public.notification where space_id = sp.id;
    delete from public.partner_change where space_id = sp.id;
    foreach x in array array[uid, other] loop
      insert into public.couple_space (couple_state, created_by, unlinked_from)
        values ('solo', x, sp.id) returning id into ns;
      if x = other then
        perform public.move_owned_rows(sp.id, x, ns);
      end if;
      update public.app_user set space_id = ns, onboarding_step = 'S-12H', rank_consent = false, rank_badge_home = false
        where id = x;
    end loop;
    update public.couple_space set couple_state = 'solo', deleted_at = now() where id = sp.id;
    perform public.notify(other, (select space_id from public.app_user where id = other), 'partner_deleted',
      coalesce(me.nickname || '님이', '파트너가') || ' 계정을 삭제했어요', '내 명의와 내 저축·투자는 그대로 남았어요', -- [확인 필요] v2.2 D5
      '/settings/couple/unlinked', 'user-minus', null, 'deleted:' || uid || ':' || extract(epoch from now())::bigint);
  elsif sp.id is not null then
    update public.invite set expires_at = now() where space_id = sp.id and used_at is null and expires_at > now();
  end if;

  update public.app_user set status = 'deletion_requested', deletion_requested_at = now() where id = uid;
  -- S11-05: 다른 기기도 바로 로그아웃(31 3-2 ‘삭제 요청 즉시 로그아웃’). 세션을 지우면 갱신 토큰도 함께 지워짐(외래 키),
  -- 세션 없이 남은 옛 갱신 토큰도 지움
  delete from auth.sessions where user_id = uid;
  begin
    delete from auth.refresh_tokens where user_id = uid::text;
  exception when insufficient_privilege or undefined_table then
    null;
  end;
  return (now() at time zone 'Asia/Seoul')::date + 30;
end;
$function$;

-- saving_unachieve
create or replace function public.saving_unachieve(p_goal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.goal;
begin
  select * into g from public.goal where id = p_goal for update;
  if g.id is null then
    return;
  end if;
  if g.status <> 'achieved' or g.closed_at is not null or g.target_amount is null then
    return;
  end if;
  if public.goal_saved(g.id) >= g.target_amount then
    return;
  end if;
  update public.goal set status = 'active', achieved_at = null, achieved_seen = '{}' where id = g.id;
  delete from public.notification where dedupe like 'goal_achieved:' || g.id::text || ':%';
end;
$function$;

-- split_editable
create or replace function public.split_editable(p_split uuid)
 RETURNS salary_split
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sp public.salary_split;
  cs record;
begin
  select * into sp from public.salary_split where id = p_split;
  if sp.id is null or auth.uid() is null or not public.is_space_member(sp.space_id) then
    raise exception 'no_split' using errcode = '42501';
  end if;
  select couple_state into cs from public.couple_space where id = sp.space_id;
  if cs.couple_state = 'unlink_pending' then
    raise exception 'unlink_pending' using errcode = '42501';
  end if;
  if sp.owner_user_id is not null then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  return sp;
end;
$function$;

-- join_context
create or replace function public.join_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid;
  my uuid;
  s public.couple_space;
  starter public.app_user;
  until timestamptz;
  joint jsonb;
  sp public.salary_split;
begin
  if uid is null then
    return null;
  end if;
  select space_id into my from public.app_user where id = uid and status = 'active';
  if my is not null and exists (select 1 from public.invite i where i.space_id = my and i.used_by = uid) then
    sid := my;
  else
    select i.space_id, i.reserved_until into sid, until from public.invite i
      join public.couple_space x on x.id = i.space_id and x.deleted_at is null
      where i.reserved_by = uid and i.reserved_until > now() and i.used_at is null
      order by i.reserved_until desc limit 1;
  end if;
  if sid is null then
    return null;
  end if;
  select * into s from public.couple_space where id = sid;
  select * into starter from public.app_user where id = s.created_by;
  if true then
    select * into sp from public.salary_split where space_id = sid and owner_user_id is null;
    if sp.id is not null then
      joint := jsonb_build_object(
        'version', sp.version,
        'lines', coalesce((
          select jsonb_agg(jsonb_build_object('kind', l.kind, 'amount', l.amount, 'goal_id', l.goal_id,
                   'user_id', l.user_id, 'name', l.name) order by l.sort)
          from public.split_line l where l.split_id = sp.id and l.kind <> 'send'), '[]'::jsonb),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('id', g.id, 'target', g.target_amount, 'deadline', g.deadline,
                   'saved', public.goal_saved(g.id)) order by g.priority, g.created_at)
          from public.goal g where g.space_id = sid and g.deleted_at is null and g.closed_at is null), '[]'::jsonb));
    end if;
  end if;
  return jsonb_build_object(
    'space_id', sid,
    'member', coalesce(my = sid, false),
    'reserved_until', until,
    'starter_id', starter.id,
    'starter_nickname', starter.nickname,
    -- 줄이 있는 월급 계획만(관리 형태를 고를 때 set_salary_mode가 만든 빈 공동 월급 계획은 아직 없는 것)
    'has_plan', exists (select 1 from public.salary_split x join public.split_line l on l.split_id = x.id
                        where x.space_id = sid and x.owner_user_id is distinct from uid),
    'prefill', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'amount', a.amount, 'estimated', a.estimated)
             order by a.created_at)
      from public.asset a
      where a.space_id = sid and a.owner = 'person' and a.owner_user_id is null and a.created_by <> uid
        and a.deleted_at is null), '[]'::jsonb),
    'joint', joint);
end;
$function$;

-- goal_mark_achieved
create or replace function public.goal_mark_achieved(p_goal uuid, p_actor uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.goal;
  u record;
  joint boolean;
  done_only boolean;
begin
  select * into g from public.goal where id = p_goal;
  update public.goal set status = 'achieved', achieved_at = now(),
      achieved_seen = case when p_actor is null then '{}'::uuid[] else array[p_actor] end
    where id = g.id;
  joint := true;
  done_only := false;
  for u in select a.id from public.app_user a where a.space_id = g.space_id and a.status = 'active' loop
    if g.owner_user_id is not null and g.owner_user_id <> u.id and done_only then
      perform public.notify(u.id, g.space_id, 'goal_achieved', '개인 저축·투자 목표 금액을 다 모았어요', null,
        '/salary' || case when coalesce(joint, false) then '' else '?who=' || g.owner_user_id::text end,
        'trophy', p_actor, 'goal_achieved:' || g.id::text || ':' || u.id::text);
      continue;
    end if;
    perform public.notify(u.id, g.space_id, 'goal_achieved', g.name || ' 목표 금액을 다 모았어요', null,
      '/salary/items/' || g.id::text
        || case when g.owner_user_id is null or g.owner_user_id = u.id
                  or coalesce(joint, false) then '/achieved' else '' end,
      'trophy', p_actor, 'goal_achieved:' || g.id::text || ':' || u.id::text);
  end loop;
end;
$function$;

-- goal_auto_achieve
create or replace function public.goal_auto_achieve(p_goal uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.goal;
  done boolean := false;
begin
  select * into g from public.goal where id = p_goal and deleted_at is null for update;
  if g.id is null then
    return false;
  end if;
  if g.target_amount is not null and g.closed_at is null and g.status in ('active', 'delayed')
     and public.goal_saved(g.id) >= g.target_amount then
    perform public.goal_mark_achieved(g.id, null);
    done := true;
  end if;
  return done;
end;
$function$;

-- auto_confirm_due_lines
create or replace function public.auto_confirm_due_lines(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  cl uuid;
  r record;
  cnt integer := 0;
  mid uuid;
begin
  for cl in
    select distinct l.checklist_id from public.pay_check_line l
    join public.pay_checklist c on c.id = l.checklist_id and c.state <> 'closed'
    join public.couple_space s on s.id = c.space_id and s.deleted_at is null
    where l.auto and l.state = 'wait' and l.auto_due <= today
  loop
    begin
      cnt := cnt + public.confirm_auto_lines(cl, today);
    exception when others then
      raise warning 'auto_confirm_due_lines %: %', cl, sqlerrm;
    end;
  end loop;

  -- 날짜 없는 사람의 자동 저금 줄: 나가는 날에 goal_move(in, auto)
  for r in
    select l.id, l.space_id, l.goal_id, l.amount
    from public.split_line l
    join public.salary_split sp on sp.id = l.split_id
    join public.couple_space s on s.id = sp.space_id and s.deleted_at is null
    join public.goal g on g.id = l.goal_id and g.deleted_at is null and g.closed_at is null
    where l.kind = 'saving' and l.auto_pay and l.amount > 0
      and public.cycle_day(sp.space_id, sp.owner_user_id) is null
      and ((sp.owner_user_id is not null and exists (
              select 1 from public.app_user u where u.id = sp.owner_user_id and u.space_id = sp.space_id
                and u.status = 'active' and u.payday_none))
        or (sp.owner_user_id is null and true and exists (
              select 1 from public.app_user u where u.space_id = sp.space_id and u.status = 'active' and u.payday_none)))
      and public.cycle_date(coalesce(l.auto_day, 1::smallint), extract(year from today)::int,
                            extract(month from today)::int) = today
  loop
    insert into public.goal_move (space_id, goal_id, kind, amount, created_by, reason_code, auto_line_id, auto_on)
      values (r.space_id, r.goal_id, 'in', r.amount, null, 'auto', r.id, today)
      on conflict (auto_line_id, auto_on) where auto_line_id is not null do nothing
      returning id into mid;
    if mid is not null then
      cnt := cnt + 1;
      perform public.goal_auto_achieve(r.goal_id);
    end if;
    mid := null;
  end loop;
  return cnt;
end;
$function$;

-- progress_hero
create or replace function public.progress_hero(p_user uuid)
 RETURNS TABLE(goal_id uuid, name text, pct integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  (select g.id, g.name, least(100, floor(public.goal_saved(g.id)::numeric * 100 / g.target_amount))::int
   from public.goal g
   join public.app_user u on u.id = p_user and u.space_id = g.space_id
   where g.deleted_at is null and g.closed_at is null and g.status in ('active', 'delayed')
     and g.target_amount > 0 and (g.owner_user_id is null or g.owner_user_id = p_user)
   order by (g.owner_user_id is null) desc, g.priority, g.created_at
   limit 1);
$function$;

-- send_progress_news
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
      perform public.notify(u.id, cl.space_id, 'progress_news', '월급날이에요', -- [확인 필요] v2.2 7-2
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

-- goal_is_together
create or replace function public.goal_is_together(p_goal uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.goal g join public.couple_space c on c.id = g.space_id
    where g.id = p_goal and true);
$function$;

-- saving_after_change
create or replace function public.saving_after_change(p_goal uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.goal_auto_achieve(p_goal);
  perform public.saving_unachieve(p_goal);
end;
$function$;

-- saving_note_visible
create or replace function public.saving_note_visible(p_goal uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_goal is not null and public.goal_visible(p_goal);
$function$;

-- saving_note_editable
create or replace function public.saving_note_editable(p_goal uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_goal is not null and public.goal_editable(p_goal);
$function$;

-- mark_note_paid
create or replace function public.mark_note_paid(p_note uuid, p_subtract boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  n public.saving_note;
  gid uuid;
  mid uuid;
begin
  select * into n from public.saving_note where id = p_note and deleted_at is null for update;
  if n.id is null or not public.saving_note_editable(n.goal_id) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  if n.paid then
    raise exception 'already_paid' using errcode = '22023';
  end if;
  if p_subtract and coalesce(n.amount, 0) > 0 then
    gid := n.goal_id;
    if gid is null then
      raise exception 'no_goal' using errcode = '22023';
    end if;
    mid := public.adjust_saving(gid, -n.amount, 'note_paid', n.name, false, n.id);
  end if;
  update public.saving_note set paid = true, paid_at = now(), paid_move_id = mid where id = n.id;
  return mid;
end;
$function$;

-- money_in_period
create or replace function public.money_in_period(p_user uuid DEFAULT NULL::uuid, p_today date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := coalesce(p_user, auth.uid());
  today date := coalesce(p_today, public.kst_today());
  u public.app_user;
  d date;
  s date;
  e date;
  last_on date;
  rec bigint;
  need bigint;
  joint boolean;
begin
  select * into u from public.app_user where id = uid;
  if u.id is null or (uid <> auth.uid() and auth.uid() is not null) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  for d in select distinct received_on from public.money_in
    where owner_user_id = uid and deleted_at is null and received_on <= today order by received_on
  loop
    if s is null or d > e then
      s := d;
      e := d + 29;
    end if;
    last_on := d;
  end loop;
  if s is null then
    return jsonb_build_object('status', 'none', 'start', null, 'end', null, 'day', null, 'received', 0, 'needed', null,
      'gap_days', null);
  end if;
  select true into joint from public.couple_space where id = u.space_id;
  select coalesce(sum(l.amount), 0) into need from public.split_line l join public.salary_split sp on sp.id = l.split_id
    where sp.space_id = u.space_id and sp.owner_user_id is not distinct from case when joint then null else uid end;
  if today > e then
    return jsonb_build_object('status', 'gap', 'start', s, 'end', e, 'day', null,
      'received', (select coalesce(sum(amount), 0) from public.money_in where owner_user_id = uid and deleted_at is null
                     and received_on between s and least(e, today)),
      'needed', need, 'gap_days', today - last_on);
  end if;
  select coalesce(sum(amount), 0) into rec from public.money_in
    where owner_user_id = uid and deleted_at is null and received_on between s and least(e, today);
  return jsonb_build_object('status', case when today - s + 1 <= 15 then 'early' else 'bar' end,
    'start', s, 'end', e, 'day', today - s + 1, 'received', rec, 'needed', need, 'gap_days', null);
end;
$function$;

-- move_owned_rows
create or replace function public.move_owned_rows(p_from uuid, p_user uuid, p_to uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  goals uuid[];
  js uuid;
  ns uuid;
  c record;
  nc uuid;
begin
  -- 내 명의 자산·부채(이력 함께), 내 수입 기록, 내 월급 변경
  update public.asset_history h set space_id = p_to
    from public.asset a where a.id = h.asset_id and a.space_id = p_from and a.owner = 'person' and a.owner_user_id = p_user;
  update public.asset set space_id = p_to, goal_id = null
    where space_id = p_from and owner = 'person' and owner_user_id = p_user;
  update public.money_in set space_id = p_to where space_id = p_from and owner_user_id = p_user;
  update public.salary_change set space_id = p_to where space_id = p_from and user_id = p_user;

  -- 주인이 나인 저금과 모은 내역·쓸 곳 메모
  select coalesce(array_agg(id), '{}') into goals from public.goal
    where space_id = p_from and owner_user_id = p_user;
  update public.goal set space_id = p_to where id = any (goals);
  update public.goal_move set space_id = p_to where goal_id = any (goals);
  update public.saving_note set space_id = p_to where goal_id = any (goals);

  -- 혼자 월급 계획: 내 용돈 + 주인이 나인 줄(설정 그대로)
  select id into js from public.salary_split where space_id = p_from and owner_user_id is null;
  insert into public.salary_split (space_id, owner_user_id, updated_by) values (p_to, null, p_user) returning id into ns;
  if js is not null then
    insert into public.split_line (split_id, space_id, kind, goal_id, user_id, name, amount, sort,
                                   in_checklist, auto_pay, auto_day, category)
      select ns, p_to, l.kind, l.goal_id, l.user_id, l.name, l.amount,
        (row_number() over (order by l.sort) - 1)::int, l.in_checklist, l.auto_pay, l.auto_day, l.category
      from public.split_line l
      where l.split_id = js and l.user_id = p_user and l.kind in ('allowance', 'custom', 'saving')
        and (l.kind <> 'saving' or l.goal_id = any (goals));
  end if;

  -- 확인 기록(내 저금 줄·내 줄): 확인 목록을 새 공간에 복사해 옮김(모은 금액 유실 없음)
  for c in
    select distinct cl.* from public.pay_checklist cl
    join public.pay_check_line x on x.checklist_id = cl.id
    where cl.space_id = p_from and (x.goal_id = any (goals) or x.user_id = p_user)
    order by cl.cycle_start
  loop
    insert into public.pay_checklist (space_id, split_id, owner_user_id, cycle_start, cycle_end, label, state,
                                      confirmed_at, confirmed_by, auto_income_at)
      values (p_to, ns, null, c.cycle_start, c.cycle_end, c.label, c.state, c.confirmed_at, c.confirmed_by, c.auto_income_at)
      on conflict do nothing
      returning id into nc;
    if nc is null then
      select id into nc from public.pay_checklist where space_id = p_to and owner_user_id is null and cycle_start = c.cycle_start;
    end if;
    update public.pay_check_line set checklist_id = nc, space_id = p_to,
        split_line_id = (select n.id from public.split_line n join public.split_line o on o.id = pay_check_line.split_line_id
                         where n.split_id = ns and n.kind = o.kind and n.goal_id is not distinct from o.goal_id
                           and n.user_id is not distinct from o.user_id and n.name is not distinct from o.name limit 1)
      where checklist_id = c.id and (goal_id = any (goals) or user_id = p_user);
    nc := null;
  end loop;
end;
$function$;

-- nudge_starter
create or replace function public.nudge_starter()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  me public.app_user;
  s public.couple_space;
begin
  select * into me from public.app_user where id = uid and status = 'active';
  select * into s from public.couple_space where id = me.space_id;
  if s.id is null or s.couple_state <> 'connected' or false or s.created_by = uid
     or exists (select 1 from public.salary_split x join public.split_line l on l.split_id = x.id
                where x.space_id = s.id and l.kind <> 'send') then
    return 'not_waiting';
  end if;
  if exists (select 1 from public.notification n where n.user_id = s.created_by and n.kind = 'join_nudge'
             and n.created_at > now() - interval '24 hours') then
    return 'too_soon';
  end if;
  perform public.notify(s.created_by, s.id, 'join_nudge',
    coalesce(me.nickname || '님이', '파트너가') || ' 기다리고 있어요. 월급 계획을 마저 만들어 볼까요?', null,
    '/', 'bell', uid, 'join_nudge:' || s.id || ':' || extract(epoch from now())::bigint);
  return 'sent';
end;
$function$;

-- unpay_saving_note
create or replace function public.unpay_saving_note(p_note uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  n public.saving_note;
begin
  select * into n from public.saving_note where id = p_note and deleted_at is null for update;
  if n.id is null or not public.saving_note_editable(n.goal_id) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  if not n.paid then
    return;
  end if;
  if n.paid_move_id is not null then
    perform public.undo_saving_adjust(n.paid_move_id);
  end if;
  update public.saving_note set paid = false, paid_at = null, paid_move_id = null where id = n.id;
end;
$function$;

-- apply_salary_change_row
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
  perform public.notify(c.user_id, c.space_id, 'salary_changed', '월급이 바뀌었어요. 월급 계획을 다시 맞춰 볼까요?', -- [확인 필요] 4-3 6번
    null, '/salary?view=plan', 'wallet', null, 'salary_changed:' || c.id || ':' || c.user_id);
  if exists (select 1 from public.couple_space s where s.id = c.space_id and true
               and s.couple_state = 'connected') then
    perform public.notify(x.id, c.space_id, 'salary_changed',
        coalesce(u.nickname || '님', '파트너') || ' 월급이 바뀌었어요. 월급 계획을 다시 맞춰 볼까요?', -- [확인 필요]
        null, '/salary?view=plan', 'wallet', c.user_id, 'salary_changed:' || c.id || ':' || x.id)
      from public.app_user x where x.space_id = c.space_id and x.id <> c.user_id and x.status = 'active';
  end if;
  return true;
end;
$function$;

-- metric_couple_month
create or replace function public.metric_couple_month(p_space uuid, p_month date)
 RETURNS TABLE(confirmed boolean, saved boolean, manual boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sp public.couple_space;
  m0 date := date_trunc('month', p_month)::date;
  m1 date := (date_trunc('month', p_month) + interval '1 month')::date;
  rep public.pay_checklist;
  ws timestamptz;
  we timestamptz;
  lists uuid[];
  owners uuid[];
  ok_lists boolean;
  ok_none boolean;
begin
  select * into sp from public.couple_space where id = p_space;
  select array_agg(c.id), array_agg(c.owner_user_id) into lists, owners
    from public.pay_checklist c
    where c.space_id = p_space and c.cycle_start >= m0 and c.cycle_start < m1
      and (case when true then c.owner_user_id is null else c.owner_user_id is not null end);
  select c.* into rep from public.pay_checklist c where c.id = any (coalesce(lists, '{}'))
    order by (c.owner_user_id is distinct from sp.created_by), c.cycle_start limit 1;
  if rep.id is not null then
    ws := rep.cycle_start::timestamp at time zone 'Asia/Seoul';
    we := (rep.cycle_end + 1)::timestamp at time zone 'Asia/Seoul';
  else
    ws := m0::timestamp at time zone 'Asia/Seoul';
    we := m1::timestamp at time zone 'Asia/Seoul';
  end if;

  ok_lists := not exists (
    select 1 from public.pay_check_line l
    where l.checklist_id = any (coalesce(lists, '{}')) and not l.auto and l.state = 'wait');
  -- 확인 목록이 없는 날짜 없는 사람(같이 계열에 공동 목록이 있으면 그것만 봄)
  ok_none := not exists (
    select 1 from public.app_user u
    where u.space_id = p_space and u.status = 'active' and u.payday_none
      and not (true and lists is not null)
      and not (u.id = any (coalesce(owners, '{}')))
      and not exists (
        select 1 from public.money_in mi
        where mi.owner_user_id = u.id and mi.deleted_at is null
          and mi.received_on >= m0 - 29 and mi.received_on < m1));

  return query select
    ok_lists and ok_none,
    exists (
      select 1 from public.pay_check_line l
      where l.space_id = p_space and l.kind = 'saving' and l.state = 'checked'
        and coalesce(l.actual, l.planned) > 0 and l.checked_at >= ws and l.checked_at < we)
    or exists (
      select 1 from public.goal_move g
      where g.space_id = p_space and g.deleted_at is null and g.kind = 'in' and g.amount > 0
        and (g.reason_code = 'auto' or g.money_in_id is not null)
        and g.created_at >= ws and g.created_at < we),
    exists (
      select 1 from public.pay_check_line l
      where l.checklist_id = any (coalesce(lists, '{}')) and not l.auto
        and (l.checked_by is not null or l.state = 'skipped'));
end;
$function$;

-- admin_metrics
create or replace function public.admin_metrics(p_months integer DEFAULT 6)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  a public.admin_user := public.admin_require(array['super', 'ops', 'cs', 'analyst']::public.admin_role[]);
  d0 date := public.kst_today();
  n integer := least(greatest(coalesce(p_months, 6), 1), 12);
  t30 timestamptz := ((d0 - 29)::timestamp at time zone 'Asia/Seoul');
  t90 timestamptz := ((d0 - 89)::timestamp at time zone 'Asia/Seoul');
  m0 date := date_trunc('month', d0)::date;
  north jsonb;
  lead_ jsonb;
  guard jsonb;
  g jsonb;
begin
  -- 북극성(달마다): 연결 커플 중 confirmed and saved, 혼자 쓰는 사람(같은 정의), 그중 사람이 직접 확인한 비율, 묶음 커플 비율
  select coalesce(jsonb_agg(x.v order by x.month), '[]'::jsonb) into north from (
    select mo.month, jsonb_build_object(
      'month', to_char(mo.month, 'YYYY-MM'),
      'couples', count(*) filter (where z.linked and z.confirmed and z.saved),
      'connected', count(*) filter (where z.linked),
      'solo', count(*) filter (where not z.linked and z.confirmed and z.saved),
      'manual', public.metric_ratio(count(*) filter (where z.linked and z.confirmed and z.saved and z.manual),
                                    count(*) filter (where z.linked and z.confirmed and z.saved)),
      'bundle', public.metric_ratio(count(*) filter (where z.linked and z.confirmed and z.saved and z.bundled),
                                    count(*) filter (where z.linked and z.confirmed and z.saved))) as v
    from (select (m0 - make_interval(months => k))::date as month from generate_series(0, n - 1) k) mo
    -- 그 달에 커플이 없어도 달 칸은 0으로
    left join lateral (
      select s.linked, s.bundled, r.confirmed, r.saved, r.manual
      from (
        select c.id, c.couple_state in ('connected', 'unlink_pending') as linked,
          false as bundled
        from public.couple_space c
        where c.deleted_at is null
          and (c.created_at at time zone 'Asia/Seoul')::date < (mo.month + interval '1 month')::date
          and exists (select 1 from public.app_user u where u.space_id = c.id and u.status = 'active')) s
      cross join lateral public.metric_couple_month(s.id, mo.month) r) z on true
    group by mo.month) x;

  -- 선행(32 0-2 중 DB로 셀 수 있는 것)
  lead_ := jsonb_build_object(
    -- 첫 저금률: 최근 30일 온보딩을 마친 사람 중 24시간 안 저금 1개 이상(만든 사람 기준)
    'first_saving', (
      select public.metric_ratio(
        count(*) filter (where exists (
          select 1 from public.goal gl where gl.created_by = u.id and gl.deleted_at is null
            and gl.created_at <= u.onboarding_done_at + interval '24 hours')),
        count(*))
      from public.app_user u where u.status = 'active' and u.onboarding_done_at >= t30),
    -- 첫 월급날 확인률: 손 줄이 있는 사람마다 첫 확인 목록(7일이 지난 것) 중 7일 안 손 줄이 모두 끝남
    'first_payday', (
      select public.metric_ratio(
        count(*) filter (where not exists (
          select 1 from public.pay_check_line l where l.checklist_id = f.id and not l.auto
            and (l.state = 'wait' or l.checked_at >= ((f.cycle_start + 7)::timestamp at time zone 'Asia/Seoul')))),
        count(*))
      from (select distinct on (coalesce(c.owner_user_id, c.space_id)) c.*
            from public.pay_checklist c
            where exists (select 1 from public.pay_check_line l where l.checklist_id = c.id and not l.auto)
            order by coalesce(c.owner_user_id, c.space_id), c.cycle_start) f
      where f.cycle_start <= d0 - 7 and f.cycle_start > d0 - 97),
    -- 자동 줄 설정률(지금): 월급 계획이 있는 계획 중 자동 줄 1개 이상
    'auto_line', (
      select public.metric_ratio(
        count(*) filter (where exists (select 1 from public.split_line l where l.split_id = sp.id and l.auto_pay)),
        count(*))
      from public.salary_split sp join public.couple_space c on c.id = sp.space_id and c.deleted_at is null),
    -- 돈 들어왔어요 사용(이번 달): 월급 계획이 있는 사람 중 이번 달 1건 이상, 날짜 있음 / 없음 따로
    'money_in', (
      select jsonb_build_object(
        'dated', public.metric_ratio(count(*) filter (where not u.payday_none and used), count(*) filter (where not u.payday_none)),
        'none', public.metric_ratio(count(*) filter (where u.payday_none and used), count(*) filter (where u.payday_none)))
      from public.app_user u
      cross join lateral (select exists (
        select 1 from public.money_in mi where mi.owner_user_id = u.id and mi.deleted_at is null and mi.source = 'manual'
          and mi.received_on >= m0) as used) z
      where u.status = 'active' and exists (
        select 1 from public.salary_split sp where sp.space_id = u.space_id
          and (sp.owner_user_id = u.id or sp.owner_user_id is null))),
    -- 묶음률(지금): 각자 계열 연결 커플 중 묶음 1개 이상
    'bundle', (
      select public.metric_ratio(0::bigint, 0::bigint)),
    -- 분담 제안 수락률(최근 90일, 답이 난 것): 수락 ÷ (수락 + 거절 + 만료)
    'split_accept', (
      select public.metric_ratio(0::bigint, 0::bigint)),
    -- 순위 같이 보기: 연결 커플 중 두 사람 모두 동의
    'rank_pair', (
      select public.metric_ratio(
        count(*) filter (where (select count(*) from public.app_user u where u.space_id = c.id and u.status = 'active'
                                  and u.rank_consent) >= 2),
        count(*))
      from public.couple_space c where c.deleted_at is null and c.couple_state = 'connected'));

  -- 가드레일(32 0-3 중 넷). limit = 경보 기준 %, alert = 기준을 넘음
  guard := '[]'::jsonb;
  -- 요청 거절: 최근 30일 끝난 관리 형태·분담 요청 중 거절 + 만료
  g := public.metric_ratio(0::bigint, 0::bigint);
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'request_declined', 'limit', 50));
  -- 연결 해제: 최근 30일 해제 요청 ÷ 연결 커플(해제 대기 포함)
  select public.metric_ratio(
    (select count(distinct space_id) from public.couple_unlink where requested_at >= t30),
    (select count(*) from public.couple_space where deleted_at is null and couple_state in ('connected', 'unlink_pending')))
    into g;
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'unlink', 'limit', 1));
  -- 자동 줄 바꿈: 최근 30일 나가는 날이 온 자동 줄 중 사람이 건너뜀·다른 금액으로 바꿈(사람이 다시 확인한 줄 포함)
  select public.metric_ratio(
    count(*) filter (where l.state = 'skipped' or l.checked_by is not null or l.actual is not null),
    count(*))
    into g
  from public.pay_check_line l where l.auto and l.auto_due >= d0 - 29 and l.auto_due <= d0 and l.state <> 'wait';
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'auto_line_changed', 'limit', 10));
  -- 잔액 차이: 최근 90일 잔액 맞추기로 맞춘 저금 중 −로 맞춘 것(G7)
  select public.metric_ratio(count(distinct m.goal_id) filter (where m.kind = 'out'), count(distinct m.goal_id))
    into g
  from public.goal_move m where m.reason_code = 'reconcile' and m.deleted_at is null and m.created_at >= t90;
  guard := guard || jsonb_build_array(g || jsonb_build_object('kind', 'reconcile_minus', 'limit', 20));
  select coalesce(jsonb_agg(x || jsonb_build_object('alert', (x->>'pct') is not null and (x->>'pct')::int > (x->>'limit')::int)),
                  '[]'::jsonb)
    into guard from jsonb_array_elements(guard) x;

  return jsonb_build_object('north_star', north, 'leading', lead_, 'guardrails', guard, 'at', now());
end;
$function$;

-- partner_change_now
create or replace function public.partner_change_now(p_space uuid, p_topic text, p_ref uuid, p_field text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  g public.goal;
  joint boolean := true;
  k text[];
  n integer;
  amt bigint;
begin
  if p_topic in ('goal', 'goal_meta') then
    select * into g from public.goal where id = p_ref and space_id = p_space and deleted_at is null;
    if g.id is null or (g.owner_user_id is not null and not joint) then
      return null;
    end if;
    return case
      when p_topic = 'goal' and p_field = 'amount' then public.raw_of(g.target_amount)
      when p_topic = 'goal' and p_field = 'deadline' then public.raw_of(g.deadline)
      when p_topic = 'goal_meta' and p_field = 'name' then public.raw_of(g.name) end;
  elsif p_topic = 'split' then
    if not exists (select 1 from public.salary_split where id = p_ref and space_id = p_space and owner_user_id is null) then
      return null;
    end if;
    k := string_to_array(p_field, ':');
    select count(*), sum(amount) into n, amt from public.split_line l
      where l.split_id = p_ref and l.kind::text = k[1]
        and l.goal_id is not distinct from nullif(k[2], '')::uuid
        and l.user_id is not distinct from nullif(k[3], '')::uuid
        and l.name is not distinct from nullif(array_to_string(k[4:], ':'), '');
    if n <> 1 then
      return null;
    end if;
    -- 남의 용돈 줄은 주인(또는 한 사람 관리형 관리하는 사람)만
    if k[1] = 'allowance' and not public.allowance_editable(p_space, nullif(k[3], '')::uuid) then
      return null;
    end if;
    return to_jsonb(amt);
  elsif p_topic = 'care' and p_field = 'memo' then
    return (select public.raw_of(c.memo) from public.care_day c
            where c.id = p_ref and c.space_id = p_space and c.deleted_at is null and not c.secret and c.auto is null);
  end if;
  return null;
end;
$function$;

-- join_saving_offer
create or replace function public.join_saving_offer()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('goal_id', t.goal_id, 'name', t.name)
  from public.join_saving_target(auth.uid()) t limit 1;
$function$;

-- join_saving_start
create or replace function public.join_saving_start(p_amount bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  gid uuid;
  nm text;
  me_name text := (select nickname from public.app_user where id = auth.uid());
begin
  if p_amount is null or p_amount < 1 or p_amount > 99999999999 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  select t.goal_id, t.name into gid, nm from public.join_saving_target(uid) t limit 1;
  if gid is null then
    raise exception 'no_offer' using errcode = '22023';
  end if;
  insert into public.goal_move (space_id, goal_id, kind, amount, created_by, reason_code, reason)
    values (sid, gid, 'in', p_amount, uid, 'custom', '합류할 때 모은 금액'); -- [확인 필요] 18 P-09 v3
  perform public.notify(o.id, sid, 'bundle_changed',
      coalesce(me_name || '님이', '파트너가') || ' ‘' || nm || '’에 모은 금액을 더했어요', null, -- [확인 필요] 14 v3
      '/salary/items/' || gid, 'piggy-bank', uid, 'join_saving:' || gid || ':' || uid)
    from public.app_user o where o.space_id = sid and o.status = 'active' and o.id <> uid;
  perform public.saving_after_change(gid);
  return jsonb_build_object('goal_id', gid);
end;
$function$;

-- month_us_saved
create or replace function public.month_us_saved(p_user uuid)
 RETURNS TABLE(total bigint, cnt integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sp public.couple_space;
  t bigint;
  n integer;
begin
  select s.* into sp from public.couple_space s join public.app_user u on u.space_id = s.id where u.id = p_user;
  return query select coalesce(sum(public.goal_saved(g.id)), 0)::bigint, count(*)::int from public.goal g
    where g.space_id = sp.id and g.deleted_at is null and g.closed_at is null;
end;
$function$;

-- send_month_us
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
      perform public.notify(u.id, sp.id, 'month_us', '이번 달 우리 둘', -- [확인 필요] 14 month_us
        '모은 금액과 다가올 일정을 확인해 보세요', '/', 'users', null, 'month_us:' || u.id || ':' || key);
    end if;
    cnt := cnt + 1;
  end loop;
  return cnt;
end;
$function$;

-- month_us_build_key
create or replace function public.month_us_build_key(p_user uuid, p_today date, p_key text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u public.app_user;
  sp public.couple_space;
  s record;
  prev bigint;
  hid boolean;
  cares jsonb;
  ncare integer;
  allow_ bigint;
  rid uuid;
begin
  select * into u from public.app_user where id = p_user;
  select * into sp from public.couple_space where id = u.space_id;
  select * into s from public.month_us_saved(p_user);
  select m.saved_total into prev from public.month_us m
    where m.user_id = p_user and m.sent_on < p_today order by m.sent_on desc limit 1;
  hid := false;
  select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'on', c.d) order by c.d, c.name)
           filter (where c.rn <= 3), '[]'::jsonb), count(*)
    into cares, ncare
    from (select x.name, x.d, row_number() over (order by x.d, x.name) rn
          from (select c.name, public.care_next_date(c, p_today) d from public.care_day c
                where c.space_id = sp.id and c.deleted_at is null
                  and (not c.secret or c.created_by = p_user)) x
          where x.d between p_today and p_today + 30) c;
  select sum(l.amount) into allow_ from public.split_line l join public.salary_split x on x.id = l.split_id
    where x.space_id = sp.id and l.kind = 'allowance' and l.user_id = p_user
      and x.owner_user_id is not distinct from (case when true then null else p_user end);
  insert into public.month_us (user_id, space_id, month_key, sent_on, saved_total, saved_delta, saving_count, hidden,
                               care, care_count, allowance)
    values (p_user, sp.id, p_key, p_today, s.total, case when prev is null then null else s.total - prev end, s.cnt, hid,
            cares, ncare, allow_)
    on conflict (user_id, month_key) do nothing
    returning id into rid;
  return rid;
end;
$function$;

-- send_note_reminders
create or replace function public.send_note_reminders(p_today date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := coalesce(p_today, public.kst_today());
  n record;
  uid uuid;
  cnt integer := 0;
begin
  for n in
    select x.id, x.space_id, x.name, x.due_on, x.goal_id, g.owner_user_id
    from public.saving_note x
    join public.couple_space s on s.id = x.space_id and s.deleted_at is null
    left join public.goal g on g.id = x.goal_id
    where x.deleted_at is null and not x.paid and x.due_on = today + 7
      and x.goal_id is not null and g.deleted_at is null
  loop
    for uid in
      select u.id from public.app_user u
      where u.space_id = n.space_id and u.status = 'active'
        and case
          when n.owner_user_id is not null then u.id = n.owner_user_id
          else true end
    loop
      perform public.notify(uid, n.space_id, 'saving_note_due',
        public.md_label(n.due_on) || ' ' || public.ko_is(n.name), null, -- [확인 필요] 14 ‘쓸 곳 메모 D-7’
        '/salary/items/' || n.goal_id || '/notes',
        'calendar-check', null, 'note_due:' || n.id || ':' || n.due_on || ':' || uid);
      cnt := cnt + 1;
    end loop;
  end loop;
  return cnt;
end;
$function$;

-- money_in_joint_auto
create or replace function public.money_in_joint_auto(p_space uuid, p_source text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_source = 'payday_auto' and exists (
    select 1 from public.couple_space s
    where s.id = p_space and true and s.couple_state = 'connected');
$function$;

-- space_goals
create or replace function public.space_goals()
 RETURNS SETOF goal
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when x.partner and x.hidden
      then jsonb_populate_record(g, jsonb_build_object('name', '개인 저축·투자', 'template', 'custom', 'details', '{}'::jsonb,
        'photo_path', null, 'photo_preset', null) -- [확인 필요]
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

-- revert_partner_change
create or replace function public.revert_partner_change(p_notification uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  g record;
  cnt integer := 0;
  actor uuid;
  sid uuid;
  first_noun text;
  first_target text;
  old_lines jsonb;
  k text[];
  who text := (select nickname from public.app_user where id = auth.uid());
begin
  if not exists (select 1 from public.notification where id = p_notification and user_id = uid) then
    raise exception 'no_notification' using errcode = '42501';
  end if;
  for g in select * from public.partner_change_group(p_notification) x where x.ok order by x.ids[1] loop
    actor := g.actor_id;
    sid := g.space_id;
    first_noun := coalesce(first_noun, g.noun);
    first_target := coalesce(first_target, g.target);
    if g.topic = 'goal' and g.field = 'amount' then
      update public.goal set target_amount = (g.before_raw #>> '{}')::bigint, version = version + 1,
          updated_at = now(), updated_by = uid
        where id = g.ref_id;
      perform public.goal_auto_achieve(g.ref_id);
      perform public.saving_unachieve(g.ref_id);
    elsif g.topic = 'goal' and g.field = 'deadline' then
      update public.goal set deadline = (g.before_raw #>> '{}')::date, version = version + 1,
          updated_at = now(), updated_by = uid
        where id = g.ref_id;
    elsif g.topic = 'goal_meta' and g.field = 'name' then
      update public.goal set name = g.before_raw #>> '{}', version = version + 1, updated_at = now(), updated_by = uid
        where id = g.ref_id;
    elsif g.topic = 'split' then
      k := string_to_array(g.field, ':');
      select jsonb_agg(jsonb_build_object('kind', kind, 'goal_id', goal_id, 'user_id', user_id, 'name', name, 'amount', amount))
        into old_lines from public.split_line where split_id = g.ref_id and kind <> 'send';
      update public.split_line l set amount = (g.before_raw #>> '{}')::bigint
        where l.split_id = g.ref_id and l.kind::text = k[1]
          and l.goal_id is not distinct from nullif(k[2], '')::uuid
          and l.user_id is not distinct from nullif(k[3], '')::uuid
          and l.name is not distinct from nullif(array_to_string(k[4:], ':'), '');
      update public.salary_split set version = version + 1, updated_at = now(), updated_by = uid where id = g.ref_id;
      perform public.log_split_changes(g.ref_id, old_lines);
      perform public.sync_checklist(g.ref_id);
    elsif g.topic = 'care' and g.field = 'memo' then
      update public.care_day set memo = g.before_raw #>> '{}', version = version + 1, updated_at = now(), updated_by = uid
        where id = g.ref_id;
    else
      continue;
    end if;
    update public.partner_change set reverted_at = now(), reverted_by = uid where id = any (g.ids);
    cnt := cnt + 1;
  end loop;
  if cnt = 0 then
    raise exception 'not_revertible' using errcode = '22023';
  end if;
  -- 돌리면서 내가 남긴 변경 기록은 아래 한 건으로 대신 알림(같은 알림 두 번 막음, 활동·주간 요약에는 그대로 셈)
  update public.partner_change set sent_at = now()
    where actor_id = uid and sent_at is null and created_at = now();
  perform public.notify(actor, sid, 'partner_change',
    coalesce(nullif(who, ''), '파트너') || '님이 이전 값으로 돌렸어요', -- [확인 필요] 14 v2.2 R-08
    first_noun || case when cnt > 1 then ', ' || (cnt - 1) || '개 더' else '' end,
    coalesce(first_target, '/'), null, uid, 'pcr:' || p_notification);
  return cnt;
end;
$function$;

-- complete_join
create or replace function public.complete_join(p_lines jsonb DEFAULT NULL::jsonb, p_version integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid := public.joining_space();
  v integer;
  merged jsonb := '[]'::jsonb;
  x jsonb;
  y jsonb;
  k text;
  idx integer;
  found_at integer;
begin
  select version into v from public.salary_split where space_id = sid and owner_user_id is null;
  perform public._accept_join(sid);
  if p_lines is not null then
    if p_version is not null and v is distinct from p_version then
      raise exception 'split_changed' using errcode = 'P0001';
    end if;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'goal_id', l.goal_id, 'user_id', l.user_id,
             'name', l.name, 'amount', l.amount, 'category', l.category, 'in_checklist', l.in_checklist,
             'auto_pay', l.auto_pay, 'auto_day', l.auto_day)) order by l.sort), '[]'::jsonb)
      into merged
      from public.split_line l join public.salary_split s on s.id = l.split_id
      where s.space_id = sid and s.owner_user_id is null and l.kind not in ('send', 'shared_account');
    for x in select * from jsonb_array_elements(p_lines) loop
      k := x->>'kind';
      if k = 'allowance' and not (x ? 'user_id') then
        x := x || jsonb_build_object('user_id', uid);
      end if;
      found_at := null;
      idx := 0;
      for y in select * from jsonb_array_elements(merged) loop
        if y->>'kind' = k and ((k = 'allowance' and y->>'user_id' = x->>'user_id')
            or (k = 'saving' and y->>'goal_id' = x->>'goal_id')
            or (k not in ('allowance', 'saving') and y->>'name' = btrim(x->>'name'))) then
          found_at := idx;
          exit;
        end if;
        idx := idx + 1;
      end loop;
      if found_at is null then
        merged := merged || jsonb_build_array(x);
      else
        merged := jsonb_set(merged, array[found_at::text], (merged->found_at) || x);
      end if;
    end loop;
    perform public.save_split(merged, null);
    perform public.start_checklist(null);
  end if;
  update public.couple_space set couple_state = 'connected' where id = sid and couple_state = 'not_joined';
  update public.invite set used_at = coalesce(used_at, now()) where space_id = sid and used_by = uid;
  update public.app_user
    set onboarding_step = case when p_lines is null then 'P-WAIT' else 'P-06' end,
        onboarding_done_at = coalesce(onboarding_done_at, now())
    where id = uid;
  update public.asset set owner_user_id = uid
    where space_id = sid and owner = 'person' and owner_user_id is null and created_by <> uid;
end;
$function$;

-- finish_join
create or replace function public.finish_join()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid := public.joining_space();
begin
  perform public._accept_join(sid);
  update public.couple_space set couple_state = 'connected' where id = sid and couple_state = 'not_joined';
  update public.invite set used_at = coalesce(used_at, now()) where space_id = sid and used_by = uid;
  update public.app_user set onboarding_step = 'P-11', onboarding_done_at = coalesce(onboarding_done_at, now())
    where id = uid;
  update public.asset set owner_user_id = uid
    where space_id = sid and owner = 'person' and owner_user_id is null and created_by <> uid;
end;
$function$;

-- ── 2. RLS ──
alter policy split_line_select on public.split_line using (public.is_space_member(space_id));
alter policy pay_check_line_select on public.pay_check_line using (public.is_space_member(space_id));
alter policy saving_note_select on public.saving_note
  using (public.is_space_member(space_id) and public.saving_note_visible(goal_id));
alter policy saving_note_insert on public.saving_note
  with check (public.is_space_member(space_id) and public.saving_note_editable(goal_id) and not paid);
alter policy saving_note_update on public.saving_note
  using (public.is_space_member(space_id) and public.saving_note_editable(goal_id))
  with check (public.is_space_member(space_id) and public.saving_note_editable(goal_id));
alter policy photo_select on public.photo
  using (public.is_space_member(space_id)
    and (goal_id is null or exists (select 1 from public.goal g where g.id = photo.goal_id))
    and (care_record_id is null or exists (select 1 from public.care_record r where r.id = photo.care_record_id)));
alter policy salary_change_select on public.salary_change
  using (user_id = auth.uid() or (public.is_space_member(space_id) and exists (
    select 1 from public.couple_space s where s.id = salary_change.space_id and s.couple_state = 'connected')));
grant execute on function public.saving_note_visible(uuid), public.saving_note_editable(uuid) to authenticated;

-- ── 3. 함수·트리거 지움 ──
drop trigger if exists recalc_send_line on public.app_user;
drop trigger if exists recalc_send_line on public.split_line;
drop trigger if exists app_user_space_send on public.app_user;
drop trigger if exists plan_share_all on public.app_user;
drop trigger if exists mode_request_send_intent on public.mode_change_request;
drop function public.request_mode_change(boolean,boolean,text,text);
drop function public.answer_mode_change(uuid,boolean);
drop function public.cancel_mode_change(uuid);
drop function public.resolve_manage_style(boolean,boolean,text);
drop function public.my_manage_style();
drop function public.apply_manage_style(uuid,boolean,boolean,public.salary_mode,uuid);
drop function public.set_salary_mode(public.salary_mode);
drop function public.set_join_salary_mode(public.salary_mode);
drop function public.claim_pending_manager(uuid,uuid);
drop function public.partner_plan_view(uuid);
drop function public.split_line_visible(uuid,uuid,public.split_line_kind);
drop function public.check_line_visible(uuid,uuid,public.split_line_kind);
drop function public.plan_row_visible(uuid,uuid,public.split_line_kind);
drop function public.plan_share_all();
drop function public.recalc_send_line(uuid);
drop function public.recalc_send_line_user();
drop function public.recalc_send_line_allowance();
drop function public.mode_request_send_intent();
drop function public.app_user_space_send();
drop function public.propose_split(text,bigint,text,bigint);
drop function public.answer_split(uuid,boolean);
drop function public.apply_shared_account(uuid);
drop function public.bundle_create(uuid,text,bigint,date,boolean);
drop function public.bundle_join(uuid,uuid);
drop function public.bundle_update(uuid,text,bigint,date,boolean);
drop function public.bundle_leave(uuid);
drop function public.bundle_set_visibility(uuid,boolean,boolean);
drop function public.bundle_view(uuid);
drop function public.bundle_total(uuid);
drop function public.bundle_refresh(uuid);
drop function public.bundle_each_open(uuid);
drop function public.bundle_month_gain(uuid,date);
drop function public.achieve_bundle(uuid);
drop function public.notify_my_allowance(uuid,uuid);
drop function public.joint_only_convert();
drop function public.joint_merge_space(uuid);
drop function public.saving_note_visible(uuid,uuid);
drop function public.saving_note_editable(uuid,uuid);

-- ── 4. 열·표 지움 ──
delete from public.saving_note where goal_id is null; -- 묶음 메모는 20270112090000에서 저금으로 옮김, 남은 것 없음
alter table public.saving_note drop column bundle_id;
alter table public.saving_note alter column goal_id set not null;
alter table public.goal drop column bundle_id, drop column visibility;
alter table public.split_line drop column shared_account_id;
alter table public.app_user drop column plan_share, drop column default_visibility, drop column send_intent_space;
alter table public.couple_space drop constraint if exists couple_space_joint_only;
alter table public.couple_space drop column salary_mode, drop column shared_living, drop column shared_saving,
  drop column manager_user_id, drop column manager_pending_partner;
drop table public.mode_change_request;
drop table public.shared_account;
drop table public.saving_bundle;
