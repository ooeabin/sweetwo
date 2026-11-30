-- 2026-11-30 사용자 결정: 두 사람 날짜(O-12 다시 씀, S-11h, 홈 머리 D-day). 스키마는 추가만.
-- 1) couple_space.dating_start_date: 연애를 시작한 날(연애 중이에요, 결혼 준비 중 + 결혼식 ‘아직 안 정했어요’). 오늘까지
-- 2) 캘린더 ‘연애를 시작한 날’ 자동 기념일(auto 'dating'): 결혼기념일(auto 'wedding')과 같은 방식.
--    날짜를 넣으면 하나 만들고, 바꾸면 옮기고(사람이 날짜를 고쳤으면 그대로), 날짜를 지우면(답이 바뀜) 자동으로 만든 것만 지움
--    (직접 고쳤거나 기록이 있으면 그대로). 사람이 지운 뒤(deleted_at)에는 다시 만들지 않음
-- 3) 용어 ‘사귄 날’ → ‘연애를 시작한 날’: 이미 저장된 kind dating_anniversary 이름도 바꿈(출시 전)
-- 4) 상대 알림: 연애를 시작한 날을 바꾸면 ‘두 사람 정보를 바꿨어요’(결혼한 날과 같은 방식)

alter table public.couple_space add column dating_start_date date; -- 연애를 시작한 날(O-12, S-11h)
grant update (dating_start_date) on public.couple_space to authenticated;

alter table public.care_day drop constraint if exists care_day_auto_check;
alter table public.care_day add constraint care_day_auto_check check (auto in ('wedding', 'dating'));

update public.care_day set name = '연애를 시작한 날' where kind = 'dating_anniversary' and name = '사귄 날';

-- 연애를 시작한 날 자동 기념일 맞추기(sync_wedding_care와 같은 규칙)
create or replace function public.sync_dating_care(p_space uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  sp public.couple_space;
  c public.care_day;
  m smallint;
  d smallint;
begin
  select * into sp from public.couple_space where id = p_space;
  if sp.id is null then
    return;
  end if;
  select * into c from public.care_day where space_id = p_space and auto = 'dating';
  if sp.dating_start_date is null then
    if c.id is not null and c.deleted_at is null and c.auto_moves
       and not exists (select 1 from public.care_record r where r.care_day_id = c.id) then
      perform set_config('sweetwo.care_auto', '1', true);
      delete from public.care_day where id = c.id;
      perform set_config('sweetwo.care_auto', '', true);
    end if;
    return;
  end if;
  m := extract(month from sp.dating_start_date)::smallint;
  d := extract(day from sp.dating_start_date)::smallint;
  perform set_config('sweetwo.care_auto', '1', true);
  if c.id is null then
    insert into public.care_day (space_id, category, kind, name, date_rule, month, day, auto, art_key)
      values (p_space, 'couple', 'dating_anniversary', '연애를 시작한 날', 'solar_yearly', m, d, 'dating', 'heart');
  elsif c.deleted_at is null and c.auto_moves and (c.month, c.day) is distinct from (m, d) then
    update public.care_day set month = m, day = d, date_rule = 'solar_yearly', once_on = null where id = c.id;
  end if;
  perform set_config('sweetwo.care_auto', '', true);
end;
$$;
revoke all on function public.sync_dating_care(uuid) from public, anon, authenticated;

create or replace function public.couple_space_dating_care()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.dating_start_date is distinct from old.dating_start_date then
    perform public.sync_dating_care(new.id);
  end if;
  return null;
end;
$$;
revoke all on function public.couple_space_dating_care() from public, anon, authenticated;
drop trigger if exists couple_space_dating_care on public.couple_space;
create trigger couple_space_dating_care after insert or update of dating_start_date on public.couple_space
  for each row execute function public.couple_space_dating_care();

-- 상대 알림(20261102120000 couple_partner_change + 연애를 시작한 날, 연애 중 이름)
create or replace function public.couple_partner_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.marriage_status is distinct from old.marriage_status then
    perform public.log_partner_change(new.id, 'couple', new.id, 'marriage', '',
      case old.marriage_status when 'married' then '했어요' when 'engaged' then '준비 중' when 'dating' then '연애 중' end,
      case new.marriage_status when 'married' then '했어요' when 'engaged' then '준비 중' when 'dating' then '연애 중' end,
      true, '/settings/me');
  end if;
  if new.wedding_date is distinct from old.wedding_date then
    perform public.log_partner_change(new.id, 'couple', new.id, 'wedding_date', '',
      case when old.wedding_date is not null then public.md_label(old.wedding_date) end,
      case when new.wedding_date is not null then public.md_label(new.wedding_date) end, true, '/settings/me');
  end if;
  if new.dating_start_date is distinct from old.dating_start_date then
    perform public.log_partner_change(new.id, 'couple', new.id, 'dating_date', '',
      case when old.dating_start_date is not null then public.md_label(old.dating_start_date) end,
      case when new.dating_start_date is not null then public.md_label(new.dating_start_date) end, true, '/settings/me');
  end if;
  return null;
end;
$$;
revoke all on function public.couple_partner_change() from public, anon, authenticated;
drop trigger if exists couple_partner_change on public.couple_space;
create trigger couple_partner_change after update of marriage_status, wedding_date, dating_start_date on public.couple_space
  for each row execute function public.couple_partner_change();

-- 알림 문구(20261223090000 정의 그대로 + couple 줄만 바꿈)
CREATE OR REPLACE FUNCTION public.partner_change_title(p_topic text, p_noun text, who text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(nullif(who, '') || '님이', '파트너가') || ' ' || case
    when p_topic = 'split' then '월급 계획을 바꿨어요'
    when p_topic = 'income' then '월급을 바꿨어요' -- [확인 필요]
    when p_topic in ('goal', 'goal_meta', 'goal_move') then p_noun || ' 저축·투자를 바꿨어요' -- [확인 필요] 2026-11-09 사용자에게는 ‘저금’
    when p_topic = 'asset' then '자산을 바꿨어요' -- [확인 필요] 2026-11-09 ‘우리 자산’ 대신
    when p_topic = 'care' then '경조사·기념일을 바꿨어요' -- [확인 필요] 2026-11-15 3차 검토(제목 ‘경조사·기념일’)
    when p_topic = 'cycle_day' then '월급날 확인 목록 만드는 날을 바꿨어요' -- [확인 필요] 2026-11-15 3차 검토
    when p_topic = 'couple' then '두 사람 정보를 바꿨어요' -- [확인 필요] 2026-11-30 연애 중도 날짜를 넣음
    else '바꿨어요' end;
$function$;

CREATE OR REPLACE FUNCTION public.partner_change_line(p_topic text, p_field text, p_noun text, p_before text, p_after text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case
    when p_topic = 'split' and p_field = 'order' then '월급 계획 순서를 바꿨어요' -- [확인 필요] 2026-11-09 W-01 편집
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
    when p_topic = 'cycle_day' then '월급날 확인 목록 만드는 날 ' || p_before || ' → ' || p_after -- [확인 필요] 2026-11-15 3차 검토
    when p_topic = 'couple' then
      case p_field when 'marriage' then '두 사람 사이' when 'dating_date' then '연애를 시작한 날' else '결혼한 날' end -- 2026-11-30
      || ' ' || coalesce(p_before, '없음') || ' → ' || coalesce(p_after, '없음') -- [확인 필요]
    else p_noun
  end;
$function$;
