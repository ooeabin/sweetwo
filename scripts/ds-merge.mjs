// 디자인 CSS 복사본(packages/ui/src/styles/*.css) 머지 드라이버(2026-12-29).
// 이 파일들은 docs/design의 원본에서 만들어지는 복사본이라 머지할 때마다 충돌이 났다.
// git이 docs/를 먼저 머지하므로, 여기서는 **머지가 끝난 원본으로 복사본을 다시 만들어** 충돌을 없앤다.
// 등록은 `pnpm git:setup`(설치할 때 자동으로 돌아감). 원본이 없으면 우리 쪽(%A)을 그대로 둔다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { execSync } from 'node:child_process';

const out = process.argv[2];
if (!out) {
  console.error('ds-merge: 결과 파일 경로(%A)가 필요해요');
  process.exit(1);
}
const name = basename(out).replace(/\.[0-9]+$/, '');
const src = `docs/design/${name}`;
if (!existsSync(src)) process.exit(0); // 원본이 없으면 우리 쪽 그대로

let commit = 'uncommitted';
try {
  commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .trim();
} catch {
  // git이 없으면 uncommitted
}
writeFileSync(
  out,
  `/* ${src}에서 복사 (${commit}). 손으로 고치지 말고 원본을 고친 뒤 pnpm ds:sync */\n${readFileSync(src, 'utf8')}`,
);
