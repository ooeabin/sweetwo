-- 사용할 곳 메모(W-14·W-14a) 2단계 정리(2026-12-30 사용자 결정 ‘없어진 개념 정리’, 앱은 #694에서 화면·API를 지움).
-- 앱이 읽는 곳이 0인 것을 확인한 뒤 지운다(14 D-7 알림, 20 W-14, 26 WG-04).
-- 1) cron ‘send-note-reminders’(매일 09:00 KST D-7 알림)를 내리고 send_note_reminders를 지움
-- 2) mark_note_paid·unpay_saving_note(2026-12-17부터 표시만 하던 것)·saving_note_visible·saving_note_editable 지움
-- 3) move_owned_rows(연결 해제 때 내 것 옮기기)에서 saving_note 줄을 뺌
-- 4) goal_move.note_id(냈어요 기록이 가리키던 메모)와 뷰 goal_move_public의 그 열을 지움
-- 5) Realtime 발행에서 saving_note를 빼고 표를 지움. notification.kind 'saving_note_due' 값은 enum이라 남김(더 보내지 않음)

-- ── 1. cron·알림 함수 ──
do $$
begin
  if exists (select 1 from cron.job where jobname = 'send-note-reminders') then
    perform cron.unschedule('send-note-reminders');
  end if;
end $$;
drop function if exists public.send_note_reminders(date);

-- ── 2. 메모 함수 ──
drop function if exists public.mark_note_paid(uuid, boolean);
drop function if exists public.unpay_saving_note(uuid);

-- ── 3. move_owned_rows: saving_note 줄만 뺌(나머지는 20270122090000 그대로) ──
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

  -- 주인이 나인 저금과 모은 내역(사용할 곳 메모는 2026-12-30 없앰)
  select coalesce(array_agg(id), '{}') into goals from public.goal
    where space_id = p_from and owner_user_id = p_user;
  update public.goal set space_id = p_to where id = any (goals);
  update public.goal_move set space_id = p_to where goal_id = any (goals);

  -- 혼자 월급 계획: 내 용돈 + 주인이 나인 줄(설정 그대로)
  select id into js from public.salary_split where space_id = p_from and owner_user_id is null and is_active;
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

-- ── 4. goal_move.note_id와 뷰 ──
drop view if exists public.goal_move_public;
alter table public.goal_move drop column if exists note_id;
create view public.goal_move_public with (security_invoker = true) as
  select id, space_id, goal_id, kind, amount, created_by, created_at, reason_code, hide_from_summary, money_in_id
  from public.goal_move where deleted_at is null;
grant select on public.goal_move_public to authenticated;

-- ── 5. 표(정책이 saving_note_visible·editable에 기대고 있어 표를 먼저 지우고 함수를 지움) ──
alter publication supabase_realtime drop table public.saving_note;
drop table public.saving_note;
drop function if exists public.saving_note_visible(uuid);
drop function if exists public.saving_note_editable(uuid);
