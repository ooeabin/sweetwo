-- 2026-12-22 사용자 결정 ‘공개 범위 기능 없애자’(23 F-03e·F-04, 25 S-13 ③):
-- 자산·부채도 월급 계획처럼 **늘 둘 다 본다**. 앱에서 고르는 길을 모두 없앴고, 여기서는 이미 들어간 값을 맞춘다.
--
-- 지우는 것이 아니라 값만 맞춘다(CLAUDE.md ‘스키마는 추가만, 지우기는 2단계’):
--   열 asset.visibility·asset.share_pending·app_user.asset_share_default와 ‘총액만’ 합계 뷰·함수는 그대로 두고,
--   모든 행을 ‘모두 보여 주기’로 바꿔 숨겨져 있던 자산이 바로 보이게 한다. 2단계에서 열과 함수를 지운다.
update public.asset
   set visibility = 'all'
 where visibility <> 'all';

-- 연결할 때 숨겨 뒀던 자산(홈 띠 5a로 고르게 하던 것)도 바로 보이게
update public.asset
   set share_pending = false
 where share_pending;

-- 새 자산 기본값도 ‘모두 보여 주기’ 하나(앱은 더 이상 묻지 않는다)
update public.app_user
   set asset_share_default = 'all'
 where asset_share_default is distinct from 'all';
