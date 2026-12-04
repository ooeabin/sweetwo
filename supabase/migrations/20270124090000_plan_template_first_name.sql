-- 서버가 만드는 첫 월급 템플릿 이름 ‘기본’ → ‘기본 템플릿’(2026-12-03 사용자 결정 “기본 → 기본 템플릿 네이밍 바꾸자”).
-- 화면에서 ‘기본’ 한 낱말은 무엇의 기본인지 읽히지 않아 템플릿 이름으로 쓰기 어려웠다(W-01t 목록·W-01 영수증 제목).
-- 값만 바꾸는 마이그레이션: 열·함수·RPC는 그대로이고, 이름을 짓지 않고 만들어진 기존 행도 같이 맞춘다.
-- core PLAN_TEMPLATE_FIRST_NAME과 같은 값이어야 한다(packages/core/src/rules/plan-templates.ts).
alter table public.salary_split alter column name set default '기본 템플릿';

-- 아직 아무도 이름을 바꾸지 않은 첫 템플릿만(사용자가 직접 ‘기본’이라고 지은 템플릿은 건드리지 않게 활성 한 벌만 본다)
update public.salary_split set name = '기본 템플릿' where name = '기본' and is_active;

comment on column public.salary_split.name is '템플릿 이름(1~20자). 서버가 만드는 첫 템플릿은 ‘기본 템플릿’(2026-12-03)';
