# DSH Visual Response

[简体中文](./README.md) · **English**　|　**[Live demo](https://scienmicroit.github.io/dsh-visual-response/en.html)** · [Install](#installation) · [Examples](#examples) · [Usage](#usage) · [Limitations](#known-limitations)

[![npm version](https://img.shields.io/npm/v/dsh-visual-response)](https://www.npmjs.com/package/dsh-visual-response)
[![Monthly npm downloads](https://img.shields.io/npm/dm/dsh-visual-response)](https://www.npmjs.com/package/dsh-visual-response)
[![MIT license](https://img.shields.io/badge/license-MIT-08796d)](./LICENSE)

**Turn DeepSeek replies into interactive charts, comparisons and checklists.** DSH Visual Response is a plugin for DeepSeek Harness (DSH). Explore data, weigh options, track tasks or edit a budget right in the conversation. You can also step through an algorithm or take a quiz. The plugin uses your selected model, with no extra API key.

[![The Visual Chat demo compares dine-in and delivery orders over a week. The other examples cover commutes, a website launch and a monthly budget.](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/gallery-en.png)](https://scienmicroit.github.io/dsh-visual-response/en.html#trends)

**[Try the live demo](https://scienmicroit.github.io/dsh-visual-response/en.html#demos)** without installing anything. Click Delivery in the legend to hide that line and see how much dine-in orders rose over the weekend. To use your own data in DSH, start with an example from the [prompt library](https://scienmicroit.github.io/dsh-visual-response/en.html#library).

## Installation

Open **Plugins** (插件) in DSH and add [dsh-visual-response](https://www.npmjs.com/package/dsh-visual-response/v/1.6.4) from npm. Enable the plugin, reload DSH, and start a new conversation. The plugin adds two agent presets, **Visual Chat** and **Visual Learning**.

To install from the command line, launch DSH once to initialize it, then quit the desktop app. Run one of the following commands. The first command pins 1.6.4. Omitting the version installs the latest npm release. For a local build, replace the example path in the second command with the path to your package.

```sh
dsh plugin --profile desktop add dsh-visual-response@1.6.4
dsh plugin --profile desktop add /absolute/path/dsh-visual-response-1.6.4.tgz
```

## Examples

Open an example below to try the card, or adapt the prompt to your own data in **Visual Chat**.

| Example | Try asking |
| --- | --- |
| [Sales trends](https://scienmicroit.github.io/dsh-visual-response/en.html#trends) | From Monday to Sunday we had 86, 104, 90, 106, 124, 196, 168 dine-in orders and 64, 56, 106, 78, 96, 108, 92 delivery orders. Plot both lines and compare weekday and weekend daily averages. |
| [Compare commutes](https://scienmicroit.github.io/dsh-visual-response/en.html#commute) | Compare biking, taking the metro and taking a taxi on affordability, speed and comfort. Let me adjust the weights to see how the ranking changes. |
| [Project checklist](https://scienmicroit.github.io/dsh-visual-response/en.html#launch) | We launch our new website on Friday. Make a checklist for before, during and after launch. Show progress as I check off tasks. |
| [Monthly budget](https://scienmicroit.github.io/dsh-visual-response/en.html#budget) | My income is 8,000 CNY a month. I spend 2,800 on rent, 1,600 on food, 400 on transport and 600 on other expenses. Let me edit the amounts and see the spending breakdown and balance. |

Choose **Follow up** on a card to ask for a change, such as “Show the daily averages for both channels in a grouped bar chart.” Review the draft and send it. You can download a PNG or an offline HTML file to share. If the whole figure is vector-based, you can also download an SVG that stays sharp at any zoom level. Built-in charts support CSV export.

In **Visual Learning**, [explore the sine curve](https://scienmicroit.github.io/dsh-visual-response/en.html#sine), [step through insertion sort](https://scienmicroit.github.io/dsh-visual-response/en.html#sort), [predict the next node in a binary tree](https://scienmicroit.github.io/dsh-visual-response/en.html#tree) or [take a queue quiz](https://scienmicroit.github.io/dsh-visual-response/en.html#quiz).

[![Moving the angle slider keeps the point on the unit circle at the same height as the corresponding point on the sine curve.](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/sine-en.gif)](https://scienmicroit.github.io/dsh-visual-response/en.html#sine)

> **Try asking**　Why does the sine curve look like a wave? Show the unit circle next to the curve and let me change the angle to compare the heights of the two points.

| Step through a binary tree | Take a quick quiz |
| --- | --- |
| ![Inorder traversal with visited nodes highlighted and controls to change the traversal order.](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/tree-en.png) | ![A FIFO queue quiz showing feedback and an explanation after an answer is selected.](https://raw.githubusercontent.com/Scienmicroit/dsh-visual-response/main/docs/images/quiz-en.png) |
| Show preorder, inorder and postorder traversal on the same binary tree. Let me predict the next node. | Give me a multiple-choice question about FIFO queues. Wait for my answer before explaining. |

The demo site is built independently. Only the sample cards use the plugin’s renderer. They use fixed data and make no model calls. The content and appearance of cards in DSH depend on the model you choose.

## Usage

Choose an agent preset, then type and send your first message.

| Agent preset | When to use it | Example |
| --- | --- | --- |
| Built-in presets | Keep your usual tools and permissions. The model can add visuals when the preset allows them. | What trends do you see in these experimental results? |
| Visual Chat (可视化对话) | Everyday questions, planning, decisions, and data comparisons | Which of these three options fits my budget and keeps my commute short? |
| Visual Learning (可视化学习) | Step-by-step explanations, worked examples, predictions, and practice | Can you explain how the banker's algorithm works? |

Menus, controls and the default names and descriptions of **Visual Chat** and **Visual Learning** follow the DSH interface. Other interface languages fall back to English. Custom names stay intact. Older DSH versions may show the original names.

By default, replies and charts use the language of your question. You can specify each language separately. For example, “Explain insertion sort in Chinese and label the chart in English.” Switching the interface preserves previous replies and chart text. Built-in explanations use the language saved on each card, or the interface language for untagged cards.

Click the line chart icon in the message composer to change settings for the **current conversation** (当前会话) or set **global defaults** (全局默认). Changes take effect on your next request.

The button hides when the selected preset's tool permissions or prompt configuration prevent visual responses. Existing cards and saved preferences stay intact. Choosing Off keeps the button available so you can turn visuals back on. Even when the button is hidden, you can change global defaults, choose a theme and check storage usage under **Plugins → My plugins → DSH Visual Response → Settings**. If support for a custom preset is uncertain, the menu shows a notice.

Both PTC and Minimal support visual preferences and answer detail. The model can embed built-in charts directly. When a tool call is needed, PTC calls `tools.visualize` through `run_code`, while Minimal calls `visualize` directly. Preferences leave DSH tool permissions unchanged.

- **Visual preference** (配图偏好) offers Auto, Rich, Minimal, and Off. Auto adds visuals when they make an idea quicker to grasp or let you explore it. Rich illustrates concepts, structures, processes, comparisons and changes by default, even when the text is clear. The model can combine static diagrams and interactive demos across multiple cards. **With Rich selected, the model may spend significantly more time thinking.**
- **Explanations and figures** adapt to each question. Visual Learning considers complexity and recent practice. Calculations favor equations. For comparisons, a table can give exact values while a chart shows differences or trends. Follow-ups can refer to an earlier figure or add a new perspective. You can specify the number of figures, format or level of detail.
- **Figure theme** under **Global defaults** in the plugin settings offers Default, Academic, Textbook, Infographic and Auto. Auto asks the model to choose. Each new card keeps its theme when you change settings. Inline cards that omit the theme use Default. Explicit colors in custom figures are preserved.
- **Answer detail** (回答详尽度) controls how much explanation you get, independently of reasoning effort. Use the DSH model menu to adjust reasoning effort.
- In Visual Chat and Visual Learning, use **Conversation tools** (本会话工具) to adjust web access and read-only file access. DSH permissions still apply.
- **Switch replies.** When one inline card fails to parse, the plugin first requests just that card. A valid replacement appears in place, keeping the surrounding text and other cards. If an automatic repair produces a second reply, use the arrows below the answer to switch between versions. The second reply appears by default. Copy uses the visible version. Switching does not send another request to the model.
- Depending on the card, you can play a demo, adjust parameters, copy text, or view the card in full screen. Open **Download** to save a PNG, an SVG (for fully vector-based figures), or an offline HTML file. Open **More actions** to view the source, reset the card, or request a repair for just that figure. **Follow up** (追问) updates an untouched draft from the same card. If you have written your own text, choose whether to append or cancel. You send the draft yourself. Offline HTML preserves the interface language and supported card state at export. Check any inputs and quiz responses before sharing.
- **Reading a figure.** Click a tall static figure’s thumbnail to open it. Line patterns and markers distinguish multiple series. Full screen opens with the entire figure in view at its original aspect ratio. The zoom buttons move in steps of 10 percentage points. From 113%, **Zoom in** goes to 120% and **Zoom out** goes to 110%. Drag the slider or pinch on a trackpad for continuous zoom. Use the wheel to scroll vertically or swipe with two fingers to scroll in any direction. Choose **Fit width** for tall figures. Double-click the figure or choose **Fit all** to see it all again. You can still drag to rotate 3D surfaces.
- **Card diagnostics.** Open **More actions → Card diagnostics** to check how the card is rendered, whether you can export it as SVG, and how long generation, loading and the first render took. Generation starts when the first partial card arrives. If you see a layout warning, choose **Show locations** to identify the affected objects. **Repair this figure** prepares a draft for you to review and send.
- **Checking data.** On built-in charts, use **More actions** → **View data** to copy original values or **Download** → **CSV** to save all series, including hidden ones. Freehand SVGs have no source table. Layout and missing-data warnings are advisory.
- **Quizzes.** A single simple question shows feedback in the card. Quiz sets default to one question per page. The model can also arrange questions vertically or side by side, wrapping on narrow screens. Submitting keeps the layout, shows feedback and an explanation below each question, and takes you to the first missed question, if any. After submission, copying the card text includes all questions and explanations in the vertical and side-by-side layouts, or just the current question and explanation in the paged layout. A single AI-graded question sends your choice immediately. When one reply contains several quiz cards, you can change your AI-graded answers. Complete all cards, then select **Submit all for AI grading** to send those questions and choices in one message. AI grading uses model tokens. Offline HTML sends nothing. For a quiz set, **Follow up** requests a hint before submission. After submission, it drafts a review with your choices, results and missed question numbers. You decide when to send it.

## Known limitations

### Card generation, display and storage

- **Missing figures.** If the model promises a figure but leaves it out, the plugin may request another reply. The check can miss an omission or trigger unnecessarily. If the figure is still missing, ask for it separately and specify the data to plot.
- **Model output and validation.** The plugin checks some explicit values, proportions, ranges, directions and operation counts against the initial card data. The data view shows extrema and first-to-last changes for bars and lines, or shares for pie charts. Percentage change is omitted for nonpositive starting values. A clear conflict can trigger a short correction. This shares the one extra request per turn with invalid or missing figures and can cost additional tokens. Ambiguous claims are skipped. Verify the inputs, comparisons across scenarios and freeform drawings yourself.
- **Themes and tall figures.** Changing the theme leaves existing cards unchanged. Inline cards may use the default style if the model omits the theme. Click the thumbnail of a tall static figure to view it in full screen.
- **Card recovery.** Recovery copies take up extra space. Older cards and cards without a valid copy may be unrecoverable. If a card opens from a copy, export it promptly. The original file remains unchanged.
- **Saving progress.** If a notice says your progress is stored only in the current window, check the available local storage and reopen the card to retry saving. Closing the window may discard unsaved progress.

### Charts and simulations

- **Custom figures.** The model can draw an SVG or build an interactive HTML/SVG demonstration to explain position, direction or a change of state. The plugin checks for some misrouted loops and overlapping labels. Compare complex figures with the explanation.
- **Flowcharts.** Two-way decisions branch from the left and right corners of a diamond in vertical charts and from the top and bottom in horizontal charts. In Mermaid flowcharts, branches and joins at ordinary nodes can share a short segment. Count the original connections when calculating the number of edges. Cycles, subgraphs, complex many-to-many connections and individually styled edges keep separate routes.
- **Checklists and recursion trees.** A plan supports up to 12 stages and 60 tasks in total. Markdown checkboxes are read-only. Older custom checklists can be restored when their tasks and groups are unambiguous. Built-in recursion trees use the same run as playback. Merge sort gives the left half the extra item. Quicksort uses the last element as pivot. Only some explicit steps in free-form diagrams and prose can be checked.
- **Playback and counts.** The first playback position shows the initial state. Completed operations, visits, and clock cycles start at zero. A failed or blocked attempt can still appear in the history. Sorting demos count passes, partitions, or merges according to the algorithm and show heap construction separately. In a generic trace, the playback index identifies a snapshot. Static excerpts do not automatically number operations.
- **Simulation scope.** Sorting demos support up to 50 numbers, or 12 in a static overview. Static data structure and system simulations show the final state. Long tables may show only the last few rows. Use the interactive version to inspect intermediate steps.
  - Graph traversal visits only nodes reachable from the starting node. For directed graphs, set `directed: true` explicitly. If you omit the flag, the plugin looks for clues in the title.
  - Loading a page into an empty frame counts as a page fault. Only evictions count as replacements. CPU scheduling starts at time zero and includes idle time.
  - The five-stage pipeline assumes in-order, single-issue execution. Write-back (WB) writes before instruction decode (ID) reads in the same cycle. The simulation does not model branch prediction.
- **Data and math.** Proportions are undefined when the total is zero. Function plots use a finite set of samples and can miss very narrow features or rapid oscillations. A zoomed view is still a numerical approximation. Illustrative sketches may contain errors and are not drawn to scale. Do not use them as exact plots or mathematical proofs.
- **Rendering and export.** Screen width, available fonts, and rendering limits can affect complex diagrams. 3D surfaces require WebGL. Custom demos run in a restricted QuickJS environment without direct access to the browser or external resources. Most built-in charts use SVG. The plugin switches to Canvas for large datasets and uses Canvas for adjustable function plots. In full screen, Canvas charts redraw at a higher resolution when you finish zooming in. A memory limit means they can still look blurry at very high zoom levels. PNG and SVG exports capture only the current view. Offline HTML exports omit DSH conversation features.

### Switching back to 1.4.0

If problems with cards persist after an upgrade, you can switch back to [1.4.0](https://github.com/Scienmicroit/dsh-visual-response/releases/tag/v1.4.0). This version lacks figure themes, missing-figure detection and recovery from copies.

1. Export important cards as offline HTML and back up `$DSH_HOME/dsh-visual-response/` (normally `~/.dsh/dsh-visual-response/`). **Version 1.4.0 cannot read cards with an `appearance` field**, including inline figures and saved records. You can still open the HTML exports or reinstall the version you used before downgrading and return to the original chat.
2. If any records are compressed, go to **Plugins → My plugins → DSH Visual Response → Settings → Figure storage and usage**, check usage and select **Restore JSON**. This leaves theme fields in place.
3. Quit the DSH desktop app, run the following command and reopen DSH.

```sh
dsh plugin --profile desktop add dsh-visual-response@1.4.0
```

## Data and history

- Interaction progress stays on the current client. Opening or viewing a card leaves the saved progress and its timestamp unchanged. Inline progress is scoped to the conversation, message and occurrence. Ambiguous older progress is not restored. Clearing local storage erases progress, and devices do not sync it automatically.
- In Visual Learning, you can turn off adaptive explanations or clear the learning history. The plugin temporarily keeps up to eight recent answers per conversation. They expire after 30 minutes of inactivity or when the plugin restarts. DSH keeps its message history separately.
- Cards created by the tool and their revision history are stored in `$DSH_HOME/dsh-visual-response/`, which defaults to `~/.dsh/dsh-visual-response/`. Deleting a conversation or uninstalling the plugin leaves these records in place. Back up the directory or export the cards as HTML before migrating. New small cards have a recovery copy in the tool result. Larger cards have a separate compressed copy. If an original is missing or damaged, the plugin tries to read a verified copy in the original chat without overwriting anything. Keep your own backups for older cards and cards without a usable copy.

- In the plugin settings, under **Figure storage and usage**, select **Check usage** or **Refresh usage**. Inline figures cover replies available on the current chat branch. Saved records include figure files and revisions across chats on this host. Progress is local to this client. Inline and progress sizes are estimates. Keep them separate from file sizes. Hover over or focus a question mark for details.
- Select **Scan all chats** to count inline figures across all local chats listed by DSH, including archived chats and replies before context compaction. Replies inherited by forks count once. Independently drawn figures count separately. The estimate uses the UTF-8 size of valid figure source text. The panel reports how many chats were skipped because they were unreadable or required migration. Cancel at any time or leave the panel to stop. **Refresh usage** does not scan history. Choose **Scan again** for new totals.
- **Storage details** lists compressed records and files with errors. **Compress and clean** losslessly compresses only saved records, skips damaged records, and deletes only temporary figure files older than 24 hours. **If you have compressed figures, select Restore JSON before downgrading.**
- The client retains up to 256 recent progress entries, about 1 MiB in total. Older progress may be evicted. If a write fails, a notice appears. The window can hold up to 40 valid entries and retries when you reopen a card. Unsaved progress can be lost when the window closes.
- Tested on DSH desktop `0.3.0-rc.4`. Routes rely on the host connection's access controls. Do not expose them directly. Missing permission hooks restrict optional tools or disable their settings.
- Mermaid allows up to 180 countable nodes and 250 edges, 360 combined. Late results are discarded after six seconds. Synchronous browser layout cannot be forcibly interrupted. Answer checks have resource limits. Replies over 16,000 characters or six figures skip automatic resends. Use **Repair this figure** to draft a targeted follow-up.

## Development and testing

Use Node.js 22 or later. See [spec.js](spec.js) for the card format and [test/examples.js](https://github.com/Scienmicroit/dsh-visual-response/blob/v1.6.4/test/examples.js) for examples.

```sh
npm ci
node site/build.mjs --page-only  # Preview .local/site-preview/index.html without building the plugin
node site/test.mjs --page-only   # Test the standalone site in Chrome
npm test  # Rebuild, run unit tests and install a local tarball offline
npm run test:browser  # Requires Chrome installed locally
node site/build.mjs   # Use the built renderers to generate .local/pages/index.html
node site/test.mjs    # Test the Chinese and English demos in Chrome
node test/range.mjs
node test/everyday.mjs
npm run pack:local
# With the DSH CLI and Chrome installed
npm run test:bundle
npm run test:host
```

## Acknowledgements

Thank you to the DSH community and the maintainers of the libraries and datasets that power this plugin. See [project credits and design references](./ACKNOWLEDGEMENTS.md#english).

**Motion guidelines and implementation**

[Anchorback Motion](https://github.com/Scienmicroit/anchorback-motion) guides full-screen transitions and the zoom slider. The zoom and parameter readouts use its keyframes and timing logic.

## License

[MIT License](LICENSE) · The package includes third-party license notices and data sources in `dist/THIRD-PARTY.txt`.
