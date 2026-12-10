import { ensureSpace, fetchSpace, qk } from '@sweetwo/api';

/**
 * 우리 둘 공간 받기: 없으면 만들고(ensure_my_space) 받아 온다.
 * 온보딩 `useSpace`와 가입 직후(A-05) 미리 받기가 같은 것을 써서, 온보딩 첫 화면이 뼈대 없이 바로 뜬다
 * (2026-12-10 사용자 제보 “약관 동의 → 이름 화면으로 넘어갈 때 깜빡거림”)
 */
export const spaceQuery = {
  queryKey: qk.space,
  queryFn: async () => {
    await ensureSpace();
    return fetchSpace();
  },
};
