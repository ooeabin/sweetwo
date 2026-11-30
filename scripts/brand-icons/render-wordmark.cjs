// 워드마크(logo-cherry.svg)를 정한 높이(px)로 투명 바탕 PNG로 그림(질감 넣기 전 원본). 2026-11-30 워드마크 질감
// node scripts/brand-icons/render-wordmark.cjs <out-dir> <높이...>   (apps/mobile에서 실행: playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const svg = fs.readFileSync(path.join(__dirname, '../../packages/ui/src/assets/brand/logo-cherry.svg'), 'utf8');
const [out, ...hs] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  for (const h of hs.map(Number)) {
    const w = Math.round((h * 6074) / 1633);
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${w}" height="${h}" style="display:block" `)}</body></html>`);
    await p.screenshot({ path: path.join(out, `wordmark-h${h}.png`), omitBackground: true });
    await p.close();
  }
  await b.close();
})();
