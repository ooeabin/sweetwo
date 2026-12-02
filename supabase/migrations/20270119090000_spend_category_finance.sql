-- 2026-12-02 사용자 결정 ‘대분류 한 줄’: 지출 묶음(대분류)을 다섯으로 합치면서 ‘금융’(보험료·신용대출 상환·학자금 상환)
-- 묶음 code 'finance'를 더한다. 값은 더하기만 하고 옛 값(telecom·subscription·car·insurance·loan·relation)은
-- 이미 만든 줄이 쓰고 있어 그대로 둔다(CLAUDE.md ‘스키마는 추가만. 이름 바꾸기와 지우기는 2단계로’).
-- 앱 쪽 같은 표: packages/core/src/rules/spend-category.ts SPEND_CATEGORIES, docs/spec/20 ‘W-01e 지출 칩 표’.

alter table public.split_line drop constraint if exists split_line_category_check;
alter table public.split_line add constraint split_line_category_check
  check (category is null or category in ('living', 'housing', 'transport', 'family', 'finance',
                                          'telecom', 'subscription', 'car', 'insurance', 'loan', 'relation'));

comment on column public.split_line.category is
  '지출 묶음(생활비 living, 주거 housing, 교통 transport, 가족 family, 금융 finance. 2026-12-02 합치기 전 값 telecom·subscription·car·insurance·loan·relation은 이미 만든 줄만). 직접 추가 줄은 W-01e 이름 칩으로 만들면 그 묶음, 아니면 null';
