-- 2026-12-11 사용자 결정 “기다린다는 개념 자체가 필요없지 않아?”: 합류 뒤 ‘대기(P-WAIT)’를 없앤다.
-- ADR 0013(2026-12-07)으로 온보딩이 월급 계획 템플릿을 만들지 않게 되면서, 합류하는 사람은 늘 줄 없이
-- 합류하고(P-WAIT) 시작한 사람이 온보딩을 마쳐도 템플릿은 생기지 않는다. 기다릴 것이 없어졌다.
-- 첫 템플릿은 연결된 뒤 둘 중 누구나 W-02 빈 상태에서 같이 만든다.

-- 1) complete_join: 줄을 넘기지 않아도 ‘대기’가 아니라 합류를 마친 것(P-06)
create or replace function public.complete_join(p_lines jsonb DEFAULT NULL::jsonb, p_version integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  sid uuid;
  v integer;
  merged jsonb;
  x jsonb;
  y jsonb;
  k text;
  found_at integer;
  idx integer;
begin
  select space_id into sid from public.join_reservation where user_id = uid and expires_at > now();
  if sid is null then
    raise exception 'no_reservation' using errcode = 'P0001';
  end if;
  select s.version into v from public.salary_split s
    where s.space_id = sid and s.owner_user_id is null and s.is_active limit 1;
  perform public._accept_join(sid);
  if p_lines is not null then
    if p_version is not null and v is distinct from p_version then
      raise exception 'split_changed' using errcode = 'P0001';
    end if;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', l.kind, 'goal_id', l.goal_id, 'user_id', l.user_id,
             'name', l.name, 'amount', l.amount, 'category', l.category, 'in_checklist', l.in_checklist,
             'auto_pay', l.auto_pay, 'auto_day', l.auto_day)) order by l.sort), '[]'::jsonb)
      into merged
      from public.split_line l join public.salary_split s on s.id = l.split_id
      where s.space_id = sid and s.owner_user_id is null and s.is_active and l.kind not in ('send', 'shared_account');
    for x in select * from jsonb_array_elements(p_lines) loop
      k := x->>'kind';
      if k = 'allowance' and not (x ? 'user_id') then
        x := x || jsonb_build_object('user_id', uid);
      end if;
      found_at := null;
      idx := 0;
      for y in select * from jsonb_array_elements(merged) loop
        if y->>'kind' = k and ((k = 'allowance' and y->>'user_id' = x->>'user_id')
            or (k = 'saving' and y->>'goal_id' = x->>'goal_id')
            or (k not in ('allowance', 'saving') and y->>'name' = btrim(x->>'name'))) then
          found_at := idx;
          exit;
        end if;
        idx := idx + 1;
      end loop;
      if found_at is null then
        merged := merged || jsonb_build_array(x);
      else
        merged := jsonb_set(merged, array[found_at::text], (merged->found_at) || x);
      end if;
    end loop;
    perform public.save_split(merged, null);
    perform public.start_checklist(null);
  end if;
  update public.couple_space set couple_state = 'connected' where id = sid and couple_state = 'not_joined';
  update public.invite set used_at = coalesce(used_at, now()) where space_id = sid and used_by = uid;
  update public.app_user
    set onboarding_step = 'P-06',  -- 2026-12-11: 예전 case when p_lines is null then 'P-WAIT'
        onboarding_done_at = coalesce(onboarding_done_at, now())
    where id = uid;
  update public.asset set owner_user_id = uid
    where space_id = sid and owner = 'person' and owner_user_id is null and created_by <> uid;
end;
$function$;

-- 2) 남아 있던 대기 기록은 합류를 마친 것으로(출시 전, 스테이징만 있음)
update public.app_user set onboarding_step = 'P-06' where onboarding_step = 'P-WAIT';

-- 3) ‘첫 월급 계획’ 알림 트리거: 끈다.
-- 상대가 온보딩을 마칠 때 대기 중인 사람에게 “월급 계획을 만들었어요”를 보내던 트리거인데,
-- ADR 0013으로 온보딩이 템플릿을 만들지 않게 되어 사실과 다르고(링크 /join/p-04도 없앤 화면) 대기도 없어졌다.
-- 함수 notify_first_goal은 ‘지우기는 2단계로’라 남겨 두고 다음 단계에서 지운다.
drop trigger if exists app_user_first_goal on public.app_user;
