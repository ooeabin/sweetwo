-- 2026-12-17 사용자 결정 “모은 금액 개념 자체를 빼라”(목표 금액·이미 모은 금액을 없앤 20270212090000에 이어).
-- 저축·투자는 이제 **이름 + 매달 모을 금액**뿐이다. 쌓인 금액(모은 금액)이라는 것이 없어서 거기에 딸린 것도
-- 모두 없앤다: 모은 금액 셈(goal_saved·goal_saved_sums), 바로잡기(W-10b), 잔액 맞추기(W-10c),
-- 수입을 저축·투자에 나눠 넣기(W-20a), 합류 때 모은 금액 더하기(P-09), 쓸 곳 메모 ‘냈어요’의 빼기,
-- 바로잡기 알림(saving_adjusted)과 주간 ‘같이 모으기’ 요약(weekly_saving).
--
-- ■ 지우는 RPC(앱이 부르던 것): adjust_saving, undo_saving_adjust, reconcile_savings, distribute_money_in,
--   join_saving_offer, join_saving_start, goal_saved, goal_saved_sums, goal_move_reasons
-- ■ 남기되 뜻이 바뀌는 것: mark_note_paid(표시만), unpay_saving_note(표시 되돌리기), money_in_set(나눠 넣은 합 검사 없음)
-- ■ 테이블 goal_move·goal_move_public 보기는 **지우지 않는다**(스키마는 2단계: 쓰지 않는 상태로 두고 나중에 지움).
--   앞으로 줄이 생기지 않도록 insert를 막는 트리거만 둔다.
-- 스키마 변화는 트리거 하나뿐이고 열·타입은 그대로다.

-- ─────────────────────────── 1) 앱이 부르던 모은 금액 RPC 지우기 ───────────────────────────
drop function if exists public.adjust_saving(uuid, bigint, public.goal_move_reason, text, boolean, uuid);
drop function if exists public.adjust_saving(uuid, bigint, public.goal_move_reason, text, boolean);
drop function if exists public.undo_saving_adjust(uuid);
drop function if exists public.reconcile_savings(jsonb);
drop function if exists public.distribute_money_in(uuid, jsonb);
drop function if exists public.join_saving_offer();
drop function if exists public.join_saving_start(bigint);
drop function if exists public.goal_move_reasons(uuid);

-- 모은 금액 셈은 **늘 0**으로 둔다(지우지 않음): join_context·지표 같은 서버 함수가 아직 부르고,
-- 그 함수들을 한꺼번에 고치는 것보다 값이 0인 쪽이 안전하다. 앱은 더 이상 부르지 않는다.
create or replace function public.goal_saved(p_goal uuid)
returns bigint language sql immutable security definer set search_path = '' as $$
  select 0::bigint;
$$;

create or replace function public.goal_saved_sums()
returns table(goal_id uuid, saved bigint) language sql stable security definer set search_path = '' as $$
  select g.id, 0::bigint from public.goal g
  where g.deleted_at is null and public.is_space_member(g.space_id);
$$;

-- ─────────────────────────── 2) 쓸 곳 메모 ‘냈어요’는 표시만 ───────────────────────────
create or replace function public.mark_note_paid(p_note uuid, p_subtract boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  n public.saving_note;
begin
  select * into n from public.saving_note where id = p_note and deleted_at is null for update;
  if n.id is null or not public.saving_note_editable(n.goal_id) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  if n.paid then
    raise exception 'already_paid' using errcode = '22023';
  end if;
  -- 2026-12-17: 모은 금액이 없어 뺄 것이 없다(p_subtract는 옛 앱 호환으로만 받고 무시한다)
  update public.saving_note set paid = true, paid_at = now(), paid_move_id = null where id = n.id;
  return null;
end;
$$;

create or replace function public.unpay_saving_note(p_note uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  n public.saving_note;
begin
  select * into n from public.saving_note where id = p_note and deleted_at is null for update;
  if n.id is null or not public.saving_note_editable(n.goal_id) then
    raise exception 'not_found' using errcode = '42501';
  end if;
  update public.saving_note set paid = false, paid_at = null, paid_move_id = null where id = n.id;
end;
$$;

-- ─────────────────────────── 3) 돈 움직임(goal_move)은 더 쌓지 않는다 ───────────────────────────
-- 테이블과 보기는 2단계로 지우려고 남긴다. 새 줄만 막는다(지난 줄은 아무 데도 쓰이지 않는다).
create or replace function public.goal_move_closed()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception 'goal_move_closed' using errcode = '22023';
end;
$$;
drop trigger if exists goal_move_closed on public.goal_move;
create trigger goal_move_closed before insert on public.goal_move
  for each row execute function public.goal_move_closed();

-- ─────────────────────────── 4) 수입 고치기: 나눠 넣은 합 검사 없애기 ───────────────────────────
-- 20270211090000의 money_in_set에서 ‘나눠 넣은 합보다 적게 못 고침’(bad_amount)만 뺀다. 나머지는 그대로.
create or replace function public.money_in_set(p_id uuid, p_amount bigint default null,
  p_received_on date default null, p_kind public.money_in_kind default null,
  p_name text default null, p_clear_name boolean default false)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  m public.money_in;
  nm text := nullif(btrim(p_name), '');
begin
  select * into m from public.money_in where id = p_id and owner_user_id = uid and deleted_at is null;
  if m.id is null then
    raise exception 'not_found' using errcode = '42501';
  end if;
  if p_amount is not null and (p_amount <= 0 or p_amount > 99999999999) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if p_received_on is not null and p_received_on > public.kst_today() then
    raise exception 'future_date' using errcode = '22023';
  end if;
  if nm is not null and char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  update public.money_in
    set amount = coalesce(p_amount, amount),
        received_on = coalesce(p_received_on, received_on),
        kind = coalesce(p_kind, kind),
        name = case when p_clear_name then null else coalesce(nm, name) end
    where id = m.id;
end;
$$;
revoke all on function public.money_in_set(uuid, bigint, date, public.money_in_kind, text, boolean) from public, anon;
grant execute on function public.money_in_set(uuid, bigint, date, public.money_in_kind, text, boolean) to authenticated;

-- ─────────────────────────── 5) 저축·투자 알림: 바로잡기·주간 요약 없애기 ───────────────────────────
-- send_weekly_summary는 파트너 변경 요약(partner_change)만 남기고, ‘이번 주 같이 모으기’ 줄(weekly_saving)은 내지 않는다.
-- 지난 알림도 지운다(누르면 없는 값으로 가는 줄이라).
delete from public.notification where kind in ('saving_adjusted', 'weekly_saving');

create or replace function public.send_weekly_summary(p_today date default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  today date := coalesce(p_today, public.kst_today());
  r record;
  title text;
  b record;
  cnt integer := 0;
begin
  for r in
    with w as (
      select c.* from public.partner_change c
      where (c.created_at at time zone 'Asia/Seoul')::date between today - 7 and today - 1
    ),
    m as (
      select w.receiver_id, w.actor_id, w.space_id, w.topic, w.ref_id, w.field,
        (array_agg(w.before_v order by w.id))[1] as b, (array_agg(w.after_v order by w.id desc))[1] as a
      from w group by w.receiver_id, w.actor_id, w.space_id, w.topic, w.ref_id, w.field
    )
    select m.receiver_id, m.actor_id, m.space_id, count(*)::int as n
    from m
    join public.app_user u on u.id = m.receiver_id and u.space_id = m.space_id and u.status = 'active'
    where m.b is distinct from m.a
    group by m.receiver_id, m.actor_id, m.space_id
  loop
    title := '이번 주 ' || coalesce(nullif((select nickname from public.app_user where id = r.actor_id), '') || '님이', '파트너가') || ' ' || r.n || '가지를 바꿨어요';
    perform public.notify(r.receiver_id, r.space_id, 'weekly_summary', title,
      null, '/notifications', null, r.actor_id, 'weekly:' || r.receiver_id || ':' || today);
    select * into b from public.weekly_mail_body(r.receiver_id, r.actor_id, today);
    perform public.enqueue_mail(r.receiver_id, 'weekly_summary', 'partner_change', title, b.body_text, b.body_html,
      false, 'weekly:' || r.receiver_id || ':' || today);
    cnt := cnt + 1;
  end loop;
  -- 2026-12-17 ‘모은 금액 없애기’: 주간 ‘같이 모으기’ 요약(weekly_saving) 줄은 없앴다
  return cnt;
end;
$$;
