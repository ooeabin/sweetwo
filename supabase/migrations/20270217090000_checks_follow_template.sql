-- 2026-12-18 사용자 결정 “기존 결정을 바꿔야 하는 거 아닌가” → ‘같이 지운다(일관성)’
--
-- 20270216090000에서 템플릿 줄을 지우면 그 줄의 이번 사이클 확인 기록도 지우기로 했다. 같은 이유로
-- **이번 달 쓰는 템플릿을 바꿀 때도** 새 템플릿에 없는 줄의 확인 기록을 남기지 않는다. 확인 목록에는 늘
-- ‘지금 템플릿에 있는 줄’만 보이는 게 규칙이다(예전 20270125090000 계약 6 “이미 확인한 줄은 그대로”와
-- 20 W-01t 6번 “이미 확인했거나 건너뛴 줄은 그대로”를 이 결정이 대신한다).
--
-- 규칙을 `sync_checklist` 한 곳에 둔다 — 템플릿 저장(줄 지우기), 템플릿 바꾸기, 템플릿 지우기(활성 옮김)가
-- 모두 이 함수를 지나므로 길마다 따로 지울 필요가 없다. 20270216090000의 `drop_line_checks`는 줄을 지우며
-- 바로 부르는 길(지출 줄·저축·투자 줄 빼기)에 그대로 남겨 둔다.
--
-- 최신 정본 20270205090000_sync_upcoming_checklist.sql의 sync_checklist에 ‘템플릿에 없는 줄 지우기’ 한 문단만 더한다.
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
  -- 2026-12-18: 지금 템플릿에 없는 줄은 확인·건너뜀 줄이어도 목록에서 뺀다(위 머리말)
  delete from public.pay_check_line x
    where x.checklist_id = c.id
      and not exists (
        select 1 from public.split_line l
        cross join lateral public.pay_line_shares(l.space_id, l.user_id, l.amount, l.starter_amount) p
        where l.split_id = p_split and l.in_checklist and p.planned > 0
          and (x.user_id is not distinct from p.who or x.user_id is null)
          and (x.split_line_id = l.id or (x.kind = l.kind
            and x.goal_id is not distinct from l.goal_id
            and x.name is not distinct from l.name)));
  insert into public.pay_check_line (checklist_id, space_id, split_line_id, kind, goal_id, user_id, name, planned, sort,
                                     auto, auto_due)
    select c.id, l.space_id, l.id, l.kind, l.goal_id, p.who, l.name, p.planned, l.sort,
      l.auto_pay, case when l.auto_pay then public.auto_due_date(c.cycle_start, c.cycle_end, l.auto_day) end
    from public.split_line l
    -- ADR 0013: ‘같이’ 줄은 사람마다 자기 몫 한 줄
    cross join lateral public.pay_line_shares(l.space_id, l.user_id, l.amount, l.starter_amount) p
    where l.split_id = p_split and l.in_checklist and p.planned > 0
      -- 이미 확인한 줄은 금액·상태를 그대로 둔다(줄이 템플릿에 남아 있는 한). 사람이 채워진 줄은 그 사람 것만,
      -- 아직 쪼개지지 않은 옛 줄(user_id null)은 두 사람 몫을 모두 막는다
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
