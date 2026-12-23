const repo = 'https://github.com/Scienmicroit/dsh-visual-response'
const paths = {
  trends: 'M3 3v18h18M6 15l5-5 4 3 6-8m-5 0h5v5',
  commute: 'M12 3v17m-7 1h14M3 7h18M6 7l-4 8h8L6 7Zm12 0-4 8h8l-4-8Z',
  launch: 'M10 6h11M10 12h11M10 18h11M3 5l1.5 1.5L7 4M3 11l1.5 1.5L7 10M3 17l1.5 1.5L7 16',
  budget: 'M20 8V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h16v12H5a2 2 0 0 1-2-2V6m18 6h-4a2 2 0 0 0 0 4h4',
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

export function homepage(t, groups, version) {
  const lang = t('zh', 'en')
  const title = t('DSH 可视化回答 · 交互演示', 'Interactive demos · DSH Visual Response')
  const intro = t(
    '这款 DeepSeek Harness 插件能把数据、方案和计划变成可操作的图卡。无需安装即可体验。',
    'This DeepSeek Harness plugin turns replies into interactive charts, comparisons and checklists. Try the examples without installing anything.',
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
${version ? '<script defer src="./viewer.js"></script>' : ''}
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
    <h1>${t('让 DeepSeek <em>画出答案</em>', 'Visual answers in <em>DeepSeek</em>')}</h1>
    <p>${intro}</p>
  </section>
  <div class="gallery">
    <div class="examples">
      <div class="modes" role="group" aria-label="${t('选择对话模式', 'Choose a chat mode')}">
        ${groups.map(({ name, cards }) => `<a href="#${cards[0].id}">${name}</a>`).join('')}
      </div>
      <nav aria-label="${t('选择交互示例', 'Choose an example')}">
        ${groups
          .flatMap(({ cards }, group) =>
            cards.map(
              ({
                id,
                name,
                hint,
                title,
                prompt,
                guide,
              }) => `<a href="#${id}" data-group="${group}" data-title="${title}" data-prompt="${prompt}" data-guide="${guide || ''}"${group ? ' hidden' : ''}>
          <span class="tile">${icon(id)}</span><span>${name}<small>${hint}</small></span>${icon('right')}</a>`,
            ),
          )
          .join('\n')}
      </nav>
    </div>
    <div class="demo">
      <div class="slot"><dialog open id="stage" role="region" aria-labelledby="title">
        <div class="row tools">
          <h2 class="vr-heading" id="title">${groups[0].cards[0].title}</h2>
          ${
            version
              ? `<div class="row vr-actions">
            ${tool('reset', t('重新开始', 'Start over'))}
            ${tool('expand', t('全屏', 'Full screen'), icon('shrink'))}
          </div>`
              : ''
          }
        </div>
        <p id="guide" hidden></p>
        <div class="viewer vr-body">
          ${
            version
              ? '<div id="status" role="status"></div>'
              : `<a id="open-card" href="https://scienmicroit.github.io/dsh-visual-response/${t('', 'en.html')}">${t('在演示站打开这张图卡', 'Open this card online')}${icon('external')}</a>`
          }
        </div>
      </dialog></div>
      <section class="prompt">
        <div class="row"><h3>${icon('bubble')}${t('在 DSH 中试试这样问', 'Try this prompt in DSH')}</h3>${copy()}</div>
        <p id="prompt" class="source"></p>
      </section>
    </div>
  </div>
  <section class="uses" aria-label="${t('在 DSH 中使用图卡', 'Using cards in DSH')}">
    <div><h3>${t('换成自己的数据', 'Bring your own data')}</h3>
    <p>${t('把表格粘贴到对话里，告诉 DeepSeek 你想比较什么，例如「哪家门店的周末订单增长最快？」', 'Paste a table into a chat and ask a specific question, such as “Which store saw the biggest weekend lift?”')}</p></div>
    <div><h3>${t('围绕图卡追问', 'Ask a follow-up')}</h3>
    <p>${t('选中图卡上的「追问」，再补一句「把工作日和周末的日均订单画成柱状图」。确认后发送。', 'Choose Follow up on a card, then add “Compare weekday and weekend averages in a bar chart.” Review and send.')}</p></div>
    <div><h3>${t('导出与分享', 'Share the result')}</h3>
    <p>${t('下载 PNG 放进周报，或导出离线 HTML 保留交互。内置统计图还可以导出 CSV，方便核对数据。', 'Use a PNG in your report or export interactive HTML for offline viewing. Built-in charts also offer CSV downloads.')}</p></div>
  </section>
  <noscript>${t('请启用 JavaScript 以操作图卡。', 'Enable JavaScript to interact with these cards.')}</noscript>
</main>
<footer class="wrap row">
  <span>${version ? t(`仅示例图卡由 DSH 可视化回答 v${version} 渲染 · 不调用模型`, `Only the example cards use DSH Visual Response v${version} · No model calls`) : t('网页独立预览 · 未加载图卡渲染器', 'Website preview · Card renderer not loaded')}</span>
  <a href="${repo}/blob/main/${t('README.md', 'README.en.md')}">${t('使用说明', 'Documentation')}</a>
  <a href="https://www.npmjs.com/package/dsh-visual-response">npm</a>
  ${version ? `<a href="./THIRD-PARTY.txt">${t('第三方许可', 'Licenses')}</a>` : ''}
</footer>
<dialog id="setup" aria-labelledby="install-title">
  <div class="instructions">
  <div class="row"><h2 id="install-title">${t('安装到 DeepSeek Harness', 'Install in DeepSeek Harness')}</h2>${tool('close', t('关闭', 'Close'))}</div>
  <ol>
    <li>${t('打开 DSH 桌面端的「插件」，选择从 npm 添加。', 'Open Plugins in DSH Desktop and choose to add a package from npm.')}</li>
    <li>${t('粘贴下方包名，安装并启用插件。', 'Paste the package name below, install it and enable the plugin.')}</li>
    <li>${t('重载 DSH，新建会话。日常分析和规划选「可视化对话」，分步讲解和练习选「可视化学习」，再粘贴示例提问。', 'Reload DSH and start a chat. Choose Visual Chat for analysis and planning or Visual Learning for lessons and practice. Paste an example prompt.')}</li>
  </ol>
  <div class="row package"><code class="source">dsh-visual-response</code>${copy()}</div>
  <a href="${repo}/blob/main/${t('README.md#安装', 'README.en.md#installation')}">${t('命令行安装与常见问题', 'CLI installation and troubleshooting')}${icon('external')}</a>
  </div>
  <span aria-hidden="true" class="entry"></span>
</dialog>
</body>
</html>`
}
