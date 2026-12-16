-- W-01d 지출 줄 상세의 ‘만든 날’·‘만든 사람’(2026-12-16 사용자 결정, W-10 저축·투자 상세와 같은 정보 묶음).
-- 줄을 만드는 길(split_line_add, save_template_lines, 템플릿 복사, 해제 뒤 혼자 계획 …)이 여럿이라
-- 함수마다 넣지 않고 열 기본값으로 채운다. auth.uid()는 security definer 함수 안에서도 부른 사람이다.
-- 이미 있는 줄은 언제 누가 만들었는지 모르므로 비워 둔다(앱은 비어 있으면 정보 묶음을 숨긴다):
-- 기본값 없이 열을 더한 뒤에 기본값을 붙여야 기존 줄이 now()로 채워지지 않는다.

alter table public.split_line add column created_at timestamptz;
alter table public.split_line add column created_by uuid references auth.users (id) on delete set null;

alter table public.split_line alter column created_at set default now();
alter table public.split_line alter column created_by set default auth.uid();
