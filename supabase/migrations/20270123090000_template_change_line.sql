-- 2026-12-03: 이번 달 쓰는 템플릿을 바꿨을 때 상대에게 가는 활동 기록·알림 문구(ADR 0012, spec 20 W-01t 6번).
-- 지금은 금액 줄과 같은 가지를 타서 “이번 달 월급 계획 기본 → 보너스 달”이 되고, 값이 비면 ‘0원’이 끼어든다.
-- 템플릿 전환 전용 한 줄을 더해 “이번 달 템플릿 기본 → 보너스 달”로 읽히게 한다.
-- 제목은 그대로 “{이름}님이 월급 계획을 바꿨어요”(topic = split), 되돌리기는 없다(raw 값을 두지 않음).

create or replace function public.partner_change_line(p_topic text, p_field text, p_noun text, p_before text, p_after text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_topic = 'split' and p_field = 'order' then '월급 계획 순서를 바꿨어요' -- [확인 필요] 2026-11-09 W-01 편집
    -- 2026-12-03 ADR 0012: 이번 달 쓰는 템플릿 바꾸기(금액 줄보다 먼저 봐야 함)
    when p_topic = 'split' and p_field = 'template' then
      '이번 달 템플릿 ' || coalesce(nullif(p_before, ''), '없음') || ' → ' || coalesce(nullif(p_after, ''), '없음')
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
$$;

-- 템플릿 전환 기록의 이름(문구에 쓰는 noun)도 ‘이번 달 템플릿’으로
create or replace function public.split_template_use(p_split uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sp public.salary_split := public.split_editable(p_split);
  was text;
begin
  if sp.is_active then
    return;
  end if;
  select name into was from public.salary_split
    where space_id = sp.space_id and owner_user_id is null and is_active;
  update public.salary_split set is_active = false
    where space_id = sp.space_id and owner_user_id is null and is_active;
  update public.salary_split
    set is_active = true, updated_by = auth.uid(), updated_at = now(), version = version + 1
    where id = sp.id;
  perform public.sync_checklist(sp.id);
  -- 상대에게 알림 + 활동 기록(제안·승인 없음). 되돌리기는 다시 고르면 되므로 raw 값은 두지 않는다
  perform public.log_partner_change(sp.space_id, 'split', sp.id, 'template', '이번 달 템플릿',
    coalesce(was, ''), coalesce(sp.name, ''), true, '/salary/plan', null, null);
end;
$$;
