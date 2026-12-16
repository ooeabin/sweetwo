-- 월 수입날 전에 만든 체크 목록도 현재 지정한 템플릿에 맞춘다(ADR 0014).
create or replace function public.sync_checklist(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.pay_checklist;
  today date := public.kst_today();
begin
  select c0.* into c from public.pay_checklist c0
    join public.salary_split s on s.id = p_split and s.is_active
    where c0.space_id = s.space_id and c0.owner_user_id is not distinct from s.owner_user_id
      and c0.cycle_end >= today and c0.state <> 'closed'
    order by c0.cycle_start, c0.id
    limit 1;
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

-- 미리 만든 목록과 빈 목록은 기존 함수가 건너뛴 경우가 있어 한 번 다시 맞춘다.
-- 현재 화면에서 쓰는 목록 하나만 고르고 확인·건너뜀 줄은 sync_checklist가 보존한다.
do $$
declare
  target record;
  today date := public.kst_today();
begin
  for target in
    select s.id
    from public.salary_split s
    cross join lateral (
      select c.id, c.split_id, c.cycle_start
      from public.pay_checklist c
      where c.space_id = s.space_id and c.owner_user_id is not distinct from s.owner_user_id
        and c.cycle_end >= today and c.state <> 'closed'
      order by c.cycle_start, c.id
      limit 1
    ) current_checklist
    where s.is_active
      and (
        current_checklist.cycle_start > today
        or current_checklist.split_id is distinct from s.id
        or (
          not exists (
            select 1 from public.pay_check_line l where l.checklist_id = current_checklist.id
          )
          and exists (
            select 1 from public.split_line l
            where l.split_id = s.id and l.in_checklist and l.amount > 0
          )
        )
      )
  loop
    perform public.sync_checklist(target.id);
  end loop;
end;
$$;
