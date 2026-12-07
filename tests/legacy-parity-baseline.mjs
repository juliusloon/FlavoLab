import {mkdir, mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const bridgeCheck = 'node tests/test_current_course_browser.mjs';

export async function legacyParityOutput(suite) {
  const output = process.env.QA_OUTPUT;
  if (!output) return mkdtemp(join(tmpdir(), `flavolab-${suite}-`));
  await mkdir(output, {recursive: true});
  return output;
}

export function requireIndependentLegacyUrl(testName) {
  const configured = process.env.LEGACY_URL?.trim();
  if (!configured) {
    throw new Error(
      `[${testName}] 历史独立基线对照未运行：未设置 LEGACY_URL。启动独立旧版实现后，使用 ` +
      'LEGACY_URL=http://host:port/ 重跑。当前 `/lab/` 会跳转至 Vue，不能作为独立基线。' +
      `当前兼容桥接检查请运行 \`${bridgeCheck}\`。`
    );
  }

  let url;
  try {
    url = new URL(configured);
  } catch {
    throw new Error(`[${testName}] LEGACY_URL 必须是绝对 HTTP(S) URL；收到 ${configured}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`[${testName}] LEGACY_URL 必须使用 HTTP(S)；收到 ${configured}`);
  }
  return url.href;
}

export async function assertIndependentLegacyPage(page, testName) {
  const observed = await page.evaluate(() => {
    const main = document.querySelector('#main-content');
    return {
      url: location.href,
      vueRoot: !!document.querySelector('#app'),
      legacyMain: !!main && main.children.length > 0,
    };
  });
  if (observed.vueRoot || !observed.legacyMain) {
    throw new Error(
      `[${testName}] LEGACY_URL 未抵达独立旧版界面（${observed.url}；` +
      `Vue #app=${observed.vueRoot}，已渲染 #main-content=${observed.legacyMain}）。` +
      '拒绝把 Vue 自身或空桥接页作为历史对照。当前 `/lab/` 会跳转至 Vue。' +
      `当前兼容桥接检查请运行 \`${bridgeCheck}\`。`
    );
  }
}

export async function checkIndependentLegacyBaseline(browser, url, testName) {
  const page = await browser.newPage();
  try {
    await page.goto(url, {waitUntil: 'networkidle'});
    await assertIndependentLegacyPage(page, testName);
  } finally {
    await page.close();
  }
}
