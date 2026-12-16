-- 2026-12-16 사용자 결정 “저축·투자, 지출 항목들 추가·삭제·수정 시 지금은 바로바로 저장되고 있는데
-- 그렇게 하지 말고 … 저장 버튼을 대신 두고 템플릿 내에 변경사항이 있을 시 활성화되어 최종 저장되도록”:
-- 템플릿 한 벌의 줄 전체를 **한 번에** 저장한다(W-01 영수증 머리 ‘저장하기’).
--
-- 그 전까지는 W-01에서 줄을 고칠 때마다 split_line_set/_add/_delete가 바로 서버에 갔다. 이제 앱이
-- 초안을 들고 있다가 저장할 때 이 함수를 한 번 부른다. 한 트랜잭션이라 중간에 깨져 반만 저장되는 일이 없다.
--
-- 충돌(2026-12-16 사용자 결정 ‘저장할 때 알려주고 덮어쓸지 물어보기’): 초안을 시작할 때의
-- `salary_split.version`을 p_version으로 받아 그 사이 상대가 바꿨으면 **아무것도 저장하지 않고**
-- `stale_template`으로 거절한다. 앱이 “{이름}님이 먼저 바꿨어요”를 띄우고 새로 받아올지 묻는다.
--
-- 검사와 활동 기록·알림은 한 줄씩 고치던 함수들(split_line_set/_add/_delete, add_saving_item,
-- split_saving_on/_off, split_reorder)을 그대로 불러서 한다 — 규칙이 두 군데로 갈라지지 않게.
--
-- p_lines = 저장할 뒤 모습 그대로의 줄 배열(저축·투자 줄이 앞, 그 순서가 곧 sort):
--   { "id": uuid,                     -- 이미 서버에 있는 줄(없으면 새 줄)
--     "kind": "saving" | "custom",
--     "amount": bigint,
--     "starter": bigint,              -- ‘같이’ 줄의 시작한 사람 몫(ADR 0013)
--     "name": text, "category": text, "memo": text,   -- 지출 줄
--     "goal_id": uuid,                -- 이미 있는 저축·투자 항목
--     "new_goal": { "name", "target", "deadline", "start", "owner", "memo" } }  -- 새 저축·투자 항목
-- 배열에 없는 줄은 지운다(지출은 삭제, 저축·투자는 **이 템플릿에서만 빼기** — 항목은 살아 있다).

create or replace function public.save_template_lines(p_split uuid, p_version integer, p_lines jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  l jsonb;
  ng jsonb;
  gid uuid;
  lid uuid;
  seen uuid[] := '{}';
  dead record;
begin
  -- 상대가 먼저 바꿨으면 아무것도 저장하지 않는다
  if p_version is null or sp.version is distinct from p_version then
    -- SQLSTATE는 P0001: 40001이면 PostgREST가 끝없이 다시 돌린다(20261214090000, pgTAP ux_r2_fixes)
    raise exception 'stale_template' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 60 then
    raise exception 'bad_lines' using errcode = '22023';
  end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    if (l->>'kind') = 'saving' then
      ng := l->'new_goal';
      if ng is not null and jsonb_typeof(ng) = 'object' then
        -- 새 저축·투자 항목: 이 템플릿에만 줄이 생긴다(20270206090000)
        gid := public.add_saving_item(
          ng->>'name', (l->>'amount')::bigint, (ng->>'target')::bigint, (ng->>'deadline')::date,
          coalesce((ng->>'start')::bigint, 0), (ng->>'owner')::uuid, ng->>'memo', sp.id);
        select id into lid from public.split_line where split_id = sp.id and goal_id = gid;
      else
        gid := (l->>'goal_id')::uuid;
        if gid is null then
          raise exception 'bad_goal' using errcode = '22023';
        end if;
        select id into lid from public.split_line where split_id = sp.id and goal_id = gid;
        if lid is null then
          -- 이 템플릿에서 빼 뒀던 항목을 다시 넣음
          lid := public.split_saving_on(sp.id, gid, (l->>'amount')::bigint);
        else
          perform public.split_line_set(lid, p_amount => (l->>'amount')::bigint,
            p_starter => (l->>'starter')::bigint);
        end if;
      end if;
    else
      if l ? 'id' then
        lid := (l->>'id')::uuid;
        if not exists (select 1 from public.split_line where id = lid and split_id = sp.id) then
          raise exception 'bad_lines' using errcode = '22023';
        end if;
        perform public.split_line_set(lid, p_amount => (l->>'amount')::bigint, p_name => l->>'name',
          p_category => l->>'category', p_memo => l->>'memo',
          p_clear_memo => (l ? 'memo') and (l->>'memo') is null, p_starter => (l->>'starter')::bigint);
        -- 누구 몫(초안에서 바꿨으면). 금액·이름을 저장한 뒤 맨 마지막(상대 몫이 되면 그 뒤로 못 고친다)
        if (l ? 'user_id') and (l->>'user_id')::uuid is distinct from
             (select user_id from public.split_line where id = lid) then
          perform public.split_line_set_owner(lid, (l->>'user_id')::uuid);
        end if;
      else
        lid := public.split_line_add(sp.id, 'custom', (l->>'amount')::bigint, l->>'name',
          (l->>'user_id')::uuid, null, l->>'category', l->>'memo');
        if (l->>'starter') is not null then
          perform public.split_line_set(lid, p_starter => (l->>'starter')::bigint);
        end if;
      end if;
    end if;
    if lid is null then
      raise exception 'bad_lines' using errcode = '22023';
    end if;
    if lid = any (seen) then
      raise exception 'duplicate_line' using errcode = '22023';
    end if;
    seen := seen || lid;
  end loop;

  -- 초안에 없는 줄: 지출은 삭제, 저축·투자는 이 템플릿에서만 빼기(항목·모은 금액은 그대로)
  for dead in select id, kind from public.split_line
    where split_id = sp.id and not (id = any (seen)) order by sort loop
    if dead.kind = 'saving' then
      perform public.split_saving_off(dead.id);
    else
      perform public.split_line_delete(dead.id);
    end if;
  end loop;

  -- 순서(배열 순서 그대로). split_reorder가 ‘지출 줄 뒤에 저축·투자 줄’을 막는다
  if array_length(seen, 1) > 0 then
    perform public.split_reorder(sp.id, seen);
  end if;
  return (select version from public.salary_split where id = sp.id);
end;
$$;
revoke all on function public.save_template_lines(uuid, integer, jsonb) from public, anon;
grant execute on function public.save_template_lines(uuid, integer, jsonb) to authenticated;
