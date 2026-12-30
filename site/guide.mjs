// Small editorial illustrations for the prompt library, independent of the live examples.
const plates = [
  '<path d="M5 60H98M5 40H98M5 20H98" stroke-dasharray="2 3" opacity=".4"/><path fill="#a5d1c0" d="M12 60V42h10v18zm22 0V31h10v29zm22 0V36h10v24zm22 0V17h10v43z"/><path stroke="#cc542e" stroke-width="2" d="M9 32l29-14 21 8 35-20"/>',
  '<path d="M52 11v44m0-22H18v16m34-16h34v16"/><rect x="32" y="5" width="40" height="16" rx="3" fill="#c3dcce"/><g fill="#f8f6ed"><rect x="5" y="48" width="26" height="16" rx="3"/><rect x="73" y="48" width="26" height="16" rx="3"/></g><circle cx="52" cy="56" r="10" fill="#ed9263"/>',
  '<path d="M7 11v51M32 11v51M57 11v51M82 11v51" stroke-dasharray="2 3" opacity=".6"/><rect x="7" y="11" width="36" height="10" fill="#86bbaa"/><rect x="32" y="30" width="46" height="10" fill="#fbac79"/><rect x="57" y="49" width="36" height="10" fill="#c1dbce"/>',
  '<g transform="translate(51,36)"><circle r="29" fill="#dbe8da"/><path fill="#78b6a4" d="M0 0V-29A29 29 0 0 1 24 16Z"/><path fill="#f7a473" d="M0 0l24 16A29 29 0 0 1-18 22Z"/><circle r="13" fill="#f8f6ed"/></g>',
  '<path d="M2 35H102M52 5V67" stroke-dasharray="2 3"/><path d="M3 35Q27-19 52 35T101 35" stroke-width="2"/><path stroke="#cd5126" d="M3 35Q27 89 52 35T101 35"/><circle cx="52" cy="35" r="4" fill="#df6938"/>',
  '<path d="M9 34h86M28 14v42M53 14v42M78 14v42" stroke-dasharray="3 3"/><g fill="#b1d7c7"><rect x="18" y="7" width="20" height="16" rx="3"/><rect x="68" y="7" width="20" height="16" rx="3"/><rect x="43" y="47" width="20" height="16" rx="3"/><rect x="68" y="47" width="20" height="16" rx="3"/></g><path d="M53 14L28 55" stroke-width="2"/><g fill="#ee9060"><circle cx="53" cy="14" r="8"/><circle cx="28" cy="55" r="8"/></g>',
]

export function library(t, copy) {
  const prompts = [
    [
      t('趋势与对比', 'Trends and comparisons'),
      t(
        '折线图适合看变化，柱状图适合比大小。交代清楚单位和时间范围，方便核对原始值。',
        'Use lines to follow change over time and bars to compare amounts. Specify the units and time window.',
      ),
      t(
        '一至四月的访客数为 800、950、900、1,200，订单数为 40、57、63、72。画出每月转化率，指出访客数和转化率走势相反的月份。',
        'From January to April, visits were 800, 950, 900 and 1,200. Orders were 40, 57, 63 and 72. Chart conversion rates and flag months when visits and conversion moved in opposite directions.',
      ),
    ],
    [
      t('流程与分支', 'Flows and decisions'),
      t(
        '把审批规则画成流程图，或用决策树逐层排查。给每条分支写明触发条件和结果。',
        'Map a process as a flowchart or diagnose a problem with a decision tree. Give each branch a condition and an outcome.',
      ),
      t(
        '画一张报销审批流程图。缺票据先退回补充，资料齐全且金额不超过 500 元由主管审批，超过 500 元再交财务复核。标明金额刚好为 500 元时走哪条分支。',
        'Draw an expense approval flowchart. Return claims with missing receipts. Managers approve complete claims up to 500 CNY. Larger claims also require finance review. Show where exactly 500 goes.',
      ),
    ],
    [
      t('阶段与进度', 'Milestones and tasks'),
      t(
        '用时间线梳理先后关系，用可勾选清单跟进执行。每一项写成可以验收的动作。',
        'A timeline shows the sequence. A checklist tracks completion. Give each task an observable outcome.',
      ),
      t(
        '两周后要搬家。按搬家前一周、前一天、当天和入住后整理一张交互清单。每阶段列三件事，把需要提前预约的事项标出来。',
        'I move in two weeks. Build an interactive checklist for the week before, the day before, moving day and after arrival. Include three tasks per stage and flag advance bookings.',
      ),
    ],
    [
      t('预算与取舍', 'Budgets and trade-offs'),
      t(
        '看构成时用占比图，比较不同假设时用可编辑预算。收入、支出和计价周期要一致。',
        'Use a share chart for composition or an editable budget to test different assumptions. Keep all amounts on the same time basis.',
      ),
      t(
        '周末出行预算 1,500 元，交通 480 元、住宿 620 元、餐饮 300 元。做成可编辑预算，调高住宿费后能直接看到还剩多少钱。',
        'My weekend trip budget is 1,500 CNY. Travel costs 480, lodging 620 and food 300. Make a budget I can edit to see how a higher room rate changes what is left.',
      ),
    ],
    [
      t('函数与几何', 'Functions and geometry'),
      t(
        '指定变量、取值范围和想观察的量。用滑块一次只改变一个条件，注意数值采样的局限。',
        'Name the variable, range and result to watch. Change one parameter at a time. Sampled curves are approximations.',
      ),
      t(
        '画出 y = a(x − 2)² + 1，让 a 从 −3 到 3 可调。标记顶点，比较 a 为正、为负和等于 0 时图像有什么变化。',
        'Plot y = a(x − 2)² + 1 with a slider from −3 to 3. Mark the vertex when applicable. Compare positive, negative and zero values of a.',
      ),
    ],
    [
      t('算法与状态', 'Algorithms and state'),
      t(
        '用逐步演示追踪元素的位置、访问顺序或队列状态。先预测下一步，再播放核对。',
        'Step through an algorithm to trace positions, visiting order or queue contents. Predict the next step before playing it.',
      ),
      t(
        '用同一组数据 7、2、5、1 演示插入排序和冒泡排序。分别画两张可单步播放的图卡，比较第一趟结束后哪些元素移动了。',
        'Use the same input 7, 2, 5, 1 for insertion sort and bubble sort. Make two step-by-step cards and compare which items moved after the first pass.',
      ),
    ],
  ]
  return prompts
    .map(
      ([title, note, example], i) => `<section class="sample">
    <svg class="plate" viewBox="0 0 104 72" aria-hidden="true">${plates[i]}</svg>
    <h3>${title}</h3>
    <p>${note}</p>
    <p class="source">${example}</p>
    ${copy(t('复制提问', 'Copy prompt'))}
  </section>`,
    )
    .join('')
}

export function questions(t, icon) {
  return [
    [
      t('体验演示需要安装 DSH 或填写 API 密钥吗？', 'Do I need DSH or an API key to try the demos?'),
      t(
        '本页的八个示例使用固定数据，在浏览器内运行，不调用模型。要生成自己的图卡，需要在 DeepSeek Harness 里安装插件。插件沿用当前会话的模型和权限，无需另配密钥。',
        'The eight examples run in your browser with fixed data and make no model calls. To create cards from your own questions, install the plugin in DeepSeek Harness. It uses the model and permissions in your chat, with no separate key.',
      ),
    ],
    [
      t('输入框旁没有配图按钮怎么办？', 'Why is the visual preferences button missing?'),
      t(
        '部分模式的工具权限或提示词配置不支持配图，按钮会自动隐藏。新建会话，在第一条消息前选择「可视化对话」或「可视化学习」。全局选项在「插件 → 我的 → DSH可视化回答 → 设置」中。',
        'The button hides when a preset’s tool permissions or instructions prevent visuals. Start a new chat and select Visual Chat or Visual Learning before sending a message. Global defaults are under Plugins → My plugins → DSH Visual Response → Settings.',
      ),
    ],
    [
      t('切换主题或语言后，旧图也会变化吗？', 'Will a new theme or language change saved cards?'),
      t(
        '主题随图卡保存，切换后只影响新图。菜单跟随 DSH 的界面语言，切换界面不会翻译历史回答。你也可以要求「用中文解释，图中标注用英文」。',
        'Saved cards retain their theme. The interface follows DSH’s language, but existing replies are not translated. You can request an explanation in one language and labels in another.',
      ),
    ],
    [
      t('怎样交给别人查看？', 'How do I share a card?'),
      t(
        '下载 PNG 可保存当前画面。离线 HTML 可以交互，但不能向 DSH 发消息。分享前请检查输入值和作答内容。内置统计图还可以导出 CSV，里面包含隐藏的系列。',
        'Download a PNG for the current view or an offline HTML file for interaction without chat. Check inputs and answers before sharing. Built-in statistical charts can also export CSV, including hidden series.',
      ),
    ],
    [
      t('互动或修复图卡会消耗模型用量吗？', 'Which interactions use the model?'),
      t(
        '拖动滑块、播放演示和简单题判分在本地完成。复杂题会预先标明，选中选项即发送消息让模型判题。手动发送追问、请求修复或触发自动补救也可能消耗用量。',
        'Sliders, playback and simple quiz grading run locally. A marked complex quiz sends your selection for the model to grade. Sent follow-ups, repair requests and automatic retries may also use your model allowance.',
      ),
    ],
    [
      t('交互进度和图卡保存在什么地方？', 'Where are cards and progress saved?'),
      t(
        '桌面端的进度保存在当前客户端，不自动跨设备同步。在「插件 → 我的 → DSH可视化回答 → 设置 → 图卡存储与用量」可查看记录和占用空间。迁移设备前，建议导出重要图卡。本页示例切换后会重新开始。',
        'DSH stores progress on the current client without automatic cross-device sync. Check usage in Plugins → My plugins → DSH Visual Response → Settings. Export important cards before moving devices. Website examples start over when you switch cards.',
      ),
    ],
    [
      t('图画错了或少了一张怎么办？', 'What if a chart is wrong or missing?'),
      t(
        '先核对数据和单位。内置统计图可从「更多操作 → 查看数据」检查原始值。单张图有误时，可在「更多操作」中请求修复。数值函数图只能近似展示趋势，关键结论仍需独立验证。',
        'Check the units and source values first. For a built-in statistical chart, open More actions → View data. Request a repair from the same menu. A sampled function plot is approximate, so verify important conclusions independently.',
      ),
    ],
  ]
    .map(([q, a]) => `<details><summary>${q}${icon('plus')}</summary><div><p>${a}</p></div></details>`)
    .join('')
}
