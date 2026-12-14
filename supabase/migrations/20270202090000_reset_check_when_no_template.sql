-- 2026-12-14 사용자 결정 “템플릿 자체가 없어지는 건데 이번 달 수입 체크 자체가 초기화되는 거지”:
-- 이번 달 쓰는 템플릿을 지웠는데 남은 템플릿이 하나도 없으면, 확인 목록을 **처음으로 되돌린다**.
-- 20270131090000에서는 대기 줄만 지우고 확인·건너뛴 줄을 남겼는데, 비출 템플릿이 없어진 마당에
-- 확인 기록만 남으면 W-02에 반쪽짜리 목록이 남는다. 그래서 그 사이클 줄을 모두 지운다.
--   - 확인했던 저축·투자 줄이 사라지므로 그만큼 모은 금액도 줄어든다(체크를 푼 것과 같다).
--     목표 금액 아래로 내려가면 달성도 되돌린다(saving_unachieve, check_pay_line과 같은 규칙).
--   - 확인 목록 행 자체는 남긴다(지우면 auto_income_at이 사라져 같은 사이클에 자동 입금 기록이
--     한 번 더 들어간다). 줄이 0개면 W-02는 다시 첫 사용 안내(20 W-02 0b)를 보여 준다.
--   - 자동으로 넣은 입금 기록(money_in payday_auto)은 그대로 둔다 — 실제로 들어온 돈이고
--     고치거나 지우는 자리는 입금 기록(W-20b)이다.
-- 남은 템플릿이 있으면 예전 그대로(가장 먼저 만든 한 벌로 옮기고 sync_checklist: 확인한 줄은 그대로).
create or replace function public.split_template_delete(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  was_active boolean := sp.is_active;
  nxt uuid;
  c public.pay_checklist;
  today date := public.kst_today();
  goals uuid[];
  gid uuid;
begin
  delete from public.salary_split where id = sp.id;
  if not was_active then
    return;
  end if;
  select id into nxt from public.salary_split
    where space_id = sp.space_id and owner_user_id is not distinct from sp.owner_user_id
    order by created_at
    limit 1;
  if nxt is not null then
    update public.salary_split
      set is_active = true, updated_by = auth.uid(), updated_at = now(), version = version + 1
      where id = nxt;
    perform public.sync_checklist(nxt);
    return;
  end if;
  -- 템플릿이 하나도 없음: 이번 사이클 확인 목록을 처음으로
  select c0.* into c from public.pay_checklist c0
    where c0.space_id = sp.space_id and c0.owner_user_id is not distinct from sp.owner_user_id
      and c0.cycle_start <= today and c0.cycle_end >= today;
  if c.id is null then
    return;
  end if;
  select array_agg(distinct l.goal_id) into goals from public.pay_check_line l
    where l.checklist_id = c.id and l.kind = 'saving' and l.goal_id is not null and l.state = 'checked';
  delete from public.pay_check_line where checklist_id = c.id;
  -- 줄이 0개면 ‘다 했어요’가 아니라 열린 상태로 둔다(확인할 게 없어서 끝난 달과 다르다)
  update public.pay_checklist set state = 'open' where id = c.id and state <> 'closed';
  foreach gid in array coalesce(goals, '{}'::uuid[]) loop
    perform public.saving_unachieve(gid);
  end loop;
end;
$$;
revoke all on function public.split_template_delete(uuid) from public, anon;
grant execute on function public.split_template_delete(uuid) to authenticated;
