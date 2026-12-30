// 디자인 원본(docs/design)의 토큰과 컴포넌트 CSS를 packages/ui로 복사한다.
// 복사본은 손으로 고치지 않는다. 원본을 고친 뒤 `pnpm ds:sync`.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

// `--check`: 복사하지 않고 복사본이 원본과 같은지만 본다(머리 주석 한 줄은 빼고). CI가 돌려서
// 원본만 고치고 ds:sync를 빼먹은 PR을 막는다(2026-12-30 #676: 연필 CSS가 앱에 안 들어감)
if (process.argv.includes('--check')) {
  let bad = 0;
  for (const name of ['tokens.css', 'bundle.css']) {
    const src = readFileSync(`docs/design/${name}`, 'utf8');
    const dst = readFileSync(`packages/ui/src/styles/${name}`, 'utf8').replace(/^\/\*.*\*\/\n/, '');
    if (src !== dst) {
      console.error(`packages/ui/src/styles/${name}이 docs/design/${name}과 다릅니다. pnpm ds:sync를 돌려 주세요`);
      bad++;
    }
  }
  process.exit(bad ? 1 : 0);
}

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
]) {
  copyFileSync(`docs/design/fonts/${name}`, `packages/ui/src/styles/fonts/${name}`);
}
console.log('synced fonts');
