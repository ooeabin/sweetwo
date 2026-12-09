-- 2026-12-09 사용자 결정 ‘초대 흐름’ 4번: 카톡 등 공유 미리보기(og) 제목에 초대한 사람 호칭을 넣는다
-- (“{이름}님이 진지하게 할 말이 있대요”, 28 공통 ‘초대 링크’). 웹사이트 Worker가 /i/{코드}를 그릴 때
-- 이 함수로 **호칭 하나만** 받는다. 앱 미리보기(invite_preview)와 따로 두는 이유:
-- 미리보기 상한을 같이 쓰면 카톡·검색 크롤러가 대신 긁어 사람이 ‘10분 뒤에 다시’에 걸린다.
-- 새로 드러나는 것은 없다 — 호칭은 지금도 anon이 invite_preview로 볼 수 있고, 코드를 가진 사람만 쓸 수 있다.
-- 돌려주는 것은 호칭뿐이라 만료·사용 여부는 알려 주지 않는다(쓸 수 없는 초대면 null → 미리보기는 이름 없는 제목).

-- 시도 기록 종류에 og_ip를 더함(31 보안 ‘초대 코드 보호’)
alter table public.invite_guard_attempt drop constraint if exists invite_guard_attempt_kind_check;
alter table public.invite_guard_attempt
  add constraint invite_guard_attempt_kind_check
  check (kind in ('preview_ip', 'preview_device', 'join_ip', 'og_ip'));

-- p_ip_hash: Worker가 보는 사람의 접속 주소를 sha256으로 바꿔 넘긴 값(원래 값은 저장하지 않음).
-- 상한은 10분 120번(한 사람이 링크를 여러 번 열고 메신저·검색 크롤러가 같이 긁어도 닿지 않는 값)
create or replace function public.invite_og(p_code text, p_ip_hash text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  i public.invite;
  nick text;
begin
  if public.invite_guard_hit('og_ip', nullif(btrim(coalesce(p_ip_hash, '')), ''), 120) then
    return null;
  end if;
  select * into i from public.invite where code = upper(btrim(p_code));
  if not found then
    return null;
  end if;
  -- 이미 쓴 초대, 잡아 둔 초대, 만료된 초대는 이름 없는 기본 제목으로
  if i.used_at is not null or i.used_by is not null or i.expires_at <= now()
     or (i.reserved_by is not null and i.reserved_until > now()) then
    return null;
  end if;
  select u.nickname into nick from public.app_user u
    where u.id = i.created_by and u.status = 'active' and u.space_id = i.space_id;
  return nick;
end;
$$;
revoke all on function public.invite_og(text, text) from public;
grant execute on function public.invite_og(text, text) to anon, authenticated;
