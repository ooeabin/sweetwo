import { Menu, type MenuAction } from '@sweetwo/ui';
import { useNavigate } from 'react-router-dom';
import { copy } from './copy';

// 앱 기본 틀 동작(19 앱 기본 틀 7번): 홈 넓은 창 제목 줄 ‘추가’ 보조 버튼(손가락으로 누르는 메뉴)
// - 추가 = 저금 항목 / 자산·부채 / 일정(2026-11-08 목표 대신 저금 항목, ADR 0007)
// - 2026-12-31 사용자 결정 ‘손가락으로 갈 수 없는 화면은 제대로 된 화면이 아님’: ⌘K(Ctrl+K) 검색 화면,
//   Ctrl(⌘)+1~4 탭, Ctrl(⌘)+N 추가 단축키를 모두 없앰. 일정 추가는 캘린더 날짜 칸 → 그 날 시트 하나(Y-07 전체 화면 없앰)

export const ADD_TO = {
  saving: '/salary/items/new',
  asset: '/assets?add=asset', // 2026-12-30 F-03 화면 없앰: 폴더 홈의 폴더 고르기 시트를 바로 연다
} as const;

/** 홈 넓은 창 제목 줄 ‘추가’(보조 버튼): 저금 항목 / 자산·부채 / 일정 */
export function AddMenu() {
  const nav = useNavigate();
  const actions: MenuAction[] = [
    // 들어온 곳 분석(32 saving_item_created entry add_menu, 2026-11-12 S7-16)
    { label: copy.addSaving, onSelect: () => nav(`${ADD_TO.saving}/a?from=add_menu`) },
    { label: copy.addAsset, onSelect: () => nav(`${ADD_TO.asset}?from=home`) },
    // 2026-12-31 Y-07 없앰: 캘린더로 가서 날짜를 눌러 그 날 시트에서 추가
    { label: copy.addCare, onSelect: () => nav('/calendar') },
  ];
  return (
    <Menu
      label={copy.add}
      button={copy.add}
      // 홈 넓은 창 제목 줄 오른쪽 끝이라 오른쪽 맞춤(2026-11-03)
      align="right"
      actions={actions}
    />
  );
}
