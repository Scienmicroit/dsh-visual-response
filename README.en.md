# DSH Visual Response

[简体中文](./README.md) · **English**

DSH Visual Response adds static diagrams, interactive demos, and equations to replies in DeepSeek Harness (DSH). It uses the model already selected for the conversation, so you don't need another API key. The model can include visuals directly in a reply or call the `visualize` tool to customize an interaction or revise an existing card.

## Installation

Open **Plugins** (插件) in DSH and add [dsh-visual-response](https://www.npmjs.com/package/dsh-visual-response) from npm. Enable the plugin, reload DSH, and start a new conversation. Installation adds **Visual Chat** and **Visual Learning** while keeping your current default mode.

To install from the command line, launch DSH once to initialize it, then quit the desktop app. Run one of the following commands. The first installs the public npm release. For a local build, replace the example path in the second command with the path to your package.

```sh
dsh plugin --profile desktop add dsh-visual-response
dsh plugin --profile desktop add /absolute/path/dsh-visual-response-1.2.1.tgz
```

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

## Known limitations

- **Model output and validation.** The model chooses the visuals and writes the accompanying explanation. The plugin checks some structural and numerical constraints. It can also verify certain totals when they clearly refer to a single demo. Automatic repair runs at most once per turn. Check conclusions yourself when comparing alternatives or using freeform drawings or custom code.
- **Playback and counts.** The first playback position shows the initial state. Completed operations, visits, and clock cycles start at zero. A failed or blocked attempt can still appear in the history. Sorting demos count passes, partitions, or merges according to the algorithm and show heap construction separately. In a generic trace, the playback index identifies a snapshot. Static excerpts do not automatically number operations.
- **Simulation scope.** Sorting demos support up to 50 numbers, or 12 in a static overview. Static data structure and system simulations show the final state. Long tables may show only the last few rows. Use the interactive version to inspect intermediate steps.
  - Graph traversal visits only nodes reachable from the starting node. For directed graphs, set `directed: true` explicitly. If you omit the flag, the plugin looks for clues in the title.
  - Loading a page into an empty frame counts as a page fault. Only evictions count as replacements. CPU scheduling starts at time zero and includes idle time.
  - The five-stage pipeline assumes in-order, single-issue execution. Write-back (WB) writes before instruction decode (ID) reads in the same cycle. The simulation does not model branch prediction.
- **Data and math.** Proportions are undefined when the total is zero. Function plots use a finite set of samples and can miss very narrow features or rapid oscillations. A zoomed view is still a numerical approximation. Illustrative sketches may contain errors and are not drawn to scale. Do not use them as exact plots or mathematical proofs.
- **Rendering and export.** Screen width, available fonts, and rendering limits can affect complex diagrams. 3D surfaces require WebGL. Custom demos run in a restricted QuickJS environment without direct access to the browser or external resources. PNG exports capture only the current view. Offline HTML exports omit DSH conversation features.

## Data and history

- Interaction progress stays on the current client. Identical inline visuals in the same conversation may share progress. Clearing local storage erases progress, and devices do not sync it automatically.
- In Visual Learning, you can turn off adaptive explanations or clear the learning history. The plugin temporarily keeps up to eight recent answers per conversation. They expire after 30 minutes of inactivity or when the plugin restarts. DSH keeps its message history separately.
- Cards created by the tool and their revision history are stored in `$DSH_HOME/dsh-visual-response/`, which defaults to `~/.dsh/dsh-visual-response/`. Deleting a conversation or uninstalling the plugin leaves these records in place. Back up the directory or export the cards as HTML before migrating. Deleting the records can prevent older cards from reloading.

## Development and testing

Use Node.js 22 or later. See [spec.js](spec.js) for the card format and [test/examples.js](test/examples.js) for examples.

```sh
npm ci
npm run build
npm test
npm run test:browser  # Requires Chrome installed locally
node test/range.mjs
node test/everyday.mjs
mkdir -p outputs
npm pack --pack-destination outputs
```

[MIT License](LICENSE) · Third-party license notices are included in `dist/THIRD-PARTY.txt` in the package.
