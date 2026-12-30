-- 자산 공개 첫 선택·순위 같이 보기 요청 2단계 정리(2026-12-30 사용자 결정 ‘없어진 개념 정리’).
-- 1단계: 20270219090000(공개 범위 없앰 — 값을 ‘모두 보여 주기’로), 20270224090000(순위 개인 동의 — 옛 요청 닫음).
-- 앱·core가 더는 읽지 않는 것만 지운다. 남기는 것: asset.visibility(‘파트너에게 숨기기’ = private, 25 S-13 ③·23 F-04),
--   asset_visibility enum(값 ‘sum’은 더 쓰지 않지만 enum 값은 지우기 어려워 남김), app_user.rank_consent(본인 동의, 20270224090000),
--   partner_asset_sums(‘총액만’ 합계 — 앱 자산 화면이 아직 부름, 다음 묶음에서 앱과 함께 정리).
-- 1) 연결할 때 숨겨 두고 묻던 흐름(홈 띠 5a): 트리거 couple_space_asset_share·asset_share_on_connect, asset_first_share,
--    answer_asset_share, set_asset_share_default, 열 asset.share_pending·app_user.asset_share_default
-- 2) 순위 공유 항목 판정(rank_shared_items)·숨김 전환 트리거(asset_rank_unshare)에서 share_pending을 뺌
-- 3) 옛 요청·수락 흐름: 표 rank_consent_request(정책·인덱스 함께), request_rank_consent, answer_rank_consent,
--    rank_pair_consented(두 사람 동의 판정, 호출처 0). 알림 kind 값 rank_request·rank_result는 enum이라 남김.

-- ── 1. 연결할 때 공개 고르기 ──
drop trigger if exists couple_space_asset_share on public.couple_space;
drop function if exists public.asset_share_on_connect();
drop trigger if exists asset_first_share on public.asset;
drop function if exists public.asset_first_share();
drop function if exists public.answer_asset_share(public.asset_visibility);
drop function if exists public.set_asset_share_default(public.asset_visibility);

-- ── 2. share_pending 없이 ──
drop trigger if exists asset_rank_unshare on public.asset;
create or replace function public.asset_rank_unshare() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visibility = 'all'
     and (new.visibility <> 'all' or new.space_id is distinct from old.space_id) then
    update public.app_user set rank_month = null, rank_pct = null, rank_net = null
      where space_id = old.space_id and rank_month is not null;
  end if;
  return null;
end;
$$;
create trigger asset_rank_unshare after update of visibility, space_id on public.asset
  for each row execute function public.asset_rank_unshare();

create or replace function public.rank_shared_items(p_space uuid)
returns table (items bigint, net bigint)
language sql stable security definer set search_path = '' as $$
  select count(*)::bigint,
    coalesce(sum(case when a.side = 'asset' then a.amount else -a.amount end), 0)::bigint
  from public.asset a
  where a.space_id = p_space
    and a.deleted_at is null
    and a.status = 'held'
    and a.visibility = 'all';
$$;

alter table public.asset drop column if exists share_pending;
alter table public.app_user drop column if exists asset_share_default;

-- ── 3. 순위 같이 보기 요청 ──
drop function if exists public.request_rank_consent();
drop function if exists public.answer_rank_consent(uuid, boolean);
drop function if exists public.rank_pair_consented(uuid);
drop table if exists public.rank_consent_request;
