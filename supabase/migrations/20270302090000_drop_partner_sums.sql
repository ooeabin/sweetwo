-- ‘총액만 보여 주기’ 합계 2단계 정리(2026-12-22 사용자 결정 ‘공개범위 없앰’, 1단계 20270219090000이 모든 행을 ‘모두’로 바꿈).
-- 2026-12-30: 앱 자산 화면·PDF가 파트너 ‘총액만’ 묶음 합계(partner_asset_sums)를 더하던 길을 모두 걷어내 서버 함수를 지운다.
-- networth_summary도 visibility = 'sum' 행을 더하던 조건을 뺀다(asset_visible 행만). enum asset_visibility의 'sum' 값은 남김.
drop function if exists public.partner_asset_sums();

create or replace function public.networth_summary()
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (
    select u.id, u.space_id from public.app_user u where u.id = auth.uid() and u.status = 'active'
  ),
  items as (
    select a.side, a.amount, a.principal from public.asset a join me on a.space_id = me.space_id
    where a.deleted_at is null and a.status = 'held' and public.asset_visible(a)
  )
  select jsonb_build_object(
    'assets', coalesce(sum(amount) filter (where side = 'asset'), 0),
    'debts', coalesce(sum(amount) filter (where side = 'debt'), 0),
    'net', coalesce(sum(case when side = 'asset' then amount else -amount end), 0),
    'principal_net', coalesce(sum(case when side = 'asset' then coalesce(principal, amount) else -amount end), 0))
  from items;
$$;
