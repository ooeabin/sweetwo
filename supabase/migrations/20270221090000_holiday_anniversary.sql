-- 기념일도 캘린더에(2026-12-29 사용자 결정 “일정에 어버이날 등은 왜 없지”, 24 Y-04 ‘공휴일·기념일’).
-- 지금까지 holiday 표에는 쉬는 날(공휴일·대체공휴일·임시공휴일)만 들어왔다. 한국천문연구원 특일 정보의
-- ‘기념일(getAnniversaryInfo)’ 중 두 사람이 챙길 만한 날(어버이날 등)을 같은 표에 넣되 **쉬는 날이 아니므로**
-- 날짜를 빨갛게 칠하지 않는다(앱이 kind로 가름).
--
-- 스키마는 추가만(CLAUDE.md): holiday_kind에 값 하나를 더한다. 같은 마이그레이션에서 쓰지 않는다
-- (PostgreSQL은 값을 더한 트랜잭션 안에서 그 값을 쓰지 못한다).
alter type public.holiday_kind add value if not exists 'anniversary';

comment on type public.holiday_kind is
  '쉬는 날: holiday(공휴일) substitute(대체공휴일) temporary(임시공휴일) / 쉬지 않는 날: anniversary(기념일, 2026-12-29)';
