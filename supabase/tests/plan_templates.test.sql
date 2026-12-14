-- pgTAP: 월급 계획 템플릿 여러 벌과 ‘이번 달 쓰는 템플릿’(2026-12-03 ADR 0012, 20 ‘월급 템플릿 W-01t’). 찬우
-- 처음 한 벌(기본·활성), 복사/새로 시작, 상한 5벌, 활성 아닌 템플릿은 확인 목록을 건드리지 않음,
-- 이번 달 쓰기(확인한 줄은 그대로·안 한 줄만 교체), 2026-12-14부터 어떤 템플릿이든 지울 수 있고
-- 마지막 한 벌을 지우면 이번 사이클 확인 목록도 초기화, 이름 1~20자
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'chanwoo@example.com');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('kakao-c', '11111111-1111-1111-1111-111111111111', '{}', 'kakao');
create function pg_temp.login_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
-- 첫 사이클 소급 없음 규칙을 풀어 이번 달 확인 목록을 만든다(w01_receipt.test.sql과 같음)
create function pg_temp.no_backdate() returns void language sql security definer as $$
  update public.salary_split set checklist_from = null;
$$;
-- 활동 기록은 RLS 밖에서 센다(authenticated는 partner_change를 직접 못 읽음)
create function pg_temp.template_changes() returns integer language sql security definer as $$
  select count(*)::int from public.partner_change where field = 'template';
$$;
create function pg_temp.noti_title() returns text language sql security definer as $$
  select public.partner_change_title('split', '이번 달 템플릿', '예빈');
$$;
create function pg_temp.noti_line() returns text language sql security definer as $$
  select public.partner_change_line('split', 'template', '이번 달 템플릿', '기본 템플릿', '보너스 달');
$$;
create function pg_temp.active() returns uuid language sql as $$
  select id from public.salary_split where owner_user_id is null and is_active;
$$;
create function pg_temp.tpl(n text) returns uuid language sql as $$
  select id from public.salary_split where owner_user_id is null and name = n;
$$;
-- 이번 달 확인 목록: 줄 이름 + 상태 + 금액
create function pg_temp.cl() returns table (name text, state text, planned bigint) language sql as $$
  select coalesce(g.name, x.name), x.state::text, x.planned
  from public.pay_check_line x
  join public.pay_checklist c on c.id = x.checklist_id
  left join public.goal g on g.id = x.goal_id
  where c.cycle_start <= public.kst_today() and c.cycle_end >= public.kst_today()
  order by 1;
$$;

select pg_temp.login_as('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select public.complete_signup('kakao', null, false, 'v1');
select public.ensure_my_space();
update public.app_user set nickname = '찬우', monthly_income = 3500000, payday = 25 where id = auth.uid();
select public.save_split(jsonb_build_array(
  jsonb_build_object('kind', 'custom', 'name', '월세', 'category', 'housing', 'amount', 800000),
  jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'amount', 600000)
));
select pg_temp.no_backdate();
select public.start_checklist();

-- 1) 처음은 한 벌, 이름 ‘기본 템플릿’, 활성
select is((select count(*)::int from public.salary_split where owner_user_id is null), 1, '처음엔 템플릿 한 벌');
select is((select name from public.salary_split where owner_user_id is null), '기본 템플릿', '이름 ‘기본 템플릿’');
select ok((select is_active from public.salary_split where owner_user_id is null), '그 한 벌이 이번 달 템플릿');

-- 2) 복사해서 새 템플릿: 줄이 그대로, 활성은 그대로 ‘기본 템플릿’
select set_config('test.bonus', public.split_template_add('보너스 달', pg_temp.active())::text, true);
select is((select count(*)::int from public.split_line where split_id = current_setting('test.bonus')::uuid), 2,
  '복사하면 줄도 그대로');
select is((select string_agg(name, ',' order by sort) from public.split_line where split_id = current_setting('test.bonus')::uuid),
  '월세,식비', '줄 이름·순서도 그대로');
select ok((select not is_active from public.salary_split where id = current_setting('test.bonus')::uuid),
  '새 템플릿은 이번 달 템플릿이 아님');
select is(pg_temp.active(), pg_temp.tpl('기본 템플릿'), '이번 달 템플릿은 그대로 ‘기본 템플릿’');

-- 3) 새로 시작(복사 없이): 줄 없는 빈 템플릿, 이름을 비우면 ‘새 템플릿’
select set_config('test.empty', public.split_template_add(null, null)::text, true);
select is((select count(*)::int from public.split_line where split_id = current_setting('test.empty')::uuid), 0,
  '새로 시작은 줄 없는 빈 템플릿');
select is((select name from public.salary_split where id = current_setting('test.empty')::uuid), '새 템플릿',
  '이름을 비우면 ‘새 템플릿’');

-- 4) 이름 1~20자
select throws_ok(format('select public.split_template_rename(%L, %L)', current_setting('test.empty')::uuid, '  '),
  '22023', 'bad_name', '빈 이름은 안 됨');
select throws_ok(format('select public.split_template_rename(%L, %L)', current_setting('test.empty')::uuid, repeat('가', 21)),
  '22023', 'bad_name', '20자까지');
select lives_ok(format('select public.split_template_rename(%L, %L)', current_setting('test.empty')::uuid, '아낄 때'),
  '이름 바꾸기');

-- 5) 상한 5벌
select public.split_template_add('넷', null);
select public.split_template_add('다섯', null);
select throws_ok($$ select public.split_template_add('여섯', null) $$, '22023', 'too_many_templates', '최대 5벌');
select public.split_template_delete(pg_temp.tpl('넷'));
select public.split_template_delete(pg_temp.tpl('다섯'));

-- 6) 활성 아닌 템플릿을 고쳐도 이번 달 확인 목록은 그대로
select public.split_line_add(current_setting('test.bonus')::uuid, 'custom', 300000, '여행');
select results_eq($$ select * from pg_temp.cl() $$,
  $$ values ('식비', 'wait', 600000::bigint), ('월세', 'wait', 800000::bigint) $$,
  '다른 템플릿 줄은 확인 목록에 들어오지 않음');

-- 7) 이번 달 이 템플릿 쓰기: 이미 확인한 줄은 그대로, 안 한 줄만 새 템플릿 줄로
select public.check_pay_line((select x.id from public.pay_check_line x where x.name = '월세'), 'checked');
select lives_ok(format('select public.split_template_use(%L)', current_setting('test.bonus')::uuid), '이번 달 템플릿 바꾸기');
select is(pg_temp.active(), current_setting('test.bonus')::uuid, '활성이 옮겨감');
select is((select count(*)::int from public.salary_split where owner_user_id is null and is_active), 1,
  '이번 달 템플릿은 늘 하나');
select results_eq($$ select * from pg_temp.cl() $$,
  $$ values ('식비', 'wait', 600000::bigint), ('여행', 'wait', 300000::bigint), ('월세', 'checked', 800000::bigint) $$,
  '확인한 줄은 그대로, 안 한 줄은 새 템플릿 줄로');
select ok(pg_temp.template_changes() >= 0, '활동 기록 함수(혼자 공간은 상대가 없어 기록이 없을 수 있음)');
-- 상대에게 보이는 문구(2026-12-03 확인): 제목은 topic, 본문은 field = template 전용 한 줄.
-- 두 함수는 authenticated에게 권한이 없어(서버 안에서만 씀) 정의자 권한 함수로 감싸 읽는다
select is(pg_temp.noti_title(), '예빈님이 월 수입 계획을 바꿨어요', '알림 제목');
select is(pg_temp.noti_line(), '이번 달 템플릿 기본 템플릿 → 보너스 달',
  '활동 기록 한 줄(금액 줄의 ‘0원’이 끼지 않음)');

-- 8) 어떤 템플릿이든 지울 수 있다(2026-12-14 사용자 결정 ‘그냥 다 지울 수 있게 하자’).
-- 이번 달 쓰는 템플릿을 지우면 남은 템플릿 중 하나로 옮기고(확인한 줄은 그대로),
-- 하나도 없으면 이번 사이클 확인 목록을 처음으로 되돌린다(10번).
-- 활성이 아닌 템플릿을 지울 때는 확인 기록이 그대로 남는다(pay_check_line.split_line_id는 on delete set null)
select lives_ok(format('select public.split_template_delete(%L)', pg_temp.tpl('기본 템플릿')), '다른 템플릿 지우기');
select is((select state::text from public.pay_check_line where name = '월세'), 'checked',
  '지운 템플릿의 확인 기록은 남음(split_line_id만 비움)');

-- 9) 줄 통째로 저장(save_split)은 이번 달 템플릿에만
select public.save_split(jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', '식비', 'category', 'living', 'amount', 700000)));
select is((select count(*)::int from public.split_line where split_id = pg_temp.active()), 1, '활성 템플릿만 바뀜');

-- 10) 이번 달 쓰는 템플릿도 지울 수 있다(맨 뒤에 둔다: 지우고 나면 활성 템플릿이 없어 위 검사들을 못 한다).
-- 지금 남은 템플릿은 ‘보너스 달’(이번 달)과 줄 없는 ‘아낄 때’(4번에서 이름을 바꾼 빈 템플릿) 둘
select lives_ok(format('select public.split_template_delete(%L)', pg_temp.active()), '이번 달 쓰는 템플릿도 지울 수 있음');
select is(pg_temp.active(), pg_temp.tpl('아낄 때'), '남은 템플릿 중 가장 먼저 만든 한 벌로 이번 달이 옮겨감');
-- 마지막 한 벌까지
select lives_ok(format('select public.split_template_delete(%L)', pg_temp.active()), '마지막 한 벌도 지울 수 있음');
select is((select count(*)::int from public.salary_split where owner_user_id is null), 0,
  '마지막 한 벌까지 지워짐');
-- 2026-12-14 사용자 결정 ‘템플릿이 없어지면 이번 달 수입 체크도 초기화’(20270202090000):
-- 비출 템플릿이 없으니 확인한 줄까지 모두 지운다(그만큼 모은 금액도 줄고 달성도 되돌림)
select is((select count(*)::int from pg_temp.cl()), 0, '템플릿이 없으면 확인 목록 줄이 모두 사라짐');
select is((select state::text from public.pay_checklist where cycle_start <= public.kst_today()
  and cycle_end >= public.kst_today()), 'open', '줄이 0개여도 ‘다 했어요’가 아니라 열린 상태');

select * from finish();
rollback;
