# DSH Visual Response

[简体中文](./README.md) · **English**

DSH Visual Response adds static diagrams, interactive demos, and equations to replies in DeepSeek Harness (DSH). It uses the model already selected for the conversation, so you don't need another API key. The model can include visuals directly in a reply or call the `visualize` tool to customize an interaction or revise an existing card.

## Installation

Open **Plugins** (插件) in DSH and add [dsh-visual-response](https://www.npmjs.com/package/dsh-visual-response/v/1.4.0) from npm. Enable the plugin, reload DSH, and start a new conversation. Installation adds **Visual Chat** and **Visual Learning** while keeping your current default mode.

To install from the command line, launch DSH once to initialize it, then quit the desktop app. Run one of the following commands. The first command pins 1.4.0. Omitting the version installs the latest npm release. For a local build, replace the example path in the second command with the path to your package.

```sh
dsh plugin --profile desktop add dsh-visual-response@1.4.0
dsh plugin --profile desktop add /absolute/path/dsh-visual-response-1.4.0.tgz
```

## Before upgrading from 1.4.0 to 1.5.0

Version 1.4.0 can count inline figures in the current chat or scan all local chats on demand. It reports saved records and interaction progress separately. Version 1.5.0 adds the following features.

- **Reading figures** — Choose a theme for new cards. Preview tall static figures and open them full screen. Distinguish line series by their patterns and markers.
- **Follow-ups and repairs** — Confirm before appending to a draft you edited. Some errors include a code and the affected field. If the model promises a figure but omits it, the plugin can request a follow-up.
- **Recovery** — New tool-generated cards can load from verified copies. If progress cannot be saved, the current window can hold it temporarily.

### Possible issues after upgrading

The missing-figure check can miss an omission or trigger unnecessarily. A follow-up consumes additional model usage. Themes apply to new cards, and inline figures can still use the default style if the model omits the theme. Recovery copies take extra space and may be unavailable for older cards. Closing the window can lose unsaved progress.

**To stay on 1.4.0, use the pinned command above.** Before switching back, use 1.5.0 to export important cards as offline HTML, back up the figure directory and restore compressed records to JSON. Version 1.4.0 cannot read cards with an `appearance` field. Restoring JSON leaves that field in place. Open the exported HTML or return to 1.5.0 to view those cards in the original chat.

## Usage

Choose a mode before sending your first message, then ask your question as usual.

| Mode | When to use it | Example |
| --- | --- | --- |
| Standard and other existing modes | Keep your usual tools and permissions. The model can add visuals when the mode allows them. | What trends do you see in these experimental results? |
| Visual Chat (可视化对话) | Everyday questions, planning, decisions, and data comparisons | Which of these three options fits my budget and keeps my commute short? |
| Visual Learning (可视化学习) | Step-by-step explanations, worked examples, predictions, and practice | How can a page fault occur without evicting a page? |

Menus, controls and the default names and descriptions of **Visual Chat** and **Visual Learning** follow the DSH interface. Other interface languages fall back to English. Custom names stay intact. Older DSH versions may show the original names.

Replies and charts normally follow the question. You can request different languages, for example “Explain insertion sort in English with Chinese labels.” Switching the interface preserves previous replies and chart text. Built-in explanations use the language saved on each card, or the interface language for untagged cards.

Click the line chart icon in the message composer to change settings for the **current conversation** (当前会话) or set **global defaults** (全局默认). Changes take effect on your next request.

The button hides when the selected mode's tool permissions or prompt configuration prevent visual responses. Existing cards and saved preferences stay intact. Choosing Off keeps the button available so you can turn visuals back on. Global defaults are also available under **Settings → Visual preferences**. If support for a custom mode is uncertain, the menu shows a notice.

Both PTC and Minimal support visual preferences and answer detail. The model can embed built-in charts directly. When a tool call is needed, PTC calls `tools.visualize` through `run_code`, while Minimal calls `visualize` directly. Preferences leave DSH tool permissions unchanged.

- **Visual preference** (配图偏好) offers Auto, Rich, Minimal, and Off. Depending on the question, the model can use static diagrams, interactive demos, or both, and split them across multiple cards.
- **Answer detail** (回答详尽度) controls how much explanation you get, independently of reasoning effort. Use the DSH model menu to adjust reasoning effort.
- In Visual Chat and Visual Learning, use **Conversation tools** (本会话工具) to adjust web access and read-only file access. DSH permissions still apply.
- Depending on the card, you can play a demo, adjust parameters, copy text, view the card in full screen, or export a PNG or an offline HTML file. **Follow up** (追问) adds details about the current view to your draft so you can review it before sending. Offline HTML preserves the interface language and supported card state at export. Check any inputs and quiz responses before sharing.
- **Reading a figure**. Full screen opens with the entire figure in view at its original aspect ratio. Use the minus and plus buttons, the slider between them, or a trackpad pinch to zoom. Use the wheel to scroll vertically or swipe with two fingers to scroll in any direction. Choose **Fit width** for tall figures. Double-click the figure or choose **Fit all** to see it all again. You can still drag to rotate 3D surfaces.
- **Checking data**. On built-in charts use **More actions → View data** to copy original values, or **Download → CSV** to save all series, including hidden ones. Freehand SVGs have no source table. Layout and missing-data warnings are advisory.
- **Quizzes.** A simple question shows the answer and explanation in the card after you choose. A complex question tells you before you select that your choice will send a grading request to the current chat. For older questions, the request quotes the question and its options. The model explains the result in a new turn, which uses model tokens. Offline HTML sends nothing. Quiz sets show solutions after submission.

## Known limitations

- **Flowcharts.** Two-way decisions branch from the left and right corners of a diamond in vertical charts and from the top and bottom in horizontal charts. In Mermaid flowcharts, branches and joins at ordinary nodes can share a short segment. Count the original connections when calculating the number of edges. Cycles, subgraphs, complex many-to-many connections and individually styled edges keep separate routes.

- **Model output and validation.** The model chooses the visuals and writes the accompanying explanation. The plugin checks some structural and numerical constraints. It can also verify certain totals when they clearly refer to a single demo. Automatic repair runs at most once per turn. Check conclusions yourself when comparing alternatives or using freeform drawings or custom code.
- **Checklists and recursion trees.** A plan supports up to 12 stages and 60 tasks in total. Markdown checkboxes are read-only. Older custom checklists can be restored when their tasks and groups are unambiguous. Built-in recursion trees use the same run as playback. Merge sort gives the left half the extra item. Quicksort uses the last element as pivot. Only some explicit steps in free-form diagrams and prose can be checked.
- **Playback and counts.** The first playback position shows the initial state. Completed operations, visits, and clock cycles start at zero. A failed or blocked attempt can still appear in the history. Sorting demos count passes, partitions, or merges according to the algorithm and show heap construction separately. In a generic trace, the playback index identifies a snapshot. Static excerpts do not automatically number operations.
- **Simulation scope.** Sorting demos support up to 50 numbers, or 12 in a static overview. Static data structure and system simulations show the final state. Long tables may show only the last few rows. Use the interactive version to inspect intermediate steps.
  - Graph traversal visits only nodes reachable from the starting node. For directed graphs, set `directed: true` explicitly. If you omit the flag, the plugin looks for clues in the title.
  - Loading a page into an empty frame counts as a page fault. Only evictions count as replacements. CPU scheduling starts at time zero and includes idle time.
  - The five-stage pipeline assumes in-order, single-issue execution. Write-back (WB) writes before instruction decode (ID) reads in the same cycle. The simulation does not model branch prediction.
- **Data and math.** Proportions are undefined when the total is zero. Function plots use a finite set of samples and can miss very narrow features or rapid oscillations. A zoomed view is still a numerical approximation. Illustrative sketches may contain errors and are not drawn to scale. Do not use them as exact plots or mathematical proofs.
- **Rendering and export.** Screen width, available fonts, and rendering limits can affect complex diagrams. 3D surfaces require WebGL. Custom demos run in a restricted QuickJS environment without direct access to the browser or external resources. PNG exports capture only the current view. Offline HTML exports omit DSH conversation features.

## Data and history

- Interaction progress stays on the current client. Inline progress is scoped to the conversation, message and occurrence. Ambiguous older progress is not restored. Clearing local storage erases progress, and devices do not sync it automatically.
- In Visual Learning, you can turn off adaptive explanations or clear the learning history. The plugin temporarily keeps up to eight recent answers per conversation. They expire after 30 minutes of inactivity or when the plugin restarts. DSH keeps its message history separately.
- Cards created by the tool and their revision history are stored in `$DSH_HOME/dsh-visual-response/`, which defaults to `~/.dsh/dsh-visual-response/`. Deleting a conversation or uninstalling the plugin leaves these records in place. Back up the directory or export the cards as HTML before migrating. Deleting the records can prevent older cards from reloading.

- In Settings → Visual preferences → Figure storage and usage, select **Check usage** or **Refresh usage**. Inline figures cover replies available on the current chat branch. Saved records include figure files and revisions across chats on this host. Progress is local to this client. Inline and progress sizes are estimates. Keep them separate from file sizes. Hover over or focus a question mark for details.
- Select **Scan all chats** to count inline figures across all local chats listed by DSH, including archived chats and replies before context compaction. Replies inherited by forks count once. Independently drawn figures count separately. The estimate uses the UTF-8 size of valid figure source text. The panel reports how many chats were skipped because they were unreadable or required migration. Cancel at any time or leave the panel to stop. **Refresh usage** does not scan history. Choose **Scan again** for new totals.
- **Storage details** lists compression and file diagnostics. Compression applies only to saved records. It is lossless and skips damaged records. Cleanup deletes only temporary figure files older than 24 hours. **If you have compressed figures, select Restore JSON before downgrading.**
- The client retains up to 256 recent progress entries, about 1 MiB in total. Older progress may be evicted. Failed saves show a notice. Saved figures are independent of progress.
- Tested on DSH desktop `0.3.0-rc.4`. Routes rely on the host connection's access controls. Do not expose them directly. Missing permission hooks restrict optional tools or disable their settings.
- Mermaid allows up to 180 countable nodes and 250 edges, 360 combined. Late results are discarded after six seconds. Synchronous browser layout cannot be forcibly interrupted. Answer checks have resource limits. Replies over 16,000 characters or six figures skip automatic resends. Use “Repair this figure” to draft a targeted follow-up.

## Development and testing

Use Node.js 22 or later. See [spec.js](spec.js) for the card format and [test/examples.js](test/examples.js) for examples.

```sh
npm ci
npm test  # Rebuild, run unit tests and install a local tarball offline
npm run test:browser  # Requires Chrome installed locally
node test/range.mjs
node test/everyday.mjs
npm run pack:local
# With the DSH CLI and Chrome installed
npm run test:bundle
npm run test:host
```

## Acknowledgements and references

### Core dependencies and data

Thank you to the maintainers and contributors of these projects.

- [Apache ECharts](https://github.com/apache/echarts) draws data charts, [Mermaid](https://github.com/mermaid-js/mermaid) renders flowcharts and sequence diagrams, and [dagre-d3-es](https://github.com/tbo47/dagre-es) lays out nodes and edges.
- [KaTeX](https://github.com/KaTeX/KaTeX) typesets equations and [Three.js](https://github.com/mrdoob/three.js) renders 3D surfaces. Offline maps use land outlines from the [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 1:110m dataset.
- The plugin runs custom scripts in [QuickJS](https://bellard.org/quickjs/) through [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten), sanitizes HTML and SVG with [DOMPurify](https://github.com/cure53/DOMPurify), and reads preset definitions with [yaml](https://github.com/eemeli/yaml).

### Design references

The following projects informed the design. You can use the plugin without installing them.

- [Zephinel/dsh-intelligent-ui](https://github.com/Zephinel/dsh-intelligent-ui) — Embedding cards in replies and overriding global preferences per conversation.
- [rakutek/dsh-intelligent-ui](https://github.com/rakutek/dsh-intelligent-ui) — Previewing charts as a reply streams in and asking follow-up questions about the current interactive state.
- [yunyv/dsh-intelligent-ui](https://github.com/yunyv/dsh-intelligent-ui) — Updating parts of a card and keeping earlier versions available.
- [omdsh-dev/dsh-genui](https://github.com/omdsh-dev/dsh-genui) — Returning validation errors to the model within the same turn and keeping working components visible when another fails.
- [solstice621/dsh-better-answer-view](https://github.com/solstice621/dsh-better-answer-view) — Copying prose and card text in reading order and correcting layout problems after rendering.
- [Anchorback Motion](https://github.com/Scienmicroit/anchorback-motion) — Full-screen transitions, zoom slider interaction, and digit-by-digit percentage changes.

## License

[MIT License](LICENSE) · The package includes third-party license notices and data sources in `dist/THIRD-PARTY.txt`.
