// 디자인 원본(docs/design)의 토큰과 컴포넌트 CSS를 packages/ui로 복사한다.
// 복사본은 손으로 고치지 않는다. 원본을 고친 뒤 `pnpm ds:sync`.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

let commit = 'uncommitted';
try {
  commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .trim();
} catch {
  // git이 없으면 uncommitted로 남긴다
}
for (const name of ['tokens.css', 'bundle.css']) {
  const src = `docs/design/${name}`;
  const dst = `packages/ui/src/styles/${name}`;
  copyFileSync(src, dst);
  const body = readFileSync(dst, 'utf8');
  writeFileSync(
    dst,
    `/* ${src}에서 복사 (${commit}). 손으로 고치지 말고 원본을 고친 뒤 pnpm ds:sync */\n${body}`,
  );
  console.log(`synced ${dst}`);
}
// SUIT: 어드민·웹사이트, 학교안심 둥근미소 Regular + OFL: 사용자 앱(2026-11-30)
for (const name of [
  'SUIT-Variable.woff2',
  'HakgyoansimDunggeunmiso-R.woff2',
  'OFL-HakgyoansimDunggeunmiso.txt',
  // 2026-12-09 초대 편지 한 문장 전용 손글씨(subset, OFL)
  'GamjaFlower-subset.woff2',
  // 2026-12-10 편지 끝 ‘From. {이름}’까지 손글씨로(상용 한글 2,350자 + 라틴)
  'GamjaFlower-ks.woff2',
  'OFL-GamjaFlower.txt',
]) {
  copyFileSync(`docs/design/fonts/${name}`, `packages/ui/src/styles/fonts/${name}`);
}
console.log('synced fonts');
