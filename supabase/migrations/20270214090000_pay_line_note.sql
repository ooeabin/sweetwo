-- 2026-12-18 사용자 결정 “다른 금액으로 했어요 누르면 화면 넘어가게 하지 말고 그 바텀시트 내에서
-- 어떤 금액으로 했는지(필수), 사유(선택) 받자”: 확인 줄에 사유 한 줄을 더한다(추가만, 20270213 다음).
-- 사유는 그 줄을 다른 금액으로 확인했을 때만 남고, 체크를 풀면 같이 지워진다.
alter table public.pay_check_line add column if not exists note text;
comment on column public.pay_check_line.note is
  '다른 금액으로 확인한 사유 한 줄(40자, 2026-12-18 사용자 결정). 체크를 풀면 비운다';

-- 열 권한: 앱은 함수로만 쓴다(직접 update 없음)
revoke update (note) on public.pay_check_line from authenticated;

create or replace function public.check_pay_line(
  p_line uuid,
  p_state text,
  p_actual bigint default null::bigint,
  p_note text default null::text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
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
  note_ text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into l from public.pay_check_line where id = p_line for update;
  if l.id is null or l.space_id is distinct from sid then
    raise exception 'no_line' using errcode = '42501';
  end if;
  select * into c from public.pay_checklist where id = l.checklist_id;
  if c.owner_user_id is not null and c.owner_user_id <> uid then
    raise exception 'not_owner' using errcode = '42501';
  end if;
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
  if p_state = 'checked' and l.state = 'checked' and l.checked_by is not null and l.checked_by <> uid then
    raise exception 'already_checked' using errcode = 'P0001';
  end if;
  if p_actual is not null and (p_actual < 0 or p_actual > 99999999999) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if note_ is not null and length(note_) > 40 then
    raise exception 'bad_note' using errcode = '22023';
  end if;
  select count(*) filter (where state = 'wait' and not auto) into manual_before
    from public.pay_check_line where checklist_id = c.id;
  to_state := case when p_state = 'checked' and p_actual = 0 then 'skipped'
                   when p_state = 'wait' and (late_ or c.state = 'closed') then 'skipped'
                   else p_state end;
  update public.pay_check_line set
    state = to_state,
    actual = case when p_state = 'checked' and p_actual is not null and p_actual > 0 then p_actual end,
    -- 사유는 다른 금액으로 확인했을 때만 남긴다(체크를 풀면 비움)
    note = case when p_state = 'checked' and p_actual is not null and p_actual > 0 then note_ end,
    checked_by = case when to_state = 'wait' or (p_state = 'wait' and late_) then null else uid end,
    checked_at = case when to_state = 'wait' or (p_state = 'wait' and late_) then null else now() end,
    on_behalf = false,
    late = late_ and p_state <> 'wait'
  where id = p_line
  returning * into l;
  perform public.checklist_restate(c.id);
  if p_state <> 'wait' then
    perform public.pay_auto_income(c.id);
  end if;
  select count(*) filter (where state = 'wait' and not auto) into manual_after
    from public.pay_check_line where checklist_id = c.id;
  if not late_ and manual_before > 0 and manual_after = 0 and c.owner_user_id = uid then
    select id into other from public.app_user
      where space_id = c.space_id and status = 'active' and id <> uid limit 1;
    if other is not null then
      mixed := exists (select 1 from public.pay_check_line where checklist_id = c.id and state = 'skipped');
      perform public.notify(other, c.space_id, 'partner_done',
        coalesce(who || '님이', '파트너가') || ' ' || public.md_label(c.cycle_start) || ' 월 수입 확인을 마쳤어요',
        null, '/salary?who=' || uid, null, uid, 'done:' || c.id);
    end if;
  end if;
  if l.kind = 'saving' and l.goal_id is not null then
    perform public.saving_unachieve(l.goal_id);
  end if;
end;
$function$;
revoke all on function public.check_pay_line(uuid, text, bigint, text) from public, anon;
grant execute on function public.check_pay_line(uuid, text, bigint, text) to authenticated;
