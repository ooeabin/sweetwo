-- 2026-12-16 사용자 결정 ‘이미 있는 이름이면 막기’: 저축·투자 항목 이름은 한 공간에 하나뿐이다.
--
-- 저축·투자 **항목**(goal)은 공간 전체 하나이고 줄만 템플릿마다 따로다(20270206090000). 그래서 다른
-- 템플릿에도 넣으려고 W-11에서 같은 이름을 또 만들면 ‘비상금’이 두 항목이 되고 **모은 금액이 둘로 갈라진다**.
-- 지출 줄의 `duplicate_line`과 같은 규칙으로 서버에서도 막는다(앱 W-11도 저장 전에 먼저 막는다).
--
-- 막는 길이 둘이라(만들기는 RPC `add_saving_item`, 이름 바꾸기는 W-10a가 goal 행을 바로 update)
-- 유니크 인덱스 대신 **트리거** 하나로 두 길을 다 덮는다. 인덱스로 하면 이미 같은 이름이 들어 있는
-- 공간에서 마이그레이션이 실패하지만, 트리거는 앞으로 쓰는 것만 막아서 있던 데이터를 건드리지 않는다.
--
-- 그만 모은 항목(closed_at)과 지운 항목(deleted_at)의 이름은 다시 쓸 수 있다 — 끝난 이름이라 헷갈리지 않는다.
-- **누구 몫까지 같을 때만** 막는다(ADR 0011 줄 주인): 찬우 몫 ‘결혼 비용’과 예빈 몫 ‘결혼 비용’은
-- 서로 다른 항목이고 화면에도 꼬리표로 갈려 보이므로 그대로 둔다.

create or replace function public.goal_name_unique()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  nm text := btrim(coalesce(new.name, ''));
begin
  -- 모으는 중인 항목만 본다(그만 모았거나 지운 것은 이름을 비워 준다)
  if new.deleted_at is not null or new.closed_at is not null then
    return new;
  end if;
  if exists (
    select 1 from public.goal g
    where g.space_id = new.space_id and g.id <> new.id
      and g.deleted_at is null and g.closed_at is null and btrim(g.name) = nm
      and g.owner_user_id is not distinct from new.owner_user_id) then
    raise exception 'duplicate_name' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.goal_name_unique() from public, anon, authenticated;

drop trigger if exists goal_name_unique on public.goal;
create trigger goal_name_unique before insert or update of name, owner_user_id, closed_at, deleted_at on public.goal
  for each row execute function public.goal_name_unique();
