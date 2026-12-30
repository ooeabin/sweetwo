-- 자산 순위 동의를 사람마다 따로(2026-12-30 사용자 승인 ‘순위 개인 동의 전환’, 23 F-08, 25 S-13, 06 7-8).
--
-- 예전(20261204090000 계약 6, 20261211130000): 한 사람이 요청(rank_consent_request) → 상대가 수락해야 두 사람 모두 동의 →
--   둘의 합 순위. 보는 사람의 숨기기 항목은 넣고 상대 숨기기만 뺐다.
-- 이제:
--  1. 연결된 두 사람은 **각자 본인 한 명의 동의만으로** 둘이 공유한 순자산 순위를 본다. 상대가 동의하지 않아도 된다.
--     내 동의는 나에게만 적용된다(상대의 동의·배지·저장 순위를 바꾸지 않는다).
--  2. 동의는 첫 비교 확인창(홈 H-17, F-08 직접 진입) 하나에서 받는다: set_rank_consent(true). 연결(connected)일 때만.
--     본인 동의 전에는 순위를 계산하지도, 저장하지도, 돌려주지도 않는다(networth_rank_pair는 또래 중간값만).
--  3. 순위에 넣는 것은 **두 사람에게 공통으로 공개된 보유 중인 항목만**(rank_shared_items):
--     공간의 자산·부채 중 visibility = 'all', share_pending 아님, 휴지통 아님(deleted_at), 보유 중(status = 'held',
--     판 것·만기 정리한 것 제외). 숨기기(private)·총액만(sum)은 내 것도 상대 것도 뺀다. 그래서 두 사람이 보는 값이 같다.
--  4. 공개된 항목이 하나도 없으면 0원 순위를 만들지 않는다: {mode peer, shared_empty: true, band, median}.
--     record_rank_view도 기록하지 않는다(첫 조회 무료를 쓰지 않음).
--  5. 첫 조회 무료·‘새로 확인하기’ 광고(record_rank_view(paid_by_ad))는 그대로. 미연결·해제 대기는 또래 중간값 그대로.
--     또래 중간값(peer)은 기록하지 않는다(앱도 기록하지 않았다).
--  6. 홈 배지(rank_badge_home)는 본인이 동의하고 연결돼 있을 때만 켤 수 있다(트리거). 기본 끔 그대로.
--  7. 저장 순위(app_user.rank_month·pct·net)는 서버만 쓴다(앱 열 권한을 거둠). 공개 항목이 숨김·공개 대기로 바뀌면
--     그 공간 두 사람의 저장 순위를 지운다(옛 금액·순위가 남지 않게). 동의를 끄면 내 것만 지운다.
--  8. 옛 요청 흐름은 닫는다: 열린 요청은 취소, request_rank_consent는 거절, answer_rank_consent는 동의를 바꾸지 않고
--     'expired'. 요청·결과 알림(rank_request·rank_result)은 지운다. 함수 서명·반환은 그대로 둔다(옛 앱이 불러도 안전).
--  9. 옛 동의는 다른 기준(내 숨기기 포함, 두 사람 동의)으로 받은 것이라 모두 끄고, 그 기준으로 저장한 순위·배지도 지운다.
--     새 확인창에서 다시 동의받는다.
-- 10. rank_view 이력은 지우지 않는다. 다만 옛 행의 금액·순위(net, top_pct)는 옛 기준(숨기기 포함)일 수 있어
--     앱 역할의 열 읽기 권한에서 뺀다(첫 조회 무료 판단에 쓰는 id 등만 읽음).
-- 기존 열·타입·RPC 서명과 반환 모양은 그대로다(peer 응답에 shared_empty만 더함). gen types에는 서버 안 도우미 함수
-- rank_shared_items·rank_self_consented 두 개만 늘어난다(앱 역할 실행 권한은 없음).

-- ─────────────────────────── 공통 공개 항목 ───────────────────────────
create function public.rank_shared_items(p_space uuid)
returns table (items bigint, net bigint)
language sql stable security definer set search_path = '' as $$
  select count(*)::bigint,
    coalesce(sum(case when a.side = 'asset' then a.amount else -a.amount end), 0)::bigint
  from public.asset a
  where a.space_id = p_space
    and a.deleted_at is null
    and a.status = 'held'
    and a.visibility = 'all'
    and not a.share_pending;
$$;
revoke all on function public.rank_shared_items(uuid) from public, anon, authenticated;

-- 본인이 동의했고 지금 연결돼 있나(상대 동의는 보지 않음)
create function public.rank_self_consented(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.app_user u
    join public.couple_space s on s.id = u.space_id
    where u.id = p_user and u.status = 'active' and u.rank_consent
      and s.couple_state = 'connected' and s.deleted_at is null);
$$;
revoke all on function public.rank_self_consented(uuid) from public, anon, authenticated;

-- ─────────────────────────── 순위 결과 ───────────────────────────
create or replace function public.networth_rank_pair()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me public.app_user;
  cnt bigint;
  net bigint;
  by_ smallint;
begin
  select * into me from public.app_user where id = auth.uid();
  if me.id is null then
    raise exception 'not_found' using errcode = '42501';
  end if;
  -- 본인 동의 전(또는 미연결·해제 대기): 계산하지 않고 또래 중간값만
  if not public.rank_self_consented(me.id) then
    return jsonb_build_object('mode', 'peer') || public.peer_median(me.birth_year);
  end if;
  select x.items, x.net into cnt, net from public.rank_shared_items(me.space_id) x;
  -- 공개된 항목이 없으면 0원 순위를 만들지 않는다
  if coalesce(cnt, 0) = 0 then
    return jsonb_build_object('mode', 'peer', 'shared_empty', true) || public.peer_median(me.birth_year);
  end if;
  select min(birth_year) into by_ from public.app_user where space_id = me.space_id and status = 'active';
  return jsonb_build_object('mode', 'pair', 'net', net, 'top_pct', public.rank_top_pct(net),
    'top_open', net >= 1100200000, 'band', public.rank_age_band(by_, extract(year from public.kst_today())::int),
    'basis', 'all');
end;
$$;

-- 첫 조회 무료, 그다음부터 광고를 본 뒤(paid_by_ad = true)만 기록. 순위(pair)만 기록하고 저장 순위는 나에게만
create or replace function public.record_rank_view(p_paid_by_ad boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r jsonb;
  sid uuid;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  r := public.networth_rank_pair();
  -- 또래 중간값(동의 전·미연결)과 공개 항목 없음은 기록하지 않는다(첫 조회 무료를 쓰지 않음)
  if r->>'mode' <> 'pair' then
    return r;
  end if;
  if exists (select 1 from public.rank_view where user_id = uid) and not coalesce(p_paid_by_ad, false) then
    raise exception 'ad_required' using errcode = '22023';
  end if;
  select space_id into sid from public.app_user where id = uid;
  insert into public.rank_view (user_id, space_id, mode, paid_by_ad, top_pct, net)
    values (uid, sid, 'pair', coalesce(p_paid_by_ad, false), (r->>'top_pct')::smallint, (r->>'net')::bigint);
  update public.app_user set rank_month = date_trunc('month', public.kst_today())::date,
    rank_pct = (r->>'top_pct')::smallint, rank_net = (r->>'net')::bigint where id = uid;
  return r;
end;
$$;

-- ─────────────────────────── 동의(본인만) ───────────────────────────
create or replace function public.set_rank_consent(p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if coalesce(p_on, false) then
    if not exists (select 1 from public.app_user u join public.couple_space s on s.id = u.space_id
                   where u.id = uid and u.status = 'active' and s.couple_state = 'connected' and s.deleted_at is null) then
      raise exception 'not_connected' using errcode = '22023';
    end if;
    update public.app_user set rank_consent = true where id = uid;
    return;
  end if;
  -- 끄기: 내 동의·배지·저장 순위만 지움(상대 것은 그대로)
  update public.app_user
    set rank_consent = false, rank_badge_home = false, rank_month = null, rank_pct = null, rank_net = null
    where id = uid;
end;
$$;

-- 홈 배지는 본인이 동의하고 연결돼 있을 때만
create or replace function public.rank_badge_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.rank_badge_home and not public.rank_self_consented(new.id) then
    new.rank_badge_home := false;
  end if;
  return new;
end;
$$;

-- 저장 순위는 서버(record_rank_view)만 쓴다
revoke update (rank_month, rank_pct, rank_net) on public.app_user from authenticated;

-- ─────────────────────────── 숨김으로 바뀌면 저장 순위 지우기 ───────────────────────────
create function public.asset_rank_unshare() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visibility = 'all' and not old.share_pending
     and (new.visibility <> 'all' or new.share_pending or new.space_id is distinct from old.space_id) then
    update public.app_user set rank_month = null, rank_pct = null, rank_net = null
      where space_id = old.space_id and rank_month is not null;
  end if;
  return null;
end;
$$;
revoke all on function public.asset_rank_unshare() from public, anon, authenticated;
create trigger asset_rank_unshare after update of visibility, share_pending, space_id on public.asset
  for each row execute function public.asset_rank_unshare();

-- ─────────────────────────── 옛 요청 흐름 닫기 ───────────────────────────
create or replace function public.request_rank_consent()
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  -- 2026-12-30: 요청·수락 없이 각자 동의(set_rank_consent(true))
  raise exception 'rank_request_closed' using errcode = 'P0001';
end;
$$;

create or replace function public.answer_rank_consent(p_request uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
begin
  -- 동의를 바꾸지 않는다(수락이 내 동의가 되지 않게). 남은 열린 요청은 닫기만
  update public.rank_consent_request set status = 'cancelled', answered_at = now()
    where id = p_request and status = 'open' and public.is_space_member(space_id);
  return 'expired';
end;
$$;

update public.rank_consent_request set status = 'cancelled', answered_at = now() where status = 'open';
delete from public.notification where kind in ('rank_request', 'rank_result');

-- 옛 기준 동의·저장 순위·배지는 모두 끔(새 확인창에서 다시 동의)
update public.app_user
  set rank_consent = false, rank_badge_home = false, rank_month = null, rank_pct = null, rank_net = null
  where rank_consent or rank_badge_home or rank_month is not null or rank_pct is not null or rank_net is not null;

-- ─────────────────────────── rank_view: 이력은 두고 옛 금액·순위 열은 앱에서 못 읽게 ───────────────────────────
revoke select on public.rank_view from anon, authenticated;
grant select (id, user_id, space_id, mode, paid_by_ad, viewed_at) on public.rank_view to authenticated;
