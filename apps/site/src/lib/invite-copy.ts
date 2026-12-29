// 초대 미리보기 제목 문구만 따로 둔 곳(2026-12-29).
// 초대 링크 Worker(`src/worker.ts` → `invite-og.ts`)가 `site.ts`를 통째로 불러오면
// 그 안의 `import.meta.env`(Astro가 빌드 때 바꿔 넣는 값)가 Worker 런타임에는 없어 배포가 막힌다
// (Cloudflare 시작 검사 `Cannot read properties of undefined (reading 'PUBLIC_APP_STORE_URL')`).
// 그래서 Worker가 쓰는 문구는 환경 변수를 읽지 않는 이 파일에 둔다. 화면 문구 표는 `site.ts`가 이 값을 다시 내보낸다.
export const inviteCopy = {
  invited: 'sweeTwo에 초대받았어요',
  /** 호칭을 받았을 때의 미리보기 제목 */
  invitedBy: (nickname: string) => `${nickname}님이 진지하게 할 말이 있대요`,
};
