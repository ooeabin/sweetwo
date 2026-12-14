-- 2026-12-14 사용자 결정 “그냥 다 지울 수 있게 하자”: 월 수입 계획 템플릿은 **어떤 것이든** 지울 수 있다.
-- 예전(ADR 0012 결정 6)에는 ‘이번 달 쓰는 템플릿’을 지울 수 없어, 템플릿이 한 벌뿐이면 지우는 길이 아예 없었다.
--
-- 지운 것이 이번 달 쓰는 템플릿이면 뒤처리를 한다:
--   ① 남은 템플릿이 있으면 그중 하나를 이번 달 쓰는 템플릿으로(가장 먼저 만든 것) 옮기고 확인 목록을 다시 맞춘다
--   ② 남은 템플릿이 없으면 이번 사이클 확인 목록에서 **아직 확인하지 않은 줄만** 지운다.
--      이미 확인·건너뛴 줄은 그대로 둔다(그 줄은 모은 금액에 이미 반영됐다. pay_check_line.split_line_id는
--      on delete set null이라 템플릿을 지워도 기록 자체는 남는다)
create or replace function public.split_template_delete(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  was_active boolean := sp.is_active;
  nxt uuid;
  c public.pay_checklist;
  today date := public.kst_today();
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
  -- 템플릿이 하나도 없음: 이번 사이클 확인 목록의 대기 줄만 비운다
  select c0.* into c from public.pay_checklist c0
    where c0.space_id = sp.space_id and c0.owner_user_id is not distinct from sp.owner_user_id
      and c0.cycle_start <= today and c0.cycle_end >= today;
  if c.id is null then
    return;
  end if;
  delete from public.pay_check_line where checklist_id = c.id and state = 'wait';
  perform public.checklist_restate(c.id);
end;
$$;
revoke all on function public.split_template_delete(uuid) from public, anon;
grant execute on function public.split_template_delete(uuid) to authenticated;
