const repo = 'https://github.com/Scienmicroit/dsh-visual-response'
const paths = {
  sine: 'M2 12C6-3 8-3 12 12S18 27 22 12M2 12H22',
  sort: 'M4 18V9M9.3 18V4M14.7 18V12M20 18V7',
  tree: 'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M12 8v3M5 15v-4h14v4',
  quiz: 'M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 2h8v5H8zM8 14l3 3 5-6',
  right: 'm9 6 6 6-6 6',
  language: 'M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
  install: 'M12 2v13m-5-5 5 5 5-5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3',
  external: 'M6 18 18 6M7 6h11v11',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink: 'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6',
  bubble:
    'M20 3H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3v4l6-4h7a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2ZM7 8h10M7 13h6',
  copy: 'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM4 16a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 1',
  close: 'M5 5l14 14M19 5 5 19',
}
const icon = (name) =>
  `<svg aria-hidden="true" class="i-${name}" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`

function wave() {
  const lines = Array.from(
    { length: 24 },
    (_, i) =>
      `<path d="M0 ${85 - i * 1.8} C96 ${85 + i * 5} 123 ${-76 + i * 5} 236 ${63 + i * 0.75} S399 ${119 - i * 7} 478 ${40 + i * 2}"/>`,
  )
  return `<svg class="wave" viewBox="0 0 478 154" aria-hidden="true">
    <defs><linearGradient id="tint">
    <stop stop-color="#10a890" stop-opacity="0"/><stop offset=".34" stop-color="#0a9781"/>
    <stop offset=".67" stop-color="#4d80cb"/><stop offset="1" stop-color="#6595dd" stop-opacity="0"/>
    </linearGradient></defs><g stroke="url(#tint)">${lines.join('')}</g></svg>`
}

export function homepage(t, cards, version) {
  const lang = t('zh', 'en')
  const title = t('DSH 可视化回答 · 交互演示', 'Interactive demos · DSH Visual Response')
  const intro = t(
    '拖动滑块、逐步推演算法，或做一道随堂小测。无需安装，直接体验。',
    'Try interactive graphs, algorithms and quizzes from DSH Visual Response. No setup needed.',
  )
  const copy = () =>
    `<button class="copy">${icon('copy')}<span aria-live="polite">${t('复制', 'Copy')}</span></button>`
  const tool = (id, label, more = '') =>
    `<button id="${id}" aria-label="${label}" title="${label}">${icon(id)}${more}</button>`
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${intro}">
<link rel="icon" href="./icon.svg">
<link rel="stylesheet" href="./site.css">
<script defer src="./site.js"></script>
</head>
<body>
<header><div class="wrap row">
  <a class="brand" href="${t('./index.html', './en.html')}"><img src="./icon.svg" width="34" height="34" alt="">DSH Visual Response</a>
  <a id="language" href="${t('./en.html', './index.html')}" lang="${t('en', 'zh')}">${icon('language')}${t('English', '中文')}</a>
  <a class="github" href="${repo}">GitHub ${icon('external')}</a>
  <button id="install">${icon('install')}${t('安装插件', 'Install')}</button>
</div></header>
<main class="wrap">
  <section class="intro">
    ${wave()}
    <h1>${t('让 DeepSeek <em>边讲边画</em>', 'Learn with <em>DeepSeek</em>')}</h1>
    <p>${intro}</p>
  </section>
  <div class="gallery">
    <nav aria-label="${t('选择交互示例', 'Choose an example')}">
      ${cards
        .map(
          ({
            id,
            name,
            hint,
            title,
            prompt,
          }) => `<a href="#${id}" data-title="${title}" data-prompt="${prompt}">
        <span class="tile">${icon(id)}</span><span>${name}<small>${hint}</small></span>${icon('right')}</a>`,
        )
        .join('\n')}
    </nav>
    <div class="demo">
      <div class="slot"><dialog open id="stage" role="region" aria-labelledby="title">
        <div class="row tools">
          <h2 class="vr-heading" id="title">${cards[0].title}</h2>
          <div class="row vr-actions">
            ${tool('reset', t('重新开始', 'Start over'))}
            ${tool('expand', t('全屏', 'Full screen'), icon('shrink'))}
          </div>
        </div>
        <div class="viewer vr-body">
          <div id="status" role="status"></div>
        </div>
      </dialog></div>
      <section class="prompt">
        <div class="row"><h3>${icon('bubble')}${t('在 DSH 中试试这样问', 'Try this prompt in DSH')}</h3>${copy()}</div>
        <p id="prompt" class="source"></p>
      </section>
    </div>
  </div>
  <noscript>${t('请启用 JavaScript 以操作图卡。', 'Enable JavaScript to interact with these cards.')}</noscript>
</main>
<footer class="wrap row">
  <span>${t('由 DSH 可视化回答', 'DSH Visual Response')} v${version} ${t('渲染 · 固定示例，不调用模型', '· Fixed examples, no model calls')}</span>
  <a href="${repo}/blob/main/${t('README.md', 'README.en.md')}">${t('使用说明', 'Documentation')}</a>
  <a href="https://www.npmjs.com/package/dsh-visual-response">npm</a>
  <a href="./THIRD-PARTY.txt">${t('第三方许可', 'Licenses')}</a>
</footer>
<dialog id="setup" aria-labelledby="install-title">
  <div class="instructions">
  <div class="row"><h2 id="install-title">${t('安装到 DeepSeek Harness', 'Install in DeepSeek Harness')}</h2>${tool('close', t('关闭', 'Close'))}</div>
  <ol>
    <li>${t('打开 DSH 桌面端的「插件」，选择从 npm 添加。', 'Open Plugins in DSH Desktop and choose to add a package from npm.')}</li>
    <li>${t('粘贴下方包名，安装并启用插件。', 'Paste the package name below, install it and enable the plugin.')}</li>
    <li>${t('重载 DSH，新建会话并选择「可视化学习」，粘贴示例提问。', 'Reload DSH, start a Visual Learning chat and paste an example prompt.')}</li>
  </ol>
  <div class="row package"><code class="source">dsh-visual-response</code>${copy()}</div>
  <a href="${repo}/blob/main/${t('README.md#安装', 'README.en.md#installation')}">${t('命令行安装与常见问题', 'CLI installation and troubleshooting')}${icon('external')}</a>
  </div>
  <span aria-hidden="true" class="entry"></span>
</dialog>
</body>
</html>`
}
