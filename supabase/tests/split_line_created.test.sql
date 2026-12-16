-- pgTAP: W-01d ‘만든 날’·‘만든 사람’(split_line.created_at·created_by, 2026-12-16). 새 줄은 기본값으로 채움
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
select has_column('public', 'split_line', 'created_at', '만든 날 열');
select has_column('public', 'split_line', 'created_by', '만든 사람 열');
select col_default_is('public', 'split_line', 'created_at', 'now()', '새 줄은 지금 시각');
select col_default_is('public', 'split_line', 'created_by', 'auth.uid()', '새 줄은 부른 사람');
select * from finish();
rollback;
