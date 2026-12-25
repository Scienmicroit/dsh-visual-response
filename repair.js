import { setImmediate as yieldTurn } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { parseInline } from './ui/inline.js'
import { diagnosis } from './ui/diagnostics.js'
import { isId } from './spec.js'
import { sortConflict, stepConflict } from './sorting.js'
import { figureFacts, runConflict } from './run-counts.js'
import { factConflict } from './consistency.js'
import { missingPlot } from './engine/plot-check.js'

// Ignore examples inside other Markdown fences, quoted transcripts and reasoning.
function answerParts(text, completeOnly = false) {
  const out = [],
    prose = [],
    stepText = []
  let open,
    markup = false
  for (const line of text.split(/\r?\n/)) {
    if (open) {
      const end = line.match(/^ {0,3}(`+|~+)[ \t]*$/)?.[1]
      if (end && end[0] === open.mark[0] && end.length >= open.mark.length) {
        if (open.lines) out.push(open.lines.join('\n').trim())
        if (open.markup && open.svg && open.closed) markup = true
        open = undefined
      } else if (open.markup) {
        if (/^\s*<(?:svg|html|canvas|div)\b/i.test(line)) open.svg = true
        if (/<\/(?:svg|html|canvas|div)>\s*$/i.test(line)) open.closed = true
      } else open.lines?.push(line)
    } else {
      const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
      if (match)
        open = {
          mark: match[1],
          markup: /^(?:svg|html|xml|)$/i.test(match[2].trim()),
          lines: /^dsh-vis(?:ual)?$/.test(match[2].trim()) ? [] : undefined,
        }
      else if (!/^\s*(?:>|\|)|^(?: {4}|\t)/.test(line)) {
        prose.push(line.replace(/\x60[^\x60]*\x60/g, ''))
        stepText.push(
          line.replace(/\x60([^\x60]*)\x60/g, (_, value) =>
            /^\[[\d\s.,，、+eE-]+\]$/.test(value) ? value : '',
          ),
        )
      }
    }
  }
  if (!completeOnly && open?.lines) out.push(open.lines.join('\n').trim())
  return {
    markup,
    incomplete: !!open,
    blocks: out,
    prose: prose.join('\n'),
    stepText: stepText.join('\n'),
  }
}

export function visualBlocks(text, completeOnly = false) {
  return answerParts(text, completeOnly).blocks
}

// Parse only. Never run a renderer, JS program or expression in the host.
// A worker isolates the parser's mutable configuration, memory and time.
export async function checkDiagrams(sources, signal, diagnostic) {
  if (!sources.length || signal?.aborted) return []
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./mermaid-check.js', import.meta.url), {
      workerData: sources,
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 96 },
    })
    let done = false
    const stop = () => finish([])
    const timer = setTimeout(() => {
      diagnostic?.('syntax-timeout')
      stop()
    }, 900)
    function finish(result) {
      if (done) return
      done = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', stop)
      worker.terminate().catch(() => {})
      resolve(result)
    }
    signal?.addEventListener('abort', stop, { once: true })
    worker.once('message', finish)
    worker.once('error', () => {
      diagnostic?.('syntax-worker')
      stop()
    })
    worker.once('exit', stop)
  })
}

export async function problems(text, signal, english = false, scene, lookup, diagnostic, onCorrection) {
  const say = (zh, en) => (english ? en : zh)
  // The audit budget is independent of the much smaller resend budget.
  if (signal?.aborted || (!text.includes('dsh-vis') && !scene?.checklist)) return []
  if (text.length > 1048576) {
    diagnostic?.('audit-size')
    return []
  }
  const errors = [],
    diagrams = [],
    indices = []
  const reportPlot = (index) =>
    errors.push(
      index +
        say(
          ' 数值图疑似只有文字或辅助线，缺少数据。按原题补全数据系列，按序变化优先用 chart 的 line，标签与读数一一对应。数据不足时移除空图并说明缺项，勿编造',
          ' This plot appears to contain only labels or guides. Plot the actual data, preferably a line chart with one value per label for ordered observations. If inputs are missing, omit the empty plot and identify the missing inputs. Do not guess',
        ),
    )
  const { blocks, prose, stepText, incomplete } = answerParts(text)
  const figures = [],
    lessons = [],
    drawings = []
  let liveTasks = false,
    staticTasks = false
  const seen = new Map()
  const deadline = performance.now() + 1500
  for (const [i, raw] of blocks.entries()) {
    if (i && i % 16 === 0) await yieldTurn()
    if (signal?.aborted) return []
    if (i >= 512 || performance.now() > deadline) {
      diagnostic?.('audit-budget')
      break
    }
    const index = say('第' + (i + 1) + '幅', 'Figure ' + (i + 1))
    if (isId(raw)) {
      if (!lookup) continue
      if (!seen.has(raw)) {
        let timer
        try {
          const found = await Promise.race([
            lookup(raw),
            new Promise((_, reject) => {
              timer = setTimeout(
                () => reject(Error()),
                Math.min(250, Math.max(1, deadline - performance.now())),
              )
            }),
          ])
          seen.set(raw, !!found)
          if (missingPlot(found?.spec, { automatic: true })) reportPlot(index)
        } catch (e) {
          if (e.code === 'ENOENT') seen.set(raw, false)
          else {
            diagnostic?.('audit-record')
            seen.set(raw, null)
          }
        } finally {
          clearTimeout(timer)
        }
      }
      if (seen.get(raw) === false)
        errors.push(
          index +
            say(
              ' 引用不存在，请依据原始数据重画该图，勿编造编号',
              ' Reference missing. Redraw from the original data without inventing IDs',
            ),
        )
      continue
    }
    try {
      const spec = parseInline(raw)
      figures.push(spec)
      if (spec.type === 'diagram' || spec.type === 'drawing') drawings.push(spec)
      if (spec.type === 'lesson') {
        lessons.push(spec)
        if (JSON.parse(spec.content).kind === 'plan') {
          if (spec.static) staticTasks = true
          else liveTasks = true
        }
      }
      if (
        !spec.static &&
        spec.type === 'board' &&
        JSON.parse(spec.content).items?.some((item) => item.kind === 'calendar')
      )
        liveTasks = true
      if (spec.type === 'diagram' && /^\s*(?:sequenceDiagram|flowchart|graph)\b/.test(spec.content)) {
        diagrams.push(spec.content)
        indices.push(index)
      }
      if (
        spec.type === 'svg' &&
        !/<(?:path|rect|circle|ellipse|line|polyline|polygon|text)\b/i.test(spec.content)
      )
        errors.push(index + say(' SVG 缺少图元', ' SVG is missing graphic elements'))
      else if (missingPlot(spec, { automatic: true })) reportPlot(index)
    } catch (e) {
      // No interpolated source, exception snippets or tool arguments in notices.
      const hint = diagnosis(e, english, true)
      errors.push(index + ' ' + hint)
    }
  }
  const bad = []
  for (let start = 0; start < diagrams.length; start += 16) {
    if (signal?.aborted) return []
    if (performance.now() > deadline) {
      diagnostic?.('audit-budget')
      break
    }
    const hits = await checkDiagrams(diagrams.slice(start, start + 16), signal, diagnostic).catch(
      () => [],
    )
    for (const n of hits) bad.push(start + n)
  }
  for (const i of bad)
    errors.push(
      indices[i] +
        say(
          ' 检查 Mermaid 语法、括号和连线，流程图可改用 drawing',
          ' Check Mermaid syntax, brackets and edges. Consider drawing for flowcharts',
        ),
    )
  if (
    !signal?.aborted &&
    !errors.length &&
    blocks.length <= 512 &&
    text.length <= 64000 &&
    !blocks.some(isId)
  ) {
    if (scene?.checklist && !liveTasks && (staticTasks || /^ {0,3}[-+*] +\[[ xX]\] +\S/m.test(prose))) {
      errors.push(
        say(
          '这份清单无法交互。把待办改为内联 lesson，content 为 {"kind":"plan","stages":[{"name":"阶段","tasks":["事项"]}]}，省略 static，保留任务和分组',
          'This checklist is read-only. Put tasks in an inline lesson with content {"kind":"plan","stages":[{"name":"Phase","tasks":["Task"]}]}. Preserve the tasks and groups. Omit static',
        ),
      )
    }
    const mismatch = stepConflict(stepText, lessons, drawings, english, scene, onCorrection)
    if (mismatch) return [mismatch]
    const records =
      !incomplete &&
      text.length <= 16000 &&
      blocks.length <= 6 &&
      !figures.some((f) => f.description?.includes('VR-201'))
        ? figures.map(figureFacts)
        : []
    const conflict =
      sortConflict(prose, lessons) ||
      (blocks.length === 1 && lessons.length === 1 && runConflict(prose, lessons[0], records[0]))
    if (conflict)
      errors.push(
        say(
          conflict,
          'Check totals against the supplied operations. Exclude the initial state and count actual events.',
        ),
      )
    if (!errors.length) {
      const fact = factConflict(prose, records, english)
      if (fact) {
        errors.push(fact)
        onCorrection?.()
      }
    }
  }
  return errors
}

const plugin = 'dsh-visual-response'
function missedFigure(text, scene, calls, results) {
  if (scene.sourceRequest || scene.gradingReply || scene.plain || text.length > 16000) return false
  const { blocks, prose, markup, incomplete } = answerParts(text)
  if (
    blocks.length ||
    incomplete ||
    /无法|不能绘|失败|缺少|没有足够|权限|未能|不能生成|不足以|\b(?:unable|cannot|can't|failed|missing|insufficient|denied)\b/i.test(
      prose,
    )
  )
    return false
  // Never retry a host refusal or infer failure from a folded successful call.
  if (calls.length) {
    if (!calls.every((c) => c.name === 'visualize' && c.id)) return false
    return calls.every((c) => {
      const result = results.get(c.id)
      return (
        result?.isError && result.content?.some((b) => b.type === 'text' && /\bVR-1\d\d\b/.test(b.text))
      )
    })
  }
  if (
    scene.requestedFigure &&
    (markup || /^\s*<(svg|html|canvas)\b[^>]*>[\s\S]*<\/\1>\s*$/i.test(prose))
  )
    return true
  const end =
    prose
      .trim()
      .split(/[\n。！？!?]/)
      .filter((s) => s.trim())
      .at(-1)
      ?.trim() || ''
  if (
    markup ||
    end.length > 100 ||
    /[?？]\s*$/.test(prose) ||
    /如果|可以|要不要|是否|需要|愿意|\b(?:if|could|would|can|want)\b/i.test(end)
  )
    return false
  if (
    scene.requestedFigure &&
    /^(?:(?:如下图所示|见下图|图示如下|下面是.{0,32}图)|(?:here is|here's|below is) (?:the |a )?(?:diagram|graph|plot|chart))[：:…]*$/i.test(
      end,
    )
  )
    return true
  return /^(?:下面|接下来|现在|我|让我)(?:我|来|会|先|将|再|给你|为你|帮你|直接|现在|就)*(?:画|绘制|生成|展示|做)[^，；,.]{0,44}(?:图|图表|卡片|交互演示|可视化|动画)[：:…]*$|^(?:let me|i(?:'ll|’ll| will)) (?:now )?(?:draw|plot|render|visuali[sz]e|create|show) [^.,]{0,50}\b(?:diagram|graph|plot|chart|visualization|card|simulation)[.:…]*$/i.test(
    end,
  )
}

function lastAnswer(session, turn, scene) {
  const nodes = session.surface?.nodes
  let response,
    delivered = false
  const calls = [],
    results = new Map()
  for (let i = (nodes?.length || 0) - 1; i >= 0; i--) {
    const ev = session.eventAt(nodes[i])
    if (ev?.type === 'turn/start') break
    if (ev?.type === 'user/message') {
      const source = ev.data?.source
      if (source?.kind === plugin || source?.kind === 'plugin:' + plugin || source?.plugin === plugin)
        return
      if (source?.kind === 'user') break
    }
    if (ev?.type === 'tool/result' && ev.data?.turn === turn) {
      const m = ev.data.message
      if (m?.toolCallId) results.set(m.toolCallId, m)
    }
    if (ev?.type !== 'assistant/message') continue
    if (ev.data.turn !== turn) break
    const { message, interrupted } = ev.data
    if (response !== undefined) {
      for (const part of message?.content || []) {
        if (part.type === 'tool-call') calls.push(part)
        if (part.type === 'text' && /dsh-vis/.test(part.text)) delivered = true
      }
      continue
    }
    if (
      interrupted ||
      ev.data.stream?.at(-1)?.chunk?.reason?.kind === 'max-tokens' ||
      !Array.isArray(message?.content) ||
      message.content.some((c) => c.type === 'tool-call')
    )
      return
    response = message.content
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('')
  }
  if (response === undefined) return
  return { text: response, missed: !delivered && missedFigure(response, scene, calls, results) }
}
export function registerRepair(ctx, active, current, lookup, diagnostic) {
  const attempted = new WeakMap()
  ctx.on?.(
    'agent/turn-stopping',
    async ({ agent, turn, signal }) => {
      try {
        const session = agent?.session
        const eligible = () =>
          session &&
          Number.isSafeInteger(turn) &&
          !signal?.aborted &&
          !session.header?.parentSession &&
          session.header?.origin !== 'subagent' &&
          !(session.header?.delegationDepth > 0) &&
          !agent.inbox?.nextStep?.length &&
          attempted.get(session) !== turn &&
          current(agent)?.turn === turn &&
          !current(agent).plain &&
          active(agent)
        if (!eligible()) return
        const scene = current(agent)
        const answer = lastAnswer(session, turn, scene)
        if (!answer) return
        const { text, missed } = answer
        const english = scene.english
        let correction = false
        const errors = await problems(
          text,
          signal,
          english,
          scene,
          lookup && ((id) => lookup(id, session.id)),
          diagnostic,
          () => {
            correction = true
          },
        )
        if (missed && !errors.length)
          errors.push(
            english
              ? 'No usable figure was delivered. Include a complete built-in JSON figure in a dsh-visual fence in the reply. If data is insufficient explain the gap without guessing'
              : '尚未交付可用图卡。请直接在正文的 dsh-visual 围栏中给出完整内置图卡 JSON。资料不足则说明缺项，禁止编造',
          )
        if (!errors.length || !eligible() || lastAnswer(session, turn, scene)?.text !== text) return
        const blocks = visualBlocks(text, true)
        if (text.length > 16000 || blocks.length > 6 || errors.length > 3) {
          diagnostic?.('repair-local')
          return
        }
        // Only a parse failure has a unique replaceable slot. Count mismatches,
        // missing figures and semantic errors can also require changes to prose.
        const single =
          errors.length === 1 &&
          blocks.some((raw) => {
            if (!raw.startsWith('{')) return false
            try {
              parseInline(raw)
              return false
            } catch {
              return true
            }
          })
        attempted.set(session, turn)
        const source = {
          form: 'notice',
          summary: correction
            ? english
              ? 'Checking figure values'
              : '核对图卡数据'
            : english
              ? 'Correcting an invalid visual'
              : '图形校验未通过，正在修正',
          ...(session.header?.version >= 4 ? { kind: 'plugin:' + plugin } : { kind: 'plugin', plugin }),
        }
        if (typeof agent.steer !== 'function') return
        await agent.steer({
          id: randomUUID(),
          role: 'user',
          source,
          content: [
            {
              type: 'text',
              text: correction
                ? english
                  ? 'Check the original inputs. For the initial card, ' +
                    errors[0] +
                    '. Append one sentence starting with “Correction:” identifying and correcting the conflicting claim. If the inputs differ, flag that difference. No full reply, figures or tools.'
                  : '请对照原题。图卡按初始数据复算为「' +
                    errors[0] +
                    '」。只补充一句以“更正：”开头的说明，指出并纠正冲突的表述。若图卡输入与原题不同，指出输入差异。不要重发全文、重画或调用工具。'
                : single
                  ? english
                    ? 'Visual validation failed. ' +
                      errors[0] +
                      '. Return only the corrected dsh-visual fence for that figure, using the original data. No prose, other figures or tools.'
                    : '图形校验未通过。' +
                      errors[0] +
                      '。仅返回该图修正后的一个完整 dsh-visual 围栏，沿用原题数据，不重复正文或其他图，不调用工具。'
                  : english
                    ? 'Visual validation failed. ' +
                      errors.join('. ') +
                      '. Resend the complete final answer, correcting only the failed explanations or dsh-visual fences. Preserve inputs, correct diagrams and prose. No tools or discussion of repairs.'
                    : '图形校验未通过。' +
                      errors.join('。') +
                      '。请完整重发当前最终回答，只修正出错的讲解或 dsh-visual 围栏，保留原题数据、正确的讲解和图。不要调用工具或解释修复过程。',
            },
          ],
        })
      } catch {
        ctx.logger?.warn?.('DSH Visual Response 未能执行图形校验，已保留原回答。')
      }
    },
    { global: true },
  )
}
