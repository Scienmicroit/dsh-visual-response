import { setImmediate as yieldTurn } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { parseInline } from './ui/inline.js'
import { ExpressionError } from './math.js'
import { isId } from './spec.js'
import { sortConflict, stepConflict } from './sorting.js'
import { runConflict } from './run-counts.js'
import { missingPlot } from './engine/plot-check.js'

// Ignore examples inside other Markdown fences, quoted transcripts and reasoning.
function answerParts(text, completeOnly = false) {
  const out = [],
    prose = [],
    stepText = []
  let open
  for (const line of text.split(/\r?\n/)) {
    if (open) {
      const end = line.match(/^ {0,3}(`+|~+)[ \t]*$/)?.[1]
      if (end && end[0] === open.mark[0] && end.length >= open.mark.length) {
        if (open.lines) out.push(open.lines.join('\n').trim())
        open = undefined
      } else open.lines?.push(line)
    } else {
      const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
      if (match)
        open = { mark: match[1], lines: /^dsh-vis(?:ual)?$/.test(match[2].trim()) ? [] : undefined }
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
  return { blocks: out, prose: prose.join('\n'), stepText: stepText.join('\n') }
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

export async function problems(text, signal, english = false, scene, lookup, diagnostic) {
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
  const { blocks, prose, stepText } = answerParts(text)
  const lessons = [],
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
      const hint = /Mermaid/.test(e.message)
        ? say(
            '精简关系图并移除指令、链接和点击动作，仅使用纯文本标签',
            'Simplify the diagram and use plain text labels without directives, links or click actions',
          )
        : e instanceof ExpressionError
          ? say(
              '核对 expr 的变量、滑块和函数名，指数函数可写 Math.exp(-x)',
              'Check expr variables, sliders and function names, for example Math.exp(-x)',
            )
          : e instanceof SyntaxError || /JSON/.test(e.message)
            ? say('检查 JSON 引号、转义与括号', 'Check JSON quoting, escapes and brackets')
            : e.message === 'Invalid chart language'
              ? say(
                  'language 只能填 "zh" 或 "en"，也可以省略',
                  'Use "zh" or "en" for language, or omit it',
                )
              : /chart|series|labels/.test(e.message)
                ? say(
                    '核对图表类型、标签与每列数据的长度和数值',
                    'Check chart type, labels, lengths and values',
                  )
                : /domain|range/.test(e.message)
                  ? say('检查范围和滑块初值', 'Check ranges and slider defaults')
                  : /svg/i.test(e.message)
                    ? say('使用单个带 viewBox 的纯静态 SVG', 'Use one static SVG with a viewBox')
                    : say(
                        '检查内置类型、必填字段、字段类型与下标',
                        'Check built-in types, required fields, data types and indices',
                      )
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
    const mismatch = stepConflict(stepText, lessons, drawings, english, scene)
    if (mismatch) return [mismatch]
    const conflict =
      sortConflict(prose, lessons) ||
      (blocks.length === 1 && lessons.length === 1 && runConflict(prose, lessons[0]))
    if (conflict)
      errors.push(
        say(
          conflict,
          'Check totals against the supplied operations. Exclude the initial state and count actual events.',
        ),
      )
  }
  return errors
}

const plugin = 'dsh-visual-response'
function lastAnswer(session, turn) {
  const nodes = session.surface?.nodes
  let response
  for (let i = (nodes?.length || 0) - 1; i >= 0; i--) {
    const ev = session.eventAt(nodes[i])
    if (ev?.type === 'turn/start') break
    if (ev?.type === 'user/message') {
      const source = ev.data?.source
      if (source?.kind === plugin || source?.kind === 'plugin:' + plugin || source?.plugin === plugin)
        return
      if (source?.kind === 'user') break
    }
    if (ev?.type !== 'assistant/message') continue
    if (ev.data.turn !== turn) break
    if (response !== undefined) continue
    const { message, interrupted } = ev.data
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
  return response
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
        const text = lastAnswer(session, turn)
        if (!text) return
        const english = current(agent).english
        const errors = await problems(text, signal, english, current(agent), lookup, diagnostic)
        if (!errors.length || !eligible() || lastAnswer(session, turn) !== text) return
        // Some hosts show both steps, others only the closing one. Always
        // request a complete answer so the client can fold the first step.
        if (text.length > 16000 || visualBlocks(text).length > 6 || errors.length > 3) {
          diagnostic?.('repair-local')
          return
        }
        attempted.set(session, turn)
        const source = {
          form: 'notice',
          summary: english ? 'Correcting an invalid visual' : '图形校验未通过，正在修正',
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
              text: english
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
