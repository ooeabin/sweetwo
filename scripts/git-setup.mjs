// 이 저장소에서만 쓰는 git 설정(2026-12-29). `pnpm install`이 끝날 때 자동으로 돈다.
// 디자인 CSS 복사본은 원본에서 다시 만들면 되므로 머지 드라이버를 등록해 충돌을 없앤다(.gitattributes).
import { execSync } from 'node:child_process';

const set = (k, v) => execSync(`git config ${k} ${JSON.stringify(v)}`, { stdio: 'ignore' });
try {
  set('merge.dssync.name', '디자인 CSS 복사본은 docs/design 원본에서 다시 만든다');
  set('merge.dssync.driver', 'node scripts/ds-merge.mjs %A');
} catch {
  // git 저장소가 아니면(배포 환경 등) 아무것도 하지 않는다
}
