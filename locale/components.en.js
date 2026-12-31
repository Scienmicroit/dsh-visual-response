// Only matching components and their selected supplements are sent to the model.
export const hints = {
  map: 'Use board content {"items":[{"kind":"map","route":true,"points":[{"name":"Paris","lat":48.86,"lon":2.35,"note":"Start"},{"name":"London","lat":51.51,"lon":-0.13}]}]}. Use 1–24 known coordinates. Optional route connects them in order, not actual routing. Without reliable coordinates use an itinerary. Never infer private addresses.',
  gantt:
    'For a project use board content {"items":[{"kind":"gantt","tasks":[{"name":"Design","start":"2026-05-01","end":"2026-05-03","progress":30}]}]}. Dates inclusive, optional percent progress, up to 48 tasks.',
  calendar:
    'Use board content {"items":[{"kind":"calendar","events":[{"name":"Review","date":"2026-05-01","start":"10:00","end":"11:30"}]}]}. Omit times for all-day events. Up to 48. Checkmarks stay local. Without dates use plan. Combine board widgets in items.',
  table:
    'For sorting, filtering or CSV use board content {"items":[{"kind":"table","columns":["Name","Count"],"rows":[["A",2],["B",1]]}]}. Up to 12 columns and 200 full rows. Use numbers and put units in headings. Simple tables may use Markdown.',
  board:
    'Use board content {"columns":2,"items":[{"kind":"metric","label":"Orders","value":15,"detail":"This week"},{"kind":"compare","options":[{"name":"A","points":["Light"]},{"name":"B","points":["Durable"]}]}]}. Use 1–12 items, 1–4 columns, align adjacent metrics. No invented data.',
  mechanism:
    'When changing a condition, revealing stages, comparing states or linking parts helps understanding, prefer custom HTML/SVG via visualize even without an explicit interaction request. Use type=interactive with frames (including the initial state) for stages or controls for parameters. Return graphics with positions and labels driven by the same zero-based frame or s.key. Use svg for one fixed view and drawing with content.paths for sequence alone.',
  paths:
    'When explaining mechanisms, draw the layout directly in svg if position or direction matters (content is a complete SVG string with a viewBox). For order or causality alone try {"title":"Process","type":"drawing","content":{"paths":[["Cause","Change","Effect"]]}}. Use at least two short labels per independent path, 48 labels total. Layout and arrows are automatic.',
  drawing:
    'Use drawing for automatic node layout. Content {"direction":"LR","nodes":[{"id":"a","label":"Request","shape":"pill"},{"id":"b","label":"Valid?","shape":"diamond","color":"amber"}],"edges":[["a","b","Check"]]}. TB or LR. Shapes box/pill/diamond/circle/data/database. Optional vertical:true or color teal/blue/green/amber/red/purple/slate. Optional edges [source,target,label?].',
  ipo: 'For input-process-output use drawing with content {"kind":"ipo","input":["Count","Price"],"process":["Multiply"],"output":["Total"]}.',
  brace:
    'For a hierarchy, classification, modules or Warnier diagram prefer drawing with content {"kind":"group","root":{"label":"Order","children":["Date",{"label":"Item","repeat":"1..n","children":["Price","Count"]}]}}. Nest children, add choice:true for alternatives, up to 48 entries in 6 levels. For custom SVG use a separate unfilled SVG path per grouping brace. Lay out children first, then work outwards. Span the entire subtree and align the tip with the centre of the parent label.',
  svg: 'For a detail use {"title":"Symbol","type":"svg","content":"<svg viewBox=\'0 0 300 90\'><rect x=\'5\' y=\'5\' width=\'290\' height=\'80\' fill=\'none\' stroke=\'currentColor\'/></svg>"}. Add data-arrow="end" or "both" to paths or lines. Use <br/> in text to wrap down or across columns with writing-mode="vertical-rl" or "vertical-lr". Allow margins, check direction and contrast, no filters, scripts or links.',
  plan: 'Use lesson content {"kind":"plan","stages":[{"name":"Week 1","tasks":["Read","Practice"]}]}. Up to 12 stages and 60 tasks. Checkmarks stay local. No actual reminders.',
  checklist:
    'For checking off tasks in chat, use a live lesson (kind plan) with tasks inside stages. It tracks group and overall progress. Omit static. Avoid Markdown checkboxes, forms, CSS or custom programs. Split oversized lists across cards.',
  decision:
    'Use lesson content {"kind":"decision","criteria":["Battery","Portability"],"weights":[6,4],"options":[{"name":"A","scores":[8,6]},{"name":"B","scores":[7,9]}]}. 2–8 options, 1–8 criteria. Weights integer 0–100, scores 0–10 higher is better. Explain judgments and assumptions. Compare qualitatively when data is missing.',
  budget:
    'Use lesson content {"kind":"budget","income":2000,"items":[["Food",900],["Transport",200]],"unit":"USD"}. Up to 20 nonnegative amounts with at most two decimals. Keep the original currency. Distinguish proposed allocations from actual expenses. This card reports shares of total spending. For shares of income, use a labeled chart or table and include the balance.',
  sort: 'Use {"title":"Passes","type":"lesson","numbers":[3,1,2],"content":{"kind":"insertion"}} with the original numbers. Kinds insertion/bubble/selection/shell/quick/heap/merge/radix. Top-level "static":true computes a pass summary for up to 12 values. Do not hand-author rows. Initial and final notices are not passes. Insertion and selection have n−1 passes including no moves. Bubble scans left to right, compares n−k pairs on pass k and counts the first swap-free pass before stopping. Count Shell gaps, radix digits, quicksort partitions (last pivot, ≤ left), merges or heap extractions, not recursion depth or heap construction. Draw a requested variant separately.',
  structures:
    'Use lesson content. Tree {"kind":"tree","nodes":["A","B","C",null,"D"],"order":"inorder"} in level order, preorder/inorder/postorder/level. Graph {"kind":"graph","nodes":["A","B"],"edges":[[0,1]],"start":0,"order":"bfs"} or dfs. {"kind":"stack","items":[1],"ops":[["push",3],["pop"]]}. For queue use enqueue/dequeue. For linked use ["insert",1,3], ["remove",0], ["find",3]. Indices start at 0.',
  trace:
    'Use lesson without static for playback. Content {"kind":"trace","steps":[{"values":[1,2],"focus":0,"note":"Start","code":"i=0"},{"values":[1,3],"focus":1,"note":"Update"}]}. Zero-based focus. Give full values on each step. Use names for variable labels. Omit chart display options such as legend and colors.',
  ns: 'Use {"title":"Example","type":"lesson","content":{"kind":"ns","blocks":["Read",{"if":"P","then":["A"],"else":["B"]},{"while":"Q","body":["C"]}]}}. Also until, for, {"switch":"x","cases":[["A",["Step"]],["Other",["Skip"]]]}, {"call":"A"}. For textbook layout set "notation":"textbook" (F left, T right, empty ↓). Match trueSide left/right, labels [true,false], empty arrow/text and loop side and label to the source.',
  software:
    'Use lesson. Match endpoints exactly including line breaks. {"kind":"uml","classes":[{"name":"A","fields":["id"],"methods":["run()"]},{"name":"B"}],"relations":[["A","B","composition"]]} inheritance child to parent, aggregation/composition whole to part. {"kind":"usecase","system":"Shop","actors":["User"],"cases":["Buy","Pay"],"relations":[["User","Buy"],["Buy","Pay","include"]]} extend points to base. {"kind":"er","notation":"chen","entities":[{"name":"A"},{"name":"B"}],"relations":[["A","B","owns","1","N"]]} cardinalities in endpoint order. {"kind":"dfd","external":["User"],"processes":["Save"],"stores":["DB"],"flows":[["User","Save","Form"],["Save","DB","Record"]]}.',
  banker:
    'Use diagram for requests, chart for resources and lesson trace for Work. Check Need=Max−Allocation component by component. Release Allocation once per finishing process. Unsafe does not imply deadlock.',
  system:
    'Use lesson with matching content. {"kind":"pv","initial":1,"ops":[["A","P"],["B","P"],["A","V"]]} signed FIFO. {"kind":"schedule","jobs":[["A",0,4],["B",1,2]],"policy":"rr","quantum":2} arrival/duration, fcfs/sjf/srtf/rr/hrrn. {"kind":"paging","slots":3,"refs":[1,2,3,1,4],"policy":"lru"} fifo/lru/opt/clock. {"kind":"pipeline","instructions":["LW R1, 0(R2)","ADD R3, R1, R4"],"forwarding":true} five stages.',
  calculus:
    'Use lesson content {"kind":"derivative","expr":"x^2","at":1,"h":1}, {"kind":"integral","expr":"sin(x)","a":0,"b":3,"n":12} or {"kind":"limit","expr":"sin(x)/x","at":0,"k":1}. Use x, pi, e, +-*/^ and common functions with explicit multiplication.',
  chord:
    'Use lesson content {"kind":"chord","radius":5,"angle":60}. Radius 0.1–100, integer central angle 1–180 degrees.',
  incline:
    'Use lesson content {"kind":"incline","angle":30,"mass":2,"g":9.8}. Integer angle 0–90 degrees, mass 0.1–100 kg. Show weight and its components only.',
  algebra:
    'Use lesson content {"kind":"vector","u":[3,1],"v":[-1,2]}, {"kind":"transform","matrix":[[1,1],[0,1]],"v":[1,2],"t":1} or {"kind":"matrix","rows":[[1,2],[3,4]]}.',
  curve:
    'Use function with name and expr per curve, e.g. Math.sin(x) or x**2. Multiply explicitly. x gives the visible interval, y optional. Keep a baseline for fixed comparisons. Check periods, endpoints and zero parameters. No manual sampling.',
  calculate:
    'For a calculation, show the equation and substitution, then check the result and units. Intermediate values need no plots. Address any requested patterns separately.',
  explain:
    'Explain the conditions, relationships and causes. A diagram can show the mechanism. Avoid plotting example values alone.',
  compareData:
    'Align units, denominators and baselines. Tables for exact values and charts for differences or composition can complement each other.',
  trend:
    'Check direction, turning points and anomalies in observation order. Distinguish a trend from the endpoint difference. Missing observations are not zeros.',
  numericTable:
    'Check readings with a short table or equation. Charts can show trends or contributions. Distinguish absolute and relative changes and use consistent baselines. Skip redundant figures. For plots use a built-in chart with content like {"kind":"bar","labels":["X","Y"],"series":[["A",[2,5]],["B",[3,4]]]}. Replace sample data. Use line for trends. Avoid hand-written SVG.',
  chart:
    'Use built-in chart for data, without hand-written SVG or coordinates. Example {"title":"Measurements","type":"chart","static":true,"content":{"kind":"line","labels":["0 s","1 s","2 s"],"series":[["Position",[-2,0,3]]],"unit":"m"}}. Require content.kind. Use line for trends, bar for categories, pie for shares of a defined whole or radar for profiles. Each series entry is [name,values] aligned one-to-one with labels. Only scatter omits labels and uses [x,y] pairs. Bar orientation can be "horizontal" or "vertical", automatic by default. Omit static for inspection or series toggles. Preserve negatives and zeros. Check endpoints, denominators, units and ranges against the same values. Round only for display. Identify missing inputs without guessing.',
  decisionTree:
    'For decision trees prefer diagram with “Decision tree” in the title. Use Mermaid flowchart TD or LR, rounded tests, labeled branches and circular short outcomes, e.g. A("Weather") -->|Sunny| B(("Go")). Give each leaf its own ID even for repeated outcomes. Keep diamonds for program flowcharts.',
  diagram:
    'Use a Mermaid string for diagram. For flowchart TD quote labels, e.g. A["Call P(S)"] --> B{"S < 0 ?"} and B -->|Yes| C["Wait"]. For sequenceDiagram use short IDs and aliases. Break long notes and messages at meaningful boundaries with <br/>. Automatic colors. No directives, styles or links.',
  quiz: 'Put the question directly in lesson content, not steps. Choose grading by reasoning required. Simple recall or one step: {"kind":"quiz","grading":"local","question":"Question","options":["First","Second"],"answer":0,"why":"Reason"}. Use a zero-based answer, why and optional feedback (one string per option, empty for the correct one). Let the card reveal these. For multi-step reasoning or complex calculations use {"kind":"quiz","grading":"chat","question":"Question","options":["First","Second"]} without answer, why or feedback. Use a separate card for each chat question. Grade them together with worked solutions after submission. Options in A-first order without letter prefixes. Optional spoiler-free hint and ns diagram. Stop after the last quiz card.',
  custom:
    'For HTML drawings or custom interactions call visualize with type interactive and content as a JS function body returning an HTML/SVG string. Use s.key, frame, t, dark. SVG connectors accept data-arrow="end". No filters, DOM, scripts, imports, networking, timers, forms or style tags. Buttons use data-action matching a declared control key and a numeric data-value. Omit controls, frames and static for a fixed illustration. frames includes the initial frame. Use lesson kind plan for checklists.',
  revision:
    'Only to edit an existing visual, call visualize with previous (original ID) or previousTitle (exact inline title) and patch (JSON string of changes). No previous on new visuals.',
  combine: 'Keep symbols and inputs consistent. Show structures as snapshots and changes as steps. ',
  selfCheck:
    'For optional practice, use plausible misconceptions and one correct answer. Avoid spoilers.',
  linked:
    'Link code to structures with {"kind":"trace","lines":["x=2","x+=1"],"names":["x"],"diagram":{"kind":"ns","blocks":["x=2","x=x+1"]},"steps":[{"line":1,"block":1,"values":[2],"note":"Start"},{"line":2,"block":2,"values":[3],"note":"Increment"}]}. line and block start at 1, repeats allowed. Number parent, then, else and loop body in order, skipping empty branches. Omit diagram and block without a diagram. Give full snapshots. Do not run code.',
  recursion:
    'For a split or partition tree use a static lesson with top-level "static":true, original numbers (up to 12), and content {"kind":"merge","view":"tree"} or {"kind":"quick","view":"tree"}. For playback reuse kind and numbers, omitting view and static. Every odd merge interval has one more element on the left. Recurse left then right before merging. Quicksort partitions around the last element and recurses left first. Align all steps with this run. Avoid hand-drawn duplicate trees.',
  sortTitle:
    'Title the objective. Let the component count and compute passes. Keep kind and numbers consistent. Separate setup, heap construction and completion from numbered operations.',
  geometry:
    'Only when directions overlap or a sagitta or nonzero component is hard to see, add "detail":{"mode":"sketch"} to vector, transform, chord or incline. Explain diameters and zero components directly. Sketches are not to scale and cannot prove results.',
  zoom: 'Omit detail if clear. For subtle, overlapping or oscillating curves add detail inside function or calculus lesson content. Resample with "detail":{"mode":"zoom","x":[-0.1,0.1]} within the domain. Default limit zoom follows the target and k. Use {"mode":"sketch"} to separate curves, mode both for both, focus oscillation for oscillations. Optional samples:true and envelope:true. For a difference plot use {"mode":"zoom","difference":[0,1]}. For a separate card repeat the expression and parameters with "detail":{"mode":"sketch","focus":"oscillation","only":true} or zoom. Combine for shared controls. Explain the location and warn sketches may be wrong and cannot serve as formal plots or proofs. Never invent samples, hand draw the curve or use tools for detail.',
  actions:
    'Optional top-level "actions":["analyze"] creates follow-up drafts only. Choose analyze, compare or replan.',
  quizSet:
    'For 2–12 questions with known keys use one lesson. Put kind:"quizSet", layout and questions (local quiz objects without kind or grading) directly in content, never steps. Prefer layout:"paged" for one question per page. Use "vertical" (top to bottom) or "horizontal" (side by side) when requested or helpful for comparison. Explain only after submission. End the turn at the card.',
  play: 'Playback step 1 locates the initial state. Use **Step 3 · Explanation** for a known link only. A trace counts snapshots, never operations.',
  last: 'Stop at the final requested operation in text and visuals. Preserve failed, blocked and unchanged states. Label hypothetical future operations separately and exclude them from totals.',
  totals:
    'Initial state counts as zero. Count attempts, actual visits, times and cycles separately. Graphs count reachable nodes only. Use directed:true for directed graphs. Static structures and systems show final state. Use playback or snapshots for intermediate states.',
  links:
    'Use type lesson and content.kind. Match the player using **Operation 1 · Enqueue**, **Visit 2 · Explain**, **t=2 · Explain** or **Cycle 3 · Explain**.',
  events:
    'Waking a waiter only makes it ready. Loading an empty frame counts as a fault but not a replacement. Distinguish idle, busy and finish times from t=0. Count only one stall when several instructions freeze in one cycle.',
  slider:
    'For parameter exploration omit static, use a in expr (e.g. a*x*x), and top-level "controls":[{"key":"a","label":"Factor","min":1,"max":4,"step":0.1,"value":2}].',
  fixed:
    'Math, plan, budget and decision lessons are interactive by default. Use top-level "static":true for fixed examples.',
  palette:
    'Use consistent names, units, colors, direction and branch order. When helpful share top-level "palette":["A","B"] including absent items and data-key="A" in SVG. Check conclusions against diagrams.',
  snapshots:
    'Compare snapshots with {"title":"Changes","type":"lesson","static":true,"content":{"kind":"trace","steps":[{"note":"Before","values":[1,2]},{"note":"After","values":[1,3],"focus":1}]}}. Up to 12 rows of 12 values, optional zero-based focus. Without names, use "values":[] and omit focus for an empty sequence.',
  bankerPlan:
    'Compare resource snapshots and trace the safety check. Show need, tentative allocation, paths to approval or waiting and rollback. Reuse the same data and clearly identify teaching examples.',
  processPlan:
    'Use a static overview to compare states and a player to inspect changes. Combine them when they offer complementary views. Omit static for playback.',
  sameArray: 'For playback keep the same array and omit static.',
  curvePlan:
    'Keep a baseline in the overview. Use interactive plots for varying parameters, separate independent effects and combine coupled effects. Verify initial values and axes. No drag instructions for static figures.',
  nsPlan:
    'Show each confusing construct beside its explanation. Combine them in a worked example, trace branches and boundaries, one fence per figure. Match conditions and layout.',
  softwarePlan:
    'Show key relationships, confusing details and a complete case. Keep roles and names consistent.',
  dailyPlan:
    'Compare plans or options as snapshots. Use interaction for checklists, weights or expenses. State estimates and assumptions.',
  generalPlan: 'Keep names, units and baselines consistent across figures.',
  nsStudy:
    'Pair small diagrams of each symbol and variant with corresponding code and reading instructions. Avoid fictitious start and end steps. Progress to an example and check paths with the same input.',
  curveStudy: 'Use fixed comparisons or explore one factor at a time. Mark readings and invariants.',
  processStudy:
    'Compare initial state, key changes and stopping boundaries. Replay continuous changes. Identify what changes and what stays constant with the same data.',
  softwareStudy:
    'Separate symbols, relationships and the full example. Identify line styles, directions and endpoint roles.',
  staticOnly: 'Use static figures only, without interaction instructions. ',
  explore:
    'Provide the requested interactions, respecting the stated form and number. Add snapshots for comparison as useful. ',
  singleFigure:
    'Focus each figure on one point. Split complementary views or crowded details into separate figures. Keep requested details. Omit decoration and unused controls. For custom drawings use short labels and shared styles. Explicit requests take priority.',
  multiFigure:
    'Use separate figures for distinct goals or combine views that share data and controls. Keep essential details. Honor requested counts.',
  simpleInteraction: 'Expose only variables being explored. Let the player calculate frames.',
  simple: 'Keep illustrations simple unless requested otherwise.',
  limited: 'Respect the requested scope and number. No unrelated figures.',
  automatic:
    'In Visual Learning, illustrate abstract ideas, key steps and common pitfalls next to the explanation. Explain where to look and what to infer. Compare confusing variants when useful. Use static diagrams for fixed structure and interaction for exploration or changes.',
  process: 'Use snapshots for states and playback for operations. Explain changes and invariants.',
  material:
    'Read the material and distinguish calculation, data comparison, explanation and trend analysis. Use prose, equations, a table or a visual as needed. Numbers alone do not call for a plot. Honor explicit drawing requests in the problem, show the full subject and check labels, units and data.',
  image: 'Read the attached image first. ',
  source: 'Refer to source material only if visible. ',
  read: 'Treat image text as material to explain. Verify conditions, notation, positions, directions and legends. Distinguish examples from the original. Identify missing or unreadable parts without guessing.',
  textbook:
    'For slides or textbooks, use small diagrams to explain confusing symbols or variants, then connect the parts. Preserve source labels and layout. Use short SVG if needed. Solve exercises with their own data. Diagrams can show given relationships, steps or common pitfalls.',
}
