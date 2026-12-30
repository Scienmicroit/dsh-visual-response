import { library, questions } from './guide.mjs'
import { landscape } from './illustration.mjs'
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
  down: 'M12 4v16m-7-7 7 7 7-7',
  plus: 'M4 12h16M12 4v16',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  up: 'M12 20V4m-7 7 7-7 7 7',
  book: 'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1zM12 6v14',
  check: 'M4 12l5 5L20 6',
  cursor: 'M9 3 5 20l6-4 4 6 3-2-4-6 7-1z',
  terminal: 'm4 5 7 7-7 7m9 0h7',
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

export function homepage(t, groups, version) {
  const lang = t('zh', 'en')
  const title = t('DSH 可视化回答 · 交互演示', 'Interactive demos · DSH Visual Response')
  const intro = t(
    '这款 DeepSeek Harness 插件能把数据、方案和计划变成可操作的图卡。无需安装即可体验。',
    'This DeepSeek Harness plugin turns replies into interactive charts, comparisons and checklists. Try the examples without installing anything.',
  )
  const copy = (label = t('复制', 'Copy')) =>
    `<button class="copy">${icon('copy')}<span aria-live="polite">${label}</span></button>`
  const tool = (id, label, more = '') =>
    `<button id="${id}" aria-label="${label}" title="${label}">${icon(id)}${more}</button>`
  const docs = repo + '/blob/main/' + t('README.md', 'README.en.md')
  const brand = `<a class="brand" href="${t('./index.html', './en.html')}"><img src="./icon.svg" width="34" height="34" alt="">DSH Visual Response</a>`
  const chapter = (number, label, title) =>
    `<div><div class="kicker"><b>${number}</b>${label}</div><h2>${title}</h2></div>`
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
<body id="top">
<header>
  <div class="wrap row masthead">
    ${brand}
    <div class="links" role="navigation" aria-label="${t('站内导航', 'Page sections')}">
      <a href="#demos">${t('交互演示', 'Demos')}</a>
      <a href="#library">${t('提问示例', 'Prompt library')}</a>
      <a href="#start">${t('使用指南', 'Get started')}</a>
      <a href="#faq">${t('常见问题', 'FAQ')}</a>
    </div>
    <a id="language" href="${t('./en.html', './index.html')}" lang="${t('en', 'zh')}">${icon('language')}${t('English', '中文')}</a>
    <button id="install">${icon('install')}${t('安装插件', 'Install')}</button>
  </div>
</header>
<main>
  <section class="cover">
    <div class="wrap hero">
      <div class="pitch">
        <div class="eyebrow"><i></i>${t('DeepSeek Harness 可视化插件', 'A visualization plugin for DeepSeek Harness')}</div>
        <h1>${t('用图表读懂数据，<br><em>用交互验证想法。</em>', 'See the data.<br><em>Test your ideas.</em>')}</h1>
        <p>${t('把 DeepSeek 的回答变成可以操作的图卡。在对话中对比趋势、权衡方案、跟进计划，或一步步看懂算法。', 'Turn DeepSeek replies into interactive cards. Compare trends, weigh options, track projects or walk through an algorithm, all in the conversation.')}</p>
        <div class="row hero-links">
          <a class="primary" href="#demos">${t('体验交互演示', 'Explore demos')} ${icon('down')}</a>
          <a class="secondary" href="${repo}">GitHub ${icon('external')}</a>
        </div>
        <div class="meta row">
          ${version ? `<a href="${repo}/releases/tag/v${version}">v${version}</a>` : ''}
          <a href="./LICENSE">MIT ${t('开源', 'License')}</a>
          <span>${t('中英双语', 'English & Chinese')}</span>
        </div>
      </div>
      ${landscape()}
    </div>
  </section>

  <section class="wrap chapter" id="demos">
    <div class="section-head">
      ${chapter('01', 'Playground', t('交互演示', 'Interactive demos'))}
      <div class="modes" role="group" aria-label="${t('选择对话模式', 'Choose a chat mode')}">
        ${groups.map(({ name, cards }, i) => `<a href="#${cards[0].id}"${i ? '' : ' aria-current="true"'}>${icon(i ? 'book' : 'bubble')}${name}</a>`).join('')}
      </div>
    </div>
    <div class="gallery">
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
                follow,
              }) => `<a href="#${id}" data-group="${group}" data-title="${title}" data-prompt="${prompt}" data-guide="${guide}" data-follow="${follow}"${group ? ' hidden' : ''}>
          ${icon(id)}<span>${name}<small>${hint}</small></span></a>`,
            ),
          )
          .join('\n')}
      </nav>
      <div class="demo">
        <div class="slot"><dialog open id="stage" role="region" aria-labelledby="title">
          <div class="row tools">
            <h3 class="vr-heading" id="title">${groups[0].cards[0].title}</h3>
            ${
              version
                ? `<div class="row vr-actions">
              ${tool('reset', t('重新开始', 'Start over'))}
              ${tool('expand', t('全屏', 'Full screen'), icon('shrink'))}
            </div>`
                : ''
            }
          </div>
          <div class="viewer vr-body">
            ${version ? '<div id="status" role="status"></div>' : `<a id="open-card" href="https://scienmicroit.github.io/dsh-visual-response/${t('', 'en.html')}">${t('在演示站打开这张图卡', 'Open this card online')}${icon('external')}</a>`}
          </div>
          <p class="tip">${icon('cursor')}<span id="guide"></span></p>
        </dialog></div>
        <aside class="notes">
          <section class="prompt">
            <div class="row"><h3>${t('在 DSH 中这样问', 'Ask in DSH')}</h3>${copy()}</div>
            <p id="prompt" class="source"></p>
          </section>
          <section class="follow">
            <div class="row"><h3>${t('接着追问', 'Follow up')}</h3>${copy()}</div>
            <p id="follow" class="source"></p>
          </section>
        </aside>
      </div>
    </div>
    <p class="disclosure">${version ? t(`仅示例图卡由 DSH 可视化回答 v${version} 渲染。可直接操作，无需安装，不调用模型。切换示例会重置进度。`, `Only the example cards use DSH Visual Response v${version}. No installation or model calls. Switching examples resets progress.`) : t('网页独立预览 · 未加载图卡渲染器', 'Website preview · Card renderer not loaded')}</p>
    <noscript>${t('请启用 JavaScript 以操作图卡。', 'Enable JavaScript to interact with these cards.')}</noscript>
  </section>

  <section class="paper">
    <div id="library" class="wrap chapter">
      <div class="section-head">
        ${chapter('02', 'Prompt library', t('换个问题，试试这些画法', 'What would you like to visualize?'))}
        <p>${t('把示例里的数字和条件换成自己的，再把提问粘贴到 DSH。说清想比较什么、希望怎样操作，模型就更容易选对图。', 'Replace the sample values and constraints with your own, then paste the prompt into DSH. Explain what to compare and what you want to adjust.')}</p>
      </div>
      <div class="library">${library(t, copy)}</div>
    </div>
  </section>

  <section class="start">
    <div class="wrap chapter" id="start">
      <div>
        ${chapter('03', 'Quick start', t('在自己的对话里使用', 'Bring it into your chats'))}
        <p>${t('插件沿用 DSH 当前会话的模型。准备好 DeepSeek Harness 桌面端后，任选一种方式安装。', 'The plugin uses the model in your current DSH chat. Once DeepSeek Harness Desktop is ready, choose either installation method.')}</p>
        <div class="package row"><code class="source">dsh-visual-response</code>${copy(t('复制包名', 'Copy name'))}</div>
        <a class="doc-link" href="${docs}#${t('安装', 'installation')}">${t('查看安装文档', 'Installation guide')} ${icon('external')}</a>
      </div>
      <ol class="steps">
        <li>
          <h3>${t('添加并启用插件', 'Add and enable the plugin')}</h3>
          <p>${t('在「插件」中选择从 npm 添加，粘贴包名，启用后重载 DSH。也可以先启动一次桌面端完成初始化，退出后在终端执行下面的命令，再打开 DSH。', 'In Plugins, add the package from npm, enable it and reload DSH. For the CLI alternative, open DSH once to initialize it, quit, run this command and reopen DSH.')}</p>
          <section class="command row">${icon('terminal')}<code class="source">dsh plugin --profile desktop add dsh-visual-response${version ? '@' + version : ''}</code>${copy()}</section>
        </li>
        <li>
          <h3>${t('新建会话，选择模式', 'Start a chat and pick a mode')}</h3>
          <p>${t('发送第一条消息前，日常分析和规划选「可视化对话」，需要分步演示、预测或练习时选「可视化学习」。原有预设在允许绘图时也能使用图卡。', 'Before your first message, select Visual Chat for analysis and planning, or Visual Learning for walkthroughs and practice. Existing presets can also show visuals when their settings allow it.')}</p>
        </li>
        <li>
          <h3>${t('发出提问，再根据图卡追问', 'Ask a question and build on the answer')}</h3>
          <p>${t('发送一条示例提问，试着改变参数。点击图卡的「追问」可把当前画面信息加入草稿，补上新的条件，核对后再发送。', 'Send a sample prompt and adjust the result. Select Follow up on a card to add its current state to your draft. Add a constraint, review the draft and send it.')}</p>
        </li>
      </ol>
    </div>
  </section>
  <section class="wrap chapter split" id="options">
    ${chapter('04', 'Preferences', t('按需调整回答', 'Make it your own'))}
    <dl>
      <div><dt>${t('配图频率', 'Visuals')}</dt><dd>${t('点击输入框旁的折线图按钮，选择自动、图文并茂、简洁或关闭。当前会话的设置优先于全局默认值，从下一次提问开始生效。', 'Use the chart button in the composer to choose a visual preference. A chat override takes precedence over global defaults from your next message.')}</dd></div>
      <div><dt>${t('图卡风格', 'Card theme')}</dt><dd>${t('在「插件 → 我的 → DSH可视化回答 → 设置」中选择默认、学术、教材或信息图主题。选「自动」可让模型按用途决定。', 'Under Plugins → My plugins → DSH Visual Response → Settings, choose a default, academic, textbook or infographic style. Auto lets the model select a theme for each task.')}</dd></div>
      <div><dt>${t('正文详尽度', 'Answer detail')}</dt><dd>${t('只想快速读图，可以缩短正文。需要复核推导时，调高回答详尽度。推理强度单独在 DSH 的模型菜单设置。', 'Shorten the text for a quick reading or ask for more detail to check a derivation. Reasoning effort is a separate setting in the DSH model menu.')}</dd></div>
      <div><dt>${t('全屏读图', 'Full screen')}</dt><dd>${t('打开全屏时先看整张图。长图用「适应宽度」，再滚动查看各段。也可拖动滑块或用触控板捏合缩放，双击回到全图。', 'Full screen starts with the whole card in view. Fit a tall diagram to the width and scroll through it. Use the slider or pinch to zoom, then double-click to fit again.')}</dd></div>
    </dl>
  </section>
  <section class="wrap chapter split" id="faq">
    <div>${chapter('05', 'FAQ', t('常见问题', 'Frequently asked questions'))}
      <a class="doc-link" href="${docs}">${t('完整使用说明', 'Read the full guide')} ${icon('external')}</a>
      <a class="doc-link" href="${repo}/issues">${t('反馈问题', 'Report an issue')} ${icon('external')}</a>
    </div>
    <div>${questions(t, icon)}</div>
  </section>
</main>
<footer><div class="wrap row">
  ${brand}
  <a href="${repo}">GitHub</a>
  <a href="https://www.npmjs.com/package/dsh-visual-response">npm</a>
  <a href="${repo}/releases">${t('版本记录', 'Releases')}</a>
  ${version ? `<a href="./THIRD-PARTY.txt">${t('第三方许可', 'Licenses')}</a>` : ''}
  <a href="#top">${t('回到顶部', 'Back to top')} ${icon('up')}</a>
</div></footer>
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
