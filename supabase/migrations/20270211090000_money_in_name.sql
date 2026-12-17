-- 2026-12-17 사용자 결정 “수입 추가하기에서 ‘그 밖’ 선택했을 때 이름 정할 수 있게 하기”
-- (+ ‘그 밖’ → ‘직접 정하기’로 이름 바꿈): 수입 기록에 사람이 붙인 이름 한 줄을 더한다.
--
-- 지출 줄(`split_line.name`)·저축·투자(`goal.name`)와 같은 자리이고, 종류 칩으로 고른 기록은
-- 이름이 없다(종류 이름을 그대로 보여 준다). ‘직접 정하기’로 만든 기록만 이름을 가진다.
-- 길이는 다른 이름 칸과 같은 1~20자.

alter table public.money_in
  add column name text check (name is null or char_length(btrim(name)) between 1 and 20);
comment on column public.money_in.name is
  '사람이 붙인 수입 이름(2026-12-17). ‘직접 정하기’로 만든 기록만 있고, 종류 칩 기록은 null이라 종류 이름을 보여 준다';

-- 기록 만들기: 이름을 함께 받는다(옛 시그니처는 지우고 새로 만듦).
-- 같은 값 다시 넣기(1시간 안 멱등) 검사도 이름까지 같아야 같은 기록으로 본다
drop function if exists public.log_money_in(bigint, date, public.money_in_kind);
create or replace function public.log_money_in(p_amount bigint, p_received_on date default null,
  p_kind public.money_in_kind default 'etc', p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := (select space_id from public.app_user where id = auth.uid());
  rid uuid;
  on_ date := coalesce(p_received_on, public.kst_today());
  k public.money_in_kind := coalesce(p_kind, 'etc');
  nm text := nullif(btrim(p_name), '');
begin
  if sid is null then
    raise exception 'no_space' using errcode = '42501';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 99999999999 then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if nm is not null and char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if on_ > public.kst_today() then
    raise exception 'future_date' using errcode = '22023';
  end if;
  select m.id into rid from public.money_in m
    where m.owner_user_id = uid and m.deleted_at is null and m.source = 'manual'
      and m.amount = p_amount and m.received_on = on_ and m.kind = k
      and m.name is not distinct from nm
      and m.created_at > now() - interval '1 hour'
      and not exists (select 1 from public.goal_move g where g.money_in_id = m.id and g.deleted_at is null)
    order by m.created_at desc limit 1;
  if rid is not null then
    return rid;
  end if;
  insert into public.money_in (space_id, owner_user_id, amount, received_on, kind, name)
    values (sid, uid, p_amount, on_, k, nm)
    returning id into rid;
  return rid;
end;
$$;
revoke all on function public.log_money_in(bigint, date, public.money_in_kind, text) from public, anon;
grant execute on function public.log_money_in(bigint, date, public.money_in_kind, text) to authenticated;

-- 기록 고치기: 이름도 고친다. 빈 글자를 주면 지운다(종류 칩으로 바꾼 경우)
drop function if exists public.money_in_set(uuid, bigint, date, public.money_in_kind);
create or replace function public.money_in_set(p_id uuid, p_amount bigint default null,
  p_received_on date default null, p_kind public.money_in_kind default null,
  p_name text default null, p_clear_name boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.money_in;
  nm text := nullif(btrim(p_name), '');
begin
  select * into m from public.money_in where id = p_id and owner_user_id = auth.uid() and deleted_at is null;
  if m.id is null then
    raise exception 'not_found' using errcode = '42501';
  end if;
  if p_amount is not null and (p_amount < 1 or p_amount > 99999999999
      or p_amount < coalesce((select sum(amount) from public.goal_move where money_in_id = m.id and deleted_at is null), 0)) then
    raise exception 'bad_amount' using errcode = '22023';
  end if;
  if nm is not null and char_length(nm) > 20 then
    raise exception 'bad_name' using errcode = '22023';
  end if;
  if p_received_on is not null and p_received_on > public.kst_today() then
    raise exception 'future_date' using errcode = '22023';
  end if;
  update public.money_in set amount = coalesce(p_amount, amount), received_on = coalesce(p_received_on, received_on),
    kind = coalesce(p_kind, kind),
    name = case when p_clear_name then null else coalesce(nm, name) end
  where id = m.id;
end;
$$;
revoke all on function public.money_in_set(uuid, bigint, date, public.money_in_kind, text, boolean) from public, anon;
grant execute on function public.money_in_set(uuid, bigint, date, public.money_in_kind, text, boolean) to authenticated;
