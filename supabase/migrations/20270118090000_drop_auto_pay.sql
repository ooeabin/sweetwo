-- 2026-12-02 사용자 결정(출시 전, 실사용자 데이터 없음): ‘은행에서 자동으로 보내요’(auto_pay)를 없앰.
-- 앱은 돈을 옮기지 않는데 자동 확인은 ‘돈이 나갔다’고 단정하는 것이라(자동이체는 잔액 부족으로 실패할 수 있음)
-- 체크리스트에 ‘내가 확인한 것’과 ‘앱이 대신 체크한 것’이 섞였음. 확인 목록의 모든 줄을 사람이 확인한다.
-- spec 06 3-1·07 3장·20 W-01 7a, DEV_GUIDE ‘자동 줄 없앰’.
--
-- 1단계(이 마이그레이션): 켜져 있던 자동 줄을 끄고, 서버가 auto_pay·auto_day 입력을 무시하며,
--    나가는 날 자동 확인(pg_cron auto-confirm-lines)을 멈춘다. 열·함수는 그대로 둔다(2단계 원칙, #506 선례).
-- 2단계(나중): split_line.auto_pay·auto_day, pay_check_line.auto·auto_due,
--    auto_confirm_due_lines()·confirm_auto_lines() 삭제.

-- 1) 켜져 있던 자동 줄을 손 줄로. 아직 대기 중인 확인 줄도 같이(이미 자동으로 확인된 줄은 그대로 둔다 —
--    모은 금액에 이미 반영됐고 사용자가 되돌릴 수 있다)
update public.split_line set auto_pay = false, auto_day = null where auto_pay;
update public.pay_check_line set auto = false, auto_due = null where auto and state = 'wait';

-- 2) 새 줄 기본값: 늘 손 줄(예전 kind send·shared_account는 ADR 0011·#506으로 이미 없앤 종류)
create or replace function public.split_line_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.in_checklist := coalesce(new.in_checklist, new.kind not in ('living', 'allowance'));
  -- 2026-12-02: 자동 줄 없앰. 입력과 상관없이 늘 false
  new.auto_pay := false;
  new.auto_day := null;
  return new;
end;
$$;

-- 3) 줄 설정은 ‘확인 목록에 넣기’만 받는다(auto_pay·auto_day 키는 무시, bad_day 검사도 없앰)
create or replace function public.split_lines_configure(p_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  it jsonb;
  l public.split_line;
  sp public.salary_split;
  splits uuid[] := '{}';
  s uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 60 then
    raise exception 'bad_items' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into l from public.split_line where id = (it->>'id')::uuid for update;
    if l.id is null then
      raise exception 'no_split' using errcode = '42501';
    end if;
    sp := public.split_editable(l.split_id);
    if not public.line_owner_ok(l.user_id) then
      raise exception 'not_owner' using errcode = '42501';
    end if;
    -- 2026-12-02: auto_pay·auto_day는 받지 않음(보내와도 무시)
    update public.split_line set
      in_checklist = case when it ? 'in_checklist' then (it->>'in_checklist')::boolean else in_checklist end
      where id = l.id;
    if not (sp.id = any (splits)) then
      splits := splits || sp.id;
    end if;
  end loop;
  foreach s in array splits loop
    perform public.split_touch(s);
    perform public.sync_checklist(s);
  end loop;
end;
$$;

-- 4) 나가는 날 자동 확인을 멈춤: 예약을 내리고 함수는 아무것도 하지 않게(2단계에서 삭제)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('auto-confirm-lines');
  end if;
exception
  when others then null; -- 예약이 없으면(로컬·CI) 넘어감
end $$;

-- 반환형(integer)은 그대로 둔다: create or replace는 반환형을 바꾸지 못한다(2단계에서 함수째 삭제)
create or replace function public.auto_confirm_due_lines(p_today date default null)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  -- 2026-12-02 자동 줄 없앰: 확인할 자동 줄이 없으므로 늘 0
  return 0;
end;
$$;
revoke all on function public.auto_confirm_due_lines(date) from public, anon, authenticated;
