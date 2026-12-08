-- 2026-12-08 사용자 제보 ‘로그인하면 홈이 살짝 보였다가 파트너를 기다리고 있어요로 이동’(두 번째):
-- 앱은 로그인 직후 login_state로 갈 곳을 정하는데, 그 답에 공간 상태가 없어 합류 전 사람도
-- 일단 홈으로 보냈다가 게이트가 O-70으로 되돌렸다. 홈 화면이 실제로 1초쯤 보였다.
-- login_state가 couple_state를 함께 돌려주면 홈을 아예 그리지 않고 바로 O-70으로 간다.
-- 20261015120000_create_app_user_consent.sql의 몸통을 그대로 두고 반환에 한 칸만 더한다.

create or replace function public.login_state(p_provider public.auth_provider default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  u public.app_user;
  provider_email text;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into u from public.app_user where id = uid;
  if not found then
    select nullif(lower(btrim(email)), '') into provider_email from auth.users where id = uid;
    return jsonb_build_object('state', 'new', 'needs_email', provider_email is null);
  end if;
  if p_provider is not null and u.provider <> p_provider then
    return jsonb_build_object('state', 'provider_conflict', 'provider', u.provider);
  end if;
  if u.status = 'deletion_requested' then
    return jsonb_build_object('state', 'deletion_requested', 'provider', u.provider,
      'onboarding_done', u.onboarding_done_at is not null, 'onboarding_step', u.onboarding_step);
  end if;
  -- 2026-12-08: 로그인 직후 어디로 보낼지 정할 때 쓰는 공간 상태를 함께 준다(ADR 0013 결정 1).
  -- 이게 없으면 합류 전 사람도 일단 홈으로 보냈다가 합류 대기(O-70)로 되돌려 홈이 번쩍였다.
  return jsonb_build_object('state', 'existing', 'provider', u.provider,
    'onboarding_done', u.onboarding_done_at is not null, 'onboarding_step', u.onboarding_step,
    'couple_state', (select sp.couple_state from public.couple_space sp where sp.id = u.space_id));
end;
$$;
