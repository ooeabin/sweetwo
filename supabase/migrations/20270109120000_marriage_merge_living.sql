-- 2026-11-30 사용자 결정: 두 사람 사이(O-11, S-11g)에서 ‘같이 살아요’(living_together)를 없애고 ‘연애 중이에요’(dating)로 합침 → 3지선다.
-- enum 값은 그대로 둠(스키마는 추가만, 지우기는 2단계).
-- 1) 이미 저장된 living_together는 dating으로 바꿈(결혼한 날·예정일은 이미 null)
-- 2) 옛 앱이 living_together를 보내면 오류 없이 dating으로 바꿔 저장(BEFORE 트리거)

update public.couple_space set marriage_status = 'dating' where marriage_status = 'living_together';

create or replace function public.couple_space_marriage_merge() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.marriage_status = 'living_together' then
    new.marriage_status := 'dating';
  end if;
  return new;
end;
$$;
revoke all on function public.couple_space_marriage_merge() from public, anon, authenticated;

drop trigger if exists couple_space_marriage_merge on public.couple_space;
create trigger couple_space_marriage_merge before insert or update of marriage_status on public.couple_space
  for each row execute function public.couple_space_marriage_merge();

comment on type public.marriage_status is
  '두 사람 사이(O-11). 앱은 married/engaged/dating 3지선다(2026-11-30). undecided는 옛 값, living_together는 dating으로 바꿔 저장';
