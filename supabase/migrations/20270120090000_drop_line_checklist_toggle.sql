-- 2026-12-03 사용자 결정(출시 전): 줄 설정 ‘어떻게 챙겨요?’(월급날 확인 / 확인 안 해요)를 없앤다.
-- 자동 줄(2026-12-02)과 생활비·고정지출·용돈 기본 줄(2026-11-28·12-01)을 없애고 나니 지출은 모두 직접 추가 줄이고,
-- 그 줄을 확인 목록에서 빼는 고르기는 쓸모가 없어졌다(“이 기능도 의미 없어 보임, 기능 자체가 없어도 되지 않을까”).
-- 확인 목록에는 0원이 아닌 모든 줄이 들어간다. 그 자리에는 ‘누구 몫이에요?’를 보여 준다.
-- spec 20 W-01 7a·W-01e, design FormScreen.
--
-- 1단계(이 마이그레이션): 꺼져 있던 줄을 켜고, 서버가 in_checklist 입력을 무시한다. 열은 그대로 둔다(2단계 원칙).
-- 2단계(나중): split_line.in_checklist 열과 split_lines_configure() 삭제.

-- 1) 꺼져 있던 줄을 확인 목록에 넣음(이번 사이클 목록은 아래 sync_checklist가 맞춤)
update public.split_line set in_checklist = true where not in_checklist;

-- 2) 새 줄 기본값: 늘 켬(입력과 상관없이)
create or replace function public.split_line_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- 2026-12-03: 확인 목록에 넣기 고르기를 없앰. 입력과 상관없이 늘 true
  new.in_checklist := true;
  -- 2026-12-02: 자동 줄 없앰. 입력과 상관없이 늘 false
  new.auto_pay := false;
  new.auto_day := null;
  return new;
end;
$$;

-- 3) 줄 설정 RPC는 아무것도 바꾸지 않는다(옛 앱이 보내와도 무시, 열·함수는 2단계에서 지움)
create or replace function public.split_lines_configure(p_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- 2026-12-03 줄 설정을 없앰: 받기만 하고 바꾸지 않는다
  perform 1 where p_items is not null;
end;
$$;

-- 4) 이번 사이클 확인 목록을 새 규칙으로 맞춤(공간마다)
do $$
declare s uuid;
begin
  for s in select id from public.salary_split loop
    perform public.sync_checklist(s);
  end loop;
end $$;

comment on column public.split_line.in_checklist is
  '월급날 확인 목록에 넣는 줄(2026-12-03 고르기를 없애 늘 true, 2단계에서 열 삭제 예정)';
