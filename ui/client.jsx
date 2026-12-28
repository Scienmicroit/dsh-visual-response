import {
  IconChevronDownOutlineRegular,
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
  IconEllipsisOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ActionMenu } from './action-menu.jsx'
import { CardTitle } from './card-title.jsx'
import { ChartData } from './chart-data.jsx'
import { chartTable, exportRows } from '../table.js'
import { insertDraft } from './draft.js'
import { diagnosis } from './diagnostics.js'
import { layoutIssues, layoutDetail } from './feedback.js'
import { pngBlob } from './export.js'
import { svgBlob } from '../engine/vector.js'
import { inlineHeight, maxFrameWidth } from '../engine/budget.js'
import { slide, slideStart, watchControl } from '../engine/viewport.js'
import { zoomDigits } from './zoom-digits.js'
import { missingPlot } from '../engine/plot-check.js'
import { installPresetNames } from './preset-names.js'
import { connectLocale, useLanguage, t } from './locale.js'
import { languageTag } from '../locale/language.js'
import { actionsFor, intents, actionPrompt } from '../actions.js'
import { answerColors } from './palette.js'
import { recordGrade } from './learning.jsx'
import { softwareKinds } from '../software.js'
import React, { useState, useRef, useEffect, useMemo } from 'react'
import template from '../engine/frame.html'
import { figureWidth } from './figure-width.js'
import css from './style.css'
import { GlobalPreferences, Modes, PreferenceIcon, watchPresets } from './modes.jsx'
import { isId, storedFigures, svgViewBox } from '../spec.js'
import { resultId, missingIds, repairPair } from './tail.js'
import { replyNodes, hideReply, inUse } from './repair-view.js'
import {
  parseInline,
  draftSpec,
  svgDraft,
  maxInlineLength,
  savedPlot,
  unusedControls,
} from './inline.js'
import { inlineCandidate, visualTags } from './fences.js'
import { question } from './question.js'
import {
  fenceFingerprint,
  fenceIndex,
  inlineScope,
  inlineOrigin,
  inheritProgress,
  progressKey,
  readProgress,
  saveProgress,
  progressWriter,
} from './progress.js'
import { watchSteps } from './step-links.js'
import {
  registerCopy,
  bindAnswerCopy,
  installSelectionCopy,
  replyParts,
  repairParts,
  unavailable,
} from './copy.js'
import { submitChoices } from './quiz-submit.js'
import { joinQuiz } from './quiz-turn.js'
import {
  failedQuiz,
  quizGroup,
  quizPolicy,
  quizSource,
  watchQuizAnswers,
  watchPractice,
  practiceTurn,
} from './quiz-answers.js'
import { figureText } from './copy-text.js'
import { attachMotion } from './motion.js'
import { observeVisibility, watchFrame } from './visibility.js'
import { ExpressionError } from '../math.js'

const api = '/api/dsh-visual-response/'
const icons = {
  zoomOut: 'M4 12h16',
  zoomIn: 'M4 12h16M12 4v16',
  copy: 'M9 8h11v13H9z M5 16H3V3h11v2',
  reset: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  close: 'M6 6l12 12M6 18L18 6',
  source: 'm7 7-5 5 5 5m10-10 5 5-5 5m-3-14-4 18',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  graph: 'M3 4v16h18M6 14l5-6 4 5 6-8',
}
function Icon({ name }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  )
}
function ZoomControls({ zoom, ready, send, setZoom }) {
  const { min, max, scale } = zoom ?? { min: 0.25, max: 12, scale: 1 }
  // Equal distances on the track multiply the scale by the same factor.
  // Keep small fit scales usable even on a very tall diagram.
  const position = (100 * Math.log(scale / min)) / Math.log(max / min)
  const percent = (scale * 100).toFixed(1)
  const disabled = !ready || !zoom
  const fill = useRef()
  const number = useRef()
  const digits = useRef()
  const pointer = useRef()
  React.useLayoutEffect(() => {
    const meter = number.current
    const bar = fill.current
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const stop = () => bar.getAnimations().forEach((a) => a.cancel())
    reduced.addEventListener('change', stop)
    digits.current = zoomDigits(meter)
    return () => {
      reduced.removeEventListener('change', stop)
      stop()
      digits.current.dispose()
    }
  }, [])
  React.useLayoutEffect(() => {
    if (disabled) return
    const bar = fill.current
    const start = zoom.start
    const from = start && getComputedStyle(bar).width
    bar.getAnimations().forEach((a) => a.cancel())
    bar.style.width = position + '%'
    if (start && slideStart() && from !== 'auto') {
      const run = slide(bar, [{ width: from }, { width: bar.style.width }], start)
      run.onfinish = () => run.cancel()
    }
  }, [zoom, disabled, position])
  React.useLayoutEffect(() => {
    if (disabled) return
    const meter = number.current
    const initial = !meter.childElementCount
    digits.current.show(percent)
    if (initial) return
    meter.parentElement.dataset.active = ''
    const timer = setTimeout(() => delete meter.parentElement.dataset.active, 1100)
    return () => clearTimeout(timer)
  }, [disabled, percent])
  function adjust(value, direct) {
    const next = value === 100 ? max : min * (max / min) ** (value / 100)
    const start = direct ? 0 : slideStart()
    setZoom({ min, max, scale: next, start })
    send('viewport', { scale: next, start })
  }
  function release() {
    pointer.current = null
  }
  const button = (action, limit = false) => (
    <button
      type="button"
      disabled={disabled || limit}
      title={t(action)}
      aria-label={t(action)}
      onClick={() => send('viewport', action)}
    >
      {icons[action] ? <Icon name={action} /> : t(action)}
    </button>
  )
  return (
    <div className="vr-zoom" role="group" aria-label={t('figureZoom')}>
      <div className="vr-scale">
        {button('zoomOut', scale <= min)}
        <div className="vr-rail">
          <input
            type="range"
            min="0"
            max="100"
            step="any"
            disabled={disabled}
            value={position}
            aria-label={t('figureZoom')}
            aria-valuetext={percent + '%'}
            onPointerDown={(e) => {
              if (disabled || e.button !== 0) return
              const bar = fill.current
              const rect = bar.getBoundingClientRect()
              const thumb = Math.abs(e.clientX - rect.right) <= 6
              pointer.current = { x: e.clientX, direct: thumb }
              if (thumb && bar.getAnimations().length)
                adjust((100 * rect.width) / bar.parentElement.getBoundingClientRect().width, true)
            }}
            onPointerMove={(e) => {
              const p = pointer.current
              if (p && e.buttons && e.clientX !== p.x) p.direct = true
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
            onBlur={release}
            onKeyDown={release}
            onInput={(e) => adjust(e.currentTarget.valueAsNumber, pointer.current?.direct)}
          />
          <span className="vr-track" aria-hidden="true">
            <span ref={fill} />
          </span>
        </div>
        {button('zoomIn', scale >= max)}
        <span className="vr-percentage" aria-hidden="true">
          <span ref={number} />%
        </span>
      </div>
      {button('fitWidth')}
      {button('fitAll')}
    </div>
  )
}
const token = () => crypto.getRandomValues(new Uint32Array(4)).join('-')
function makePage(spec, dark, nonce, code, draft, initial, bindings, standalone = false) {
  const data = JSON.stringify({
    spec,
    dark,
    token: nonce,
    draft,
    initial,
    bindings,
    standalone,
  }).replaceAll('<', '\\u003c')
  return template.replace(/__LANG__|__CONTENT_LANG__|__TOKEN__|__DATA__|__RUNTIME__/g, (k) =>
    k === '__LANG__'
      ? languageTag()
      : k === '__CONTENT_LANG__'
        ? spec.language === 'zh' || spec.language === 'en'
          ? spec.language
          : ''
        : k === '__DATA__'
          ? data
          : k === '__TOKEN__'
            ? nonce
            : code.replace(/<\/script/gi, '<\\/script'),
  )
}
function save(blob, name) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(blob)
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function useDark(ref) {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      const c = getComputedStyle(ref.current)
        .color.match(/[\d.]+/g)
        ?.map(Number)
      setDark(c?.length >= 3 ? c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 145 : media.matches)
    }
    const observer = new MutationObserver(sync)
    for (let node = ref.current; node; node = node.parentElement)
      observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
    sync()
    media.addEventListener('change', sync)
    return () => {
      observer.disconnect()
      media.removeEventListener('change', sync)
    }
  }, [])
  return dark
}
function useQuizGuard(slot, policy) {
  React.useLayoutEffect(() => {
    if (policy) return watchQuizAnswers(slot.current, policy)
  }, [slot, policy])
}

const renderModes = new Set([
  'SVG',
  'Canvas',
  'WebGL',
  'KaTeX',
  'HTML',
  'HTML + SVG',
  'Canvas + HTML',
  'Canvas + HTML + SVG',
])

function duration(ms) {
  return Number.isFinite(ms) ? (ms < 1 ? '<1' : Math.round(ms)) + ' ms' : t('unobserved')
}

function Card({
  copyKey,
  record,
  code,
  generationMs,
  loadMs,
  draft = false,
  scope,
  history,
  insert,
  grade,
  submitQuiz,
  seed,
}) {
  const callbacks = useRef()
  React.useLayoutEffect(() => {
    callbacks.current = { grade, insert, submitQuiz }
  })
  const language = useLanguage()
  const renderTimeout = t('timeout')
  const { id, spec, version } = record
  const incomplete = useMemo(() => !draft && missingPlot(spec), [draft, spec])
  const lesson = useMemo(() => (spec.type === 'lesson' ? JSON.parse(spec.content) : null), [spec])
  const maxWidth = useMemo(() => (draft ? undefined : figureWidth(spec, lesson)), [draft, spec, lesson])
  const [naturalHeight, setNaturalHeight] = useState(0)
  const [issues, setIssues] = useState([])
  const [diagnostics, showDiagnostics] = useState(false)
  const [renderMs, setRenderMs] = useState()
  const layoutWarning = issues.length > 0
  const [unchanged, setUnchanged] = useState('')
  const [copyFallback, setCopyFallback] = useState(false)
  const [manual, setManual] = useState('')
  const [confirmDraft, askDraft] = useState('')
  const asked = useRef(false)
  const [dataOpen, setDataOpen] = useState(false)
  const [zoom, setZoom] = useState(null)
  const downloadData = () => {
    const { columns, rows } = chartTable(JSON.parse(mounted.content), language === 'en')
    save(new Blob([exportRows(columns, rows)], { type: 'text/csv;charset=utf-8' }), basename + '.csv')
  }
  const [source, setSource] = useState(false),
    [phase, setPhase] = useState('inline'),
    [attempt, reset] = useState(0)
  const [error, fail] = useState(''),
    [ready, setReady] = useState(false),
    [notice, notify] = useState('')
  const slot = useRef(),
    dialog = useRef(),
    button = useRef(),
    frame = useRef(),
    motion = useRef()
  const dark = useDark(slot)
  // A draft updates in place. The final frame starts from the complete,
  // validated record and never inherits preview data or provisional controls.
  const initial = useRef(spec)
  const mounted = draft ? initial.current : spec
  const unused = useMemo(() => (draft ? [] : unusedControls(mounted)), [draft, mounted])
  const displaySpec = useMemo(
    () =>
      unused.length
        ? { ...mounted, controls: mounted.controls.filter((c) => !unused.includes(c.key)) }
        : mounted,
    [mounted, unused],
  )
  const [theme, setTheme] = useState(null)
  const chat = lesson?.kind === 'quiz' && lesson.grading === 'chat'
  const owner = theme?.spec === mounted ? theme.node : null
  const key = useMemo(
    () =>
      draft || (chat && !owner)
        ? null
        : progressKey(
            !id && copyKey ? inlineScope(scope, owner, theme?.index, copyKey) : scope,
            id,
            mounted,
          ),
    [draft, scope, id, copyKey, mounted, chat, owner, theme?.index],
  )
  const saved = useMemo(() => ({ current: readProgress(key) ?? seed }), [key, mounted])
  const [example, setExample] = useState(null)
  const temporary = example?.owner === saved
  const progress = temporary ? example : saved
  const policy = !draft && quizPolicy(mounted)
  useQuizGuard(slot, policy)
  const visible = useRef('')
  const text = () => figureText(mounted, progress.current, error ? '' : visible.current, !!error)
  useEffect(() => {
    if (!draft) return registerCopy(slot.current, copyKey, scope, text)
  }, [mounted, progress, draft, copyKey, scope, error])
  const nonce = useMemo(token, [attempt, dark, id, mounted, key, progress, language])
  const [exporting, setExporting] = useState('')
  const [mode, setMode] = useState('')
  const vector = mode === 'SVG'
  const pendingExport = useRef()
  function finishExport() {
    clearTimeout(pendingExport.current?.timer)
    pendingExport.current = null
    setExporting('')
  }
  function startExport(kind) {
    if (!ready || error || pendingExport.current) return
    const id = token()
    setExporting(kind)
    notify('')
    pendingExport.current = {
      id,
      kind,
      timer: setTimeout(() => {
        finishExport()
        notify(t('exportTimeout'))
      }, 12000),
    }
    send(kind, id)
  }
  const writer = useRef()
  const retried = useRef(false)
  React.useLayoutEffect(() => {
    const root =
      slot.current.closest('[data-chat-node-key]') ??
      slot.current.closest('[data-text-interaction-source]')
    setTheme({
      spec: mounted,
      node: root?.dataset.chatNodeKey,
      index: fenceIndex(slot.current),
      bindings: draft ? [] : answerColors(root, mounted),
    })
  }, [mounted, draft, scope, copyKey])
  const html = useMemo(
    () =>
      theme?.spec === mounted
        ? makePage(displaySpec, dark, nonce, code, draft, progress.current, theme.bindings)
        : undefined,
    [mounted, displaySpec, dark, nonce, code, draft, theme],
  )
  const basename = spec.title.replace(/[^\p{L}\p{N}_ -]/gu, '_').slice(0, 55) + '-v' + version
  const send = (event, data) =>
    frame.current?.contentWindow?.postMessage({ token: nonce, event, data }, '*')
  useEffect(() => {
    if (draft) return
    motion.current = attachMotion(dialog.current, slot.current, button.current, setPhase)
    return () => motion.current.dispose()
  }, [])
  React.useLayoutEffect(() => {
    finishExport()
    setMode('')
    visible.current = ''
    setDataOpen(false)
    setIssues([])
    setUnchanged('')
    setRenderMs(undefined)
    setReady(false)
    asked.current = false
    setCopyFallback(false)
    setManual('')
    askDraft('')
    setNaturalHeight(0)
    dialog.current.style.removeProperty('--vr-content-height')
    slot.current.style.removeProperty('--vr-measured-width')
    fail('')
    notify('')
    const monitor = watchFrame(frame.current, {
      pause: () => {
        send('pause')
        writer.current?.flush()
      },
      resume: () => send('resume'),
      onTimeout: () => fail(renderTimeout),
      onFinish: setRenderMs,
    })
    const persistence = progressWriter(key, (cached) =>
      notify(t(cached ? 'temporaryProgress' : 'saveFailed')),
    )
    writer.current = persistence
    window.addEventListener('pagehide', persistence.flush)
    let steps, quiz
    const onMessage = (e) => {
      if (e.source !== frame.current?.contentWindow || e.data?.token !== nonce) return
      const { event, data } = e.data
      if (
        event === 'width' &&
        !draft &&
        Number.isSafeInteger(data) &&
        data > 0 &&
        data <= maxFrameWidth
      ) {
        slot.current.style.setProperty('--vr-measured-width', Math.max(380, data) + 'px')
      }
      if (event === 'size' && inlineHeight(data) && dialog.current.dataset.modal !== 'open') {
        setNaturalHeight(inlineHeight(data))
        dialog.current.style.setProperty('--vr-content-height', inlineHeight(data) + 'px')
      }
      if (event === 'layoutWarning') {
        const next = layoutIssues(data)
        setIssues((old) => (!next.length && !old.length ? old : next))
      }
      if (event === 'unchangedControl')
        setUnchanged(mounted.controls?.some((c) => c.key === data) ? data : '')
      if (
        event === 'zoom' &&
        dialog.current.dataset.modal === 'open' &&
        [data?.scale, data?.min, data?.max].every(Number.isFinite) &&
        data.min > 0 &&
        data.max > data.min &&
        data.scale >= data.min &&
        data.scale <= data.max
      )
        setZoom(data)
      if (chat && ['quizChoice', 'quizPick', 'quizSubmit'].includes(event)) quiz?.act(event, data)
      if (event === 'grade' && !draft && !temporary && !readOnly)
        callbacks.current.grade?.(mounted, data, key)
      if (event === 'state' && !draft && data?.state) {
        const { visible: labels, moving, renderMode, ...snapshot } = data
        setMode(renderModes.has(renderMode) ? renderMode : '')
        visible.current = typeof labels === 'string' ? labels.slice(0, 16000) : ''
        progress.current = snapshot
        quiz?.state(snapshot.state)
        if (data.total && !steps) {
          steps = watchSteps(slot.current, mounted, (index, modified) => {
            setSource(false)
            if (modified) setExample({ owner: saved, pending: index })
            else send('seek', index)
          })
        }
        steps?.update(data)
        if (!readOnly && !temporary && !chat) persistence.write(snapshot, moving === true)
        if (temporary && progress.pending !== undefined) {
          const target = progress.pending
          delete progress.pending
          if (target < data.total) send('seek', target)
          else notify(t('missingStep'))
        }
      }
      if (event === 'summary' && asked.current && !draft && typeof data === 'string') {
        const action = asked.current
        asked.current = false
        const text =
          action === true
            ? question(record, progress.current, data)
            : actionPrompt(action, record, progress.current, policy ? undefined : data)
        if (dialog.current.hasAttribute('data-modal')) motion.current?.close()
        const outcome = callbacks.current.insert?.(text, key || slot.current)
        askDraft(outcome === 'confirm' ? text : '')
        if (outcome === 'confirm') return
        if (outcome) notify(t('appended'))
        else {
          setManual(text)
          notify(t('copyHint'))
        }
      }
      if (event === 'ready') {
        if (policy && !temporary && !readOnly && !quiz) {
          quiz = joinQuiz({
            slot: slot.current,
            scope,
            owner,
            key,
            quiz: lesson,
            chat,
            language: mounted.language,
            update: (status) => send('quizStatus', status),
            submit: (...args) => callbacks.current.submitQuiz?.(...args),
            warn: () => notify(t('saveFailed')),
            close: () => {
              if (dialog.current.hasAttribute('data-modal')) motion.current?.close()
            },
          })
          quiz?.state(progress.current?.state)
          if (chat && !quiz) send('quizStatus', null)
        }
        monitor.finish()
        retried.current = false
        setReady(true)
        fail('')
      }
      if (event === 'failure') {
        quiz?.dispose()
        quiz = null
        monitor.finish()
        fail(String(data))
      }
      if (
        event === 'csv' &&
        mounted.type === 'board' &&
        !draft &&
        !mounted.static &&
        typeof data === 'string' &&
        data.startsWith('\ufeff') &&
        data.length <= 200000
      ) {
        save(new Blob([data], { type: 'text/csv;charset=utf-8' }), basename + '.csv')
      }
      if (event === 'escape') motion.current?.close()
      const job = pendingExport.current
      if (job && job.id === e.data.request && (event === job.kind || event === 'exportError')) {
        finishExport()
        try {
          if (event === 'png') save(pngBlob(data), basename + '.png')
          else if (event === 'svg') save(svgBlob(data), basename + '.svg')
          else if (event === 'html' && data?.state && JSON.stringify(data).length <= 64000)
            exportHTML(data)
          else throw Error('Export failed')
        } catch {
          notify(t(job.kind === 'html' ? 'htmlFail' : 'imageFail'))
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('pagehide', persistence.flush)
      clearTimeout(pendingExport.current?.timer)
      pendingExport.current = null
      persistence.flush()
      monitor.dispose()
      steps?.dispose()
      quiz?.dispose()
      window.removeEventListener('message', onMessage)
    }
  }, [nonce])
  useEffect(() => {
    if (error !== renderTimeout || retried.current || draft) return
    // On timeout the frame itself is hidden. Watch the outer card for a
    // genuine return, and rebuild it once without losing saved input.
    let away = false
    return observeVisibility(dialog.current, (visible) => {
      if (!visible) away = true
      else if (away && !retried.current) {
        retried.current = true
        reset((v) => v + 1)
      }
    })
  }, [error, draft])
  // The slot stays in the conversation when the dialog moves to the top
  // layer. Its width is still the original layout width after the resize.
  const syncLayout = () => {
    if (dialog.current.dataset.modal === 'open') send('fullscreen', slot.current.clientWidth)
    else send('inline')
  }
  React.useLayoutEffect(syncLayout, [phase, nonce])
  useEffect(() => {
    if (phase === 'open') return watchControl((down) => send('viewport', down))
    setZoom(null)
  }, [phase, nonce])
  useEffect(() => {
    if (draft && (ready || error) && spec !== mounted) send('preview', spec.content)
  }, [draft, ready, error, spec, mounted, nonce])
  const restart = () => {
    retried.current = false
    setDataOpen(false)
    progress.current = undefined
    writer.current?.cancel()
    // An explicit reset of a revision must not re-inherit the parent's
    // progress on the next visit, even though opening a card no longer saves.
    if (!temporary) saveProgress(key, record.fromInline || spec.previous ? { state: {} } : undefined)
    setSource(false)
    reset((v) => v + 1)
  }
  const exportHTML = (snapshot) => {
    // Serialize the same card-local state as a reload, without the chat,
    // grade history, visible-text cache or any host bindings.
    const standalone =
      '<!doctype html><html lang="' +
      languageTag() +
      '"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>DSH Visual Response</title><style>body{margin:0}iframe{display:block;width:100%;height:100dvh;border:0}</style><iframe sandbox="allow-scripts" srcdoc="' +
      makePage(displaySpec, dark, token(), code, false, snapshot, theme?.bindings, true)
        .replaceAll('&', '&amp;')
        .replaceAll('"', '&quot;')
        .replaceAll('<', '&lt;') +
      '"></iframe></html>'
    save(new Blob([standalone], { type: 'text/html' }), basename + '.html')
  }
  const warnings = [
    incomplete && 'VR-202 · ' + t('missingPlot'),
    unused.length > 0 && 'VR-203 · ' + t('unusedControls').replace('#', unused.join(', ')),
    unchanged && 'VR-203 · ' + t('unchangedControl').replace('#', unchanged),
    layoutWarning && 'VR-301 · ' + t('layoutWarning') + ' · ' + t(issues[0].kind),
  ].filter(Boolean)
  const fault =
    error &&
    (error === renderTimeout
      ? 'VR-402 · ' + t('timeout')
      : /^(表达式错误|Expression error) · /.test(error)
        ? 'VR-104 · ' + t('expression')
        : 'VR-401 · ' + t('renderFailure'))
  // Never copy sandbox error messages or drawing text into instructions.
  const evidence = [
    mounted.type + ' v' + version,
    fault,
    ...warnings,
    layoutWarning && t('layoutUnits'),
    ...issues.map((issue) => layoutDetail(issue, t, true)),
    (fault || warnings.length > 0) && t('targetedRepair'),
  ]
    .filter(Boolean)
    .join('\n')
  const repairProps = {
    insert,
    reference: id || JSON.stringify(spec.title.slice(0, 96)),
    evidence,
    plot: incomplete,
    layout: !fault && layoutWarning && warnings.length === 1,
  }
  const repair = async () => {
    try {
      await navigator.clipboard.writeText(
        id
          ? t('repairTool') + spec.title + t('previous') + id + t('errorPrefix') + evidence
          : t('redraw') + spec.title + t('redrawError') + evidence,
      )
      notify(t('repairCopied'))
    } catch {
      notify(t('repairFail'))
    }
  }
  const readOnly =
    spec.static ||
    (spec.type === 'lesson' && ['ns', 'matrix', ...softwareKinds].includes(lesson.kind)) ||
    ['drawing', 'svg', 'diagram', 'formula'].includes(spec.type)
  const actions = draft ? [] : actionsFor(mounted)
  const compact = !!readOnly && !draft && !history && version <= 1
  const thumbnail =
    naturalHeight > 1280 &&
    readOnly &&
    !policy &&
    !draft &&
    !source &&
    !dataOpen &&
    !error &&
    !spec.controls?.length &&
    !spec.frames &&
    !spec.actions?.length
  const modal = phase !== 'inline'
  const excerpt =
    thumbnail && ready && !modal && !spec.description && !notice
      ? text().split('\n').slice(1).join(' · ').slice(0, 200)
      : ''
  const full = modal ? t('exitFull') : t('full')
  return (
    <div
      ref={slot}
      className="vr-slot"
      data-vr-quiz={policy || undefined}
      data-vr-member={policy && !temporary && !readOnly && !error && submitQuiz && key ? '' : undefined}
      data-figure={compact || undefined}
      style={{ maxWidth }}
    >
      <dialog open ref={dialog} className="vr-card" data-dark={dark} aria-label={spec.title}>
        <div className="vr-head">
          <CardTitle title={spec.title} />
          {history}
          {draft ? (
            <span className="vr-progress" role="status">
              {t('rendering')}
            </span>
          ) : (
            <div className="vr-actions" role="group" aria-label={t('actions')}>
              {phase === 'open' && !source && !dataOpen && !error && (
                <ZoomControls zoom={zoom} ready={ready} send={send} setZoom={setZoom} />
              )}
              <button
                type="button"
                disabled={!ready || !!error}
                title={t('addTip')}
                onClick={() => {
                  asked.current = true
                  send('question')
                }}
              >
                {t('follow')}
              </button>
              <button
                type="button"
                aria-label={t('copy')}
                title={t('copy')}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text())
                    notify(t('copied'))
                  } catch {
                    setCopyFallback(true)
                    notify(t('manualCopy'))
                  }
                }}
              >
                <Icon name="copy" />
              </button>
              <ActionMenu
                label={t('download')}
                kind="download"
                disabled={!ready || !!error || !!exporting}
                trigger={
                  <>
                    <Icon name="save" />
                    <span>{exporting ? exporting.toUpperCase() + '…' : t('download')}</span>
                    <IconChevronDownOutlineRegular className="vr-chevron" />
                  </>
                }
              >
                <button type="button" onClick={() => startExport('png')}>
                  PNG
                </button>
                {vector && (
                  <button type="button" onClick={() => startExport('svg')}>
                    SVG
                  </button>
                )}
                <button type="button" onClick={() => startExport('html')}>
                  HTML
                </button>
                {mounted.type === 'chart' && (
                  <button type="button" onClick={downloadData}>
                    CSV
                  </button>
                )}
              </ActionMenu>
              <button
                type="button"
                ref={button}
                title={full}
                aria-label={full}
                onClick={() => motion.current.toggle()}
              >
                <Icon name={modal ? 'close' : 'expand'} />
              </button>
              <ActionMenu kind="more" label={t('more')} trigger={<IconEllipsisOutlineRegular />}>
                {mounted.type === 'chart' && (
                  <button
                    type="button"
                    aria-pressed={dataOpen}
                    onClick={() => {
                      setSource(false)
                      setDataOpen(!dataOpen)
                    }}
                  >
                    {t('viewData')}
                  </button>
                )}
                <button
                  type="button"
                  aria-pressed={source}
                  onClick={() => {
                    send('pause')
                    setDataOpen(false)
                    setSource(!source)
                  }}
                >
                  <Icon name="source" />
                  {t('source')}
                </button>
                <button
                  type="button"
                  aria-pressed={diagnostics}
                  onClick={() => showDiagnostics(!diagnostics)}
                >
                  {t('diagnostics')}
                </button>
                {!readOnly && !chat && (
                  <button type="button" onClick={restart}>
                    <Icon name="reset" />
                    {t('reset')}
                  </button>
                )}
                <RepairDraft
                  {...repairProps}
                  feedback={(message, confirm) => {
                    if (confirm) return askDraft(message)
                    if (message === t('appended')) notify(message)
                    else {
                      setManual(message)
                      notify(t('copyHint'))
                    }
                  }}
                />
              </ActionMenu>
            </div>
          )}
        </div>
        {diagnostics && (
          <div className="vr-caption vr-diagnostics" role="status">
            <strong>
              {mounted.type} · v{version} · {fault || (ready ? t('drawn') : t('rendering'))}
            </strong>
            {ready && !fault && mode && (
              <div>
                {t('renderMode')} {mode} · {t(vector ? 'svgAvailable' : 'svgUnavailable')}
              </div>
            )}
            <div>
              {t('generationTime')} {duration(generationMs)} · {t('loadTime')} {duration(loadMs)} ·{' '}
              {t('renderTime')} {ready || fault ? duration(renderMs) : t('rendering')}
            </div>
            {t('timingNote')}
          </div>
        )}
        {temporary && (
          <div className="vr-example">
            <span>{t('preview')}</span>
            <button
              type="button"
              onClick={() => {
                setSource(false)
                setExample(null)
              }}
            >
              {t('returnProgress')}
            </button>
          </div>
        )}
        <div
          data-thumbnail={thumbnail || undefined}
          className="vr-body"
          hidden={!!error && !source && !draft}
          style={{
            '--vr-scale': thumbnail ? 352 / naturalHeight : undefined,
            '--vr-height':
              (spec.height ||
                (spec.type === 'formula' ? 230 : 376) +
                  (spec.controls?.length || 0) * 32 +
                  (spec.frames ? 52 : 0) +
                  (spec.numbers && !spec.static ? 46 : 0)) + 'px',
          }}
        >
          <iframe
            key={nonce}
            title={spec.title}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={html}
            onLoad={syncLayout}
            ref={frame}
            style={draft ? { pointerEvents: 'none' } : undefined}
            inert={dataOpen || source || (thumbnail && phase !== 'open')}
            tabIndex={dataOpen || source || draft || (thumbnail && phase !== 'open') ? -1 : 0}
          />
          {thumbnail && (
            <button type="button" className="vr-thumbnail" onClick={() => motion.current.toggle()}>
              <span>
                {t('longFigure')} · {t('openFigure')} <Icon name="expand" />
              </span>
            </button>
          )}
          {!ready && !error && (
            <div className="vr-loading" role="status">
              {t('drawing')}
            </div>
          )}
          {dataOpen && mounted.type === 'chart' && (
            <ChartData spec={mounted} download={downloadData} close={() => setDataOpen(false)} />
          )}
          {source && (
            <pre className="vr-source" tabIndex="0">
              {JSON.stringify({ ...record, spec: { ...spec, content: undefined } }, null, 2) +
                '\n\n' +
                (policy ? quizSource(lesson, progress.current?.state) : spec.content)}
            </pre>
          )}
        </div>
        {!draft && !source && (error || copyFallback) && (
          <div className="vr-readable">
            <strong>{t('chartText')}</strong>
            <div>{text()}</div>
            {copyFallback && !error && (
              <button onClick={() => setCopyFallback(false)}>{t('collapse')}</button>
            )}
          </div>
        )}
        {ready && !error && actions.length > 0 && (
          <div className="vr-follow" role="group" aria-label={t('continue')}>
            {actions.map((action) => (
              <button
                key={action}
                type="button"
                title={t('followHint')}
                onClick={() => {
                  asked.current = action
                  send('question')
                }}
              >
                {intents[action][0]}
              </button>
            ))}
            <span>{t('editFirst')}</span>
          </div>
        )}
        {warnings.length > 0 && ready && !error && !source && !draft && (
          <div className="vr-alert" role="status">
            <span>{warnings.join(' ')}</span>
            <RepairDraft {...repairProps} />
            {layoutWarning && (
              <details className="vr-locations">
                <summary>{t('layoutDetails')}</summary>
                <div>{t('layoutUnits')}</div>
                {issues.map((issue, i) => (
                  <div key={i}>{layoutDetail(issue, t)}</div>
                ))}
              </details>
            )}
          </div>
        )}
        {!draft && error && (
          <div className="vr-alert" role="alert">
            <span>{error}</span>
            <button onClick={restart}>{t('retry')}</button>
            <RepairDraft {...repairProps} />
            <button onClick={repair}>{t('copyRepair')}</button>
          </div>
        )}
        {excerpt && <div className="vr-caption vr-excerpt">{excerpt}</div>}
        {!draft && record.recovered && (
          <div className="vr-caption" role="status">
            {t('recovered')}
          </div>
        )}
        {!draft && (notice || (!error && spec.description)) && (
          <div className="vr-caption" aria-live="polite">
            {notice || spec.description}
          </div>
        )}
        {confirmDraft && (
          <div className="vr-alert" role="status">
            <DraftConfirm
              insert={insert}
              text={confirmDraft}
              finish={(message) => {
                askDraft('')
                notify(message)
              }}
            />
          </div>
        )}
        {manual && (
          <div className="vr-alert">
            <textarea
              aria-label={t('followText')}
              rows={4}
              readOnly
              value={manual}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(manual)
                  notify(t('paste'))
                  setManual('')
                } catch {
                  notify(t('selectText'))
                }
              }}
            >
              {t('copyFollow')}
            </button>
            <button
              type="button"
              onClick={() => {
                setManual('')
                notify('')
              }}
            >
              {t('close')}
            </button>
          </div>
        )}
      </dialog>
    </div>
  )
}
async function load(path, signal, session) {
  const res = await fetch(api + path, {
    signal,
    ...(session && { headers: { 'x-dsh-visual-session': session } }),
  })
  if (!res.ok) {
    const reason = res.headers.get('x-visual-error')
    const code = ['missing', 'damaged', 'storage', 'bundle'].includes(reason) ? reason : null
    throw Object.assign(Error(t('loadError')), { code })
  }
  return res
}
// Share only immutable renderer source. Each reply owns its cache and each
// card still has its own record, nonce, sandbox and interaction state.
const renderers = new WeakMap()
async function rendererCode(slot, type, signal) {
  signal.throwIfAborted()
  const owner =
    slot?.closest('[data-chat-node-key]') ??
    slot?.closest('[data-text-interaction-source],[data-chat-turn]')
  const cache = renderers.get(owner) ?? new Map()
  if (!cache.has(type)) {
    if (owner) renderers.set(owner, cache)
    // An unmounted card must not cancel a sibling's pending request.
    const request = load(type, owner ? AbortSignal.timeout(20000) : signal)
      .then((r) => r.text())
      .then((code) => {
        if (!code.trim()) throw Error(t('loadError'))
        return code
      })
      .catch((error) => {
        cache.delete(type)
        throw error
      })
    cache.set(type, request)
  }
  const code = await cache.get(type)
  signal.throwIfAborted()
  return code
}
function loadMessage(signal, record = false, cause) {
  if (cause?.code && ['missing', 'damaged', 'storage', 'bundle'].includes(cause.code))
    return t('fault_' + cause.code)
  const target = record ? t('record') : t('renderer')
  if (cause?.name === 'TimeoutError' || signal.reason?.name === 'TimeoutError')
    return t('loadTimeout') + target + t('timeoutLimit')
  return t('loadFailed') + target + (record ? t('checkRecord') : t('checkPlugin'))
}
// A user-initiated correction leaves the surrounding answer and valid
// figures in place. Never insert model-generated instructions or send a turn.
function DraftConfirm({ insert, text, finish }) {
  return (
    <>
      <span>{t('keepDraft')}</span>
      <button
        type="button"
        onClick={() => finish(insert?.(text, null, true) === true ? t('appended') : t('copyHint'))}
      >
        {t('appendDraft')}
      </button>
      <button type="button" onClick={() => finish('')}>
        {t('cancelDraft')}
      </button>
    </>
  )
}
function RepairDraft({ insert, reference, feedback, layout, plot = false, evidence }) {
  const [result, set] = useState('')
  const anchor = useRef()
  return (
    <span ref={anchor} className="vr-repair">
      <button
        type="button"
        title={t('repairTip')}
        onClick={() => {
          const node = anchor.current.closest('[data-chat-node-key],[data-text-interaction-source]')
          const cards = node ? [...node.querySelectorAll('.vr-card,.vr-fallback,.vr-pending')] : []
          const i = cards.findIndex((n) => n.contains(anchor.current))
          const label = i >= 0 ? '#' + (i + 1) : ''
          const text =
            t(plot ? 'repairPlot' : layout ? 'repairLayout' : 'repairSingle') +
            ' ' +
            [label, reference].filter(Boolean).join(' ') +
            (evidence ? '\n' + evidence : '')
          const outcome = insert?.(text, anchor.current)
          const message = outcome === true ? t('appended') : text
          if (feedback) feedback(message, outcome === 'confirm')
          else set(outcome === 'confirm' ? { text } : message)
        }}
      >
        {t('repairOne')}
      </button>
      {result && (
        <span role="status">
          {result.text ? <DraftConfirm text={result.text} insert={insert} finish={set} /> : result}
        </span>
      )}
    </span>
  )
}
function Fallback({ scope, copyKey, text, children, spec }) {
  const ref = useRef()
  const policy = quizPolicy(spec) || (copyKey && failedQuiz(copyKey) ? 'end' : undefined)
  useQuizGuard(ref, policy)
  useEffect(() => registerCopy(ref.current, copyKey, scope, () => text), [copyKey, scope, text])
  return (
    <div ref={ref} className="vr-fallback" data-vr-quiz={policy || undefined}>
      <div className="vr-readable">
        <strong>{t('chartText')}</strong>
        <div>{text}</div>
      </div>
      {children}
    </div>
  )
}
// The chat can mount the whole history on startup. Fetch records and renderer
// bundles only on approach. Keep mounted frames alive for interaction and copy.
function useOnApproach(immediate = false) {
  const ref = useRef(null)
  const [active, activate] = useState(immediate)
  useEffect(() => {
    if (active) return
    return observeVisibility(
      ref.current,
      (near) => {
        if (near) activate(true)
      },
      '480px 0px',
    )
  }, [active])
  return [ref, active, activate]
}

function Pending({ anchor, spec }) {
  const policy = quizPolicy(spec)
  useQuizGuard(anchor, policy)
  const bounds = spec?.type === 'svg' && svgViewBox(spec.content)
  const style = bounds
    ? { aspectRatio: bounds[2] / bounds[3], maxWidth: figureWidth(spec) }
    : { minHeight: spec?.height || 260 }
  return (
    <div
      ref={anchor}
      className="vr-slot vr-pending"
      data-vr-parsed={spec ? '' : undefined}
      data-vr-quiz={policy}
      data-vr-member={!spec?.static && policy ? '' : undefined}
      style={style}
      aria-busy="true"
    >
      <div className="vr-status">{spec?.title || t('loading')}</div>
    </div>
  )
}
function Visual({ id, insert, scope, grade, submitQuiz, generationMs }) {
  const [anchor, active, activate] = useOnApproach()
  React.useLayoutEffect(() => {
    if (active) return
    const node = anchor.current
    const loadRecord = () => activate(true)
    node.addEventListener('vr-load-record', loadRecord)
    return () => node.removeEventListener('vr-load-record', loadRecord)
  }, [active])
  const [path, setPath] = useState([id])
  const current = path.at(-1)
  const [pending, wait] = useState(false)
  const [retry, setRetry] = useState(0),
    [loaded, set] = useState(),
    [error, fail] = useState('')
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    fail('')
    wait(true)
    const start = performance.now()
    let fallback
    ;(async () => {
      const record = await (await load('record?id=' + current, signal, scope)).json()
      if (record.id !== current) throw Error(t('idMismatch'))
      const figures = storedFigures(record.spec)
      if (figures) {
        if (!signal.aborted) {
          set({ record, figures: figures.map(savedPlot) })
          wait(false)
        }
        return
      }
      record.spec = savedPlot(record.spec)
      fallback = record
      const code = await rendererCode(anchor.current, record.spec.type, signal)
      let seed = record.fromInline ? inlineOrigin(scope, record.spec) : undefined
      const previous = record.spec.previous
      if (previous && !readProgress(progressKey(scope, record.id, record.spec))) {
        try {
          const parent = await (
            await load(
              'record?id=' + previous,
              AbortSignal.any([signal, AbortSignal.timeout(1500)]),
              scope,
            )
          ).json()
          if (parent.id === previous) seed = inheritProgress(parent, record.spec, scope)
        } catch {
          // A missing previous version must not prevent displaying the new one.
        }
      }
      if (!signal.aborted) {
        set({ record, code, seed, loadMs: performance.now() - start })
        wait(false)
      }
    })().catch((cause) => {
      if (!controller.signal.aborted) {
        fail({ message: loadMessage(signal, !fallback, cause), record: fallback })
        wait(false)
      }
    })
    return () => controller.abort()
  }, [active, current, retry, scope])
  const older = loaded?.record.spec.previous
  const back = () => setPath(path.slice(0, -1))
  const history =
    older || path.length > 1 ? (
      <span className="vr-history" aria-label={t('history')}>
        <button
          type="button"
          title={t('previousVersion')}
          aria-label={t('previousVersion')}
          disabled={pending || !older || path.includes(older)}
          onClick={() => setPath([...path, older])}
        >
          <IconChevronLeftOutlineRegular />
        </button>
        v{loaded.record.version}
        <button
          type="button"
          title={t('nextVersion')}
          aria-label={t('nextVersion')}
          disabled={pending || path.length === 1}
          onClick={back}
        >
          <IconChevronRightOutlineRegular />
        </button>
        {path.length > 2 && (
          <button type="button" onClick={() => setPath([id])}>
            {t('original')}
          </button>
        )}
      </span>
    ) : null
  if (error)
    return (
      <Fallback
        scope={scope}
        copyKey={id}
        spec={error.record?.spec}
        text={
          error.record
            ? figureText(
                error.record.spec,
                readProgress(progressKey(scope, current, error.record.spec)),
                '',
                true,
              )
            : unavailable(id)
        }
      >
        <div className="vr-status">
          {error.message}
          {path.length > 1 && <button onClick={back}>{t('back')}</button>}
          <button onClick={() => setRetry(retry + 1)}>{t('retry')}</button>
          <RepairDraft insert={insert} reference={current} />
        </div>
      </Fallback>
    )
  if (loaded?.figures) {
    const { id, spec } = loaded.record
    return (
      <section>
        <strong>{spec.title}</strong>
        {spec.description && <p>{spec.description}</p>}
        {history}
        {loaded.figures.map((figure, i) => (
          <Inline key={id + i} scope={scope + '/' + id + '/' + i} spec={figure} insert={insert} />
        ))}
      </section>
    )
  }
  return loaded ? (
    <Card
      scope={scope}
      copyKey={id}
      key={loaded.record.id}
      {...loaded}
      generationMs={loaded.record.id === id ? generationMs : undefined}
      history={history}
      insert={insert}
      grade={grade}
      submitQuiz={submitQuiz}
    />
  ) : (
    <Pending anchor={anchor} />
  )
}
function Inline({ copyKey, spec, draft = false, scope, insert, grade, submitQuiz, generationMs }) {
  const [anchor, active] = useOnApproach(draft)
  const [retry, retryLoad] = useState(0)
  const [asset, setAsset] = useState(null)
  const type = spec.type
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    const start = performance.now()
    rendererCode(anchor.current, type, signal)
      .then((code) => {
        if (!signal.aborted) setAsset({ type, code, loadMs: performance.now() - start })
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setAsset({ type, error: loadMessage(signal, false, cause) })
      })
    return () => controller.abort()
  }, [active, type, retry])
  if (asset?.type !== type) return <Pending anchor={anchor} spec={spec} />
  if (asset.error)
    return (
      <Fallback scope={scope} copyKey={copyKey} spec={spec} text={figureText(spec, undefined, '', true)}>
        <div className="vr-status">
          {asset.error}
          <button
            onClick={() => {
              setAsset(null)
              retryLoad((n) => n + 1)
            }}
          >
            {t('retry')}
          </button>
        </div>
      </Fallback>
    )
  return (
    <Card
      copyKey={copyKey}
      key={draft ? 'draft' : 'final'}
      scope={scope}
      insert={insert}
      grade={grade}
      submitQuiz={submitQuiz}
      record={{ version: 1, spec }}
      code={asset.code}
      generationMs={generationMs}
      loadMs={asset.loadMs}
      draft={draft}
    />
  )
}
// Throttle prefix parsing independently of the host token cadence. Completed
// fences bypass this delay, even if the rest of the answer is still streaming.
function Progress({ raw, title, type }) {
  const [prefix, setPrefix] = useState(raw)
  const latest = useRef(raw)
  latest.current = raw
  const pending = raw !== prefix
  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => setPrefix(latest.current), 160)
    return () => clearTimeout(timer)
  }, [pending, prefix])
  const draft = useMemo(
    () => (type === 'svg' ? svgDraft(title, prefix) : type ? undefined : draftSpec(prefix)),
    [prefix, type, title],
  )
  if (draft) return <Inline key={draft.type} spec={draft} draft />
  return (
    <div className="vr-status vr-progress" role="status">
      {title || t('generating')}
      {type === 'interactive' && prefix ? t('received') + prefix.length + t('characters') : ''}
    </div>
  )
}

// A completed card on first sight is a replay or a single delivery, not a zero-ms generation.
function useGeneration(scope, partial, complete) {
  const start = useRef()
  const [sample, setSample] = useState()
  React.useLayoutEffect(() => {
    if (partial) {
      start.current = { scope, time: performance.now() }
      setSample(undefined)
    } else {
      if (complete && start.current && start.current.scope === scope)
        setSample({ scope, complete, ms: performance.now() - start.current.time })
      start.current = undefined
    }
  }, [scope, partial, complete])
  return sample && sample.scope === scope && sample.complete === complete ? sample.ms : undefined
}

const repairSlots = new WeakMap()
function RepairSlot({ children, ...props }) {
  const [code, replace] = useState()
  return (
    <div
      style={{ display: 'contents' }}
      data-vr-repair-slot=""
      ref={(el) => {
        if (el) repairSlots.set(el, replace)
      }}
    >
      {code ? <Fence {...props} code={code} /> : children}
    </div>
  )
}

function Fence({ code, children, streaming, scope, insert, grade, submitQuiz }) {
  const language = useLanguage()
  const raw = code.trim()
  const result = useMemo(() => {
    if (!inlineCandidate(raw)) return null
    if (streaming && !raw.endsWith(raw[0] === '[' ? ']' : raw[0] === '"' ? '"' : '}'))
      return { error: t('json') }
    try {
      return { spec: parseInline(raw) }
    } catch (e) {
      return {
        error: diagnosis(e, language === 'en'),
        evidence: diagnosis(e, language === 'en', true),
        expression: e instanceof ExpressionError,
      }
    }
  }, [raw, streaming, language])
  const spec = result?.spec
  const generationMs = useGeneration(scope, !!(streaming && result && !spec), spec ? raw : undefined)
  if (isId(raw))
    return (
      <Visual scope={scope} key={raw} id={raw} insert={insert} grade={grade} submitQuiz={submitQuiz} />
    )
  if (spec)
    return (
      <div
        style={{ display: 'contents' }}
        data-vr-streaming={streaming ? '' : undefined}
        data-vr-fence={fenceFingerprint(raw)}
        data-vr-group={quizGroup(spec)}
        data-vr-source={progressKey(scope, null, spec)}
      >
        <Inline
          copyKey={raw}
          spec={spec}
          generationMs={generationMs}
          scope={scope}
          insert={insert}
          grade={grade}
          submitQuiz={submitQuiz}
        />
      </div>
    )
  if (streaming && raw.length <= maxInlineLength) return <Progress raw={raw} />
  const redact = failedQuiz(raw)
  if (!result && !redact && raw.length <= maxInlineLength) return children
  const error = result?.error || (redact ? t('json') : 'VR-110 · ' + t('oversize'))
  return (
    <RepairSlot scope={scope} insert={insert} grade={grade} submitQuiz={submitQuiz}>
      <Fallback scope={scope} copyKey={raw} text={unavailable(raw)}>
        <RepairDraft
          insert={insert}
          reference={JSON.stringify(unavailable(raw).split('\n')[0].slice(0, 96))}
          evidence={result?.evidence || error}
        />
        {redact ? (
          <div className="vr-invalid">
            {t('parse')} · {error}
          </div>
        ) : (
          <details className="vr-invalid">
            <summary>
              {result?.expression ? t('expression') : t('parse')} · {error}
              {t('openSource')}
            </summary>
            <pre>{raw.slice(0, maxInlineLength)}</pre>
          </details>
        )}
      </Fallback>
    </RepairSlot>
  )
}
function Tool({ block, phase, insert, scope, grade, submitQuiz }) {
  useLanguage()
  const [show, toggle] = useState(false)
  const id = phase === 'result' && !block.isError ? resultId(block) : undefined
  const generationMs = useGeneration(scope, phase !== 'result', id)
  if (phase !== 'result') {
    // DSH republishes only fields observed during render, even if block
    // identity stays the same. Never evaluate an incomplete custom program.
    const type = block.args?.text?.('type')
    const title = block.args?.text?.('title')?.slice(0, 160)
    const content = type === 'svg' || type === 'interactive' ? block.args?.text?.('content') : ''
    return <Progress raw={content || ''} type={type || 'tool'} title={title} />
  }
  if (block.isError)
    return <span className="vr-status">{block.content?.[0]?.text || t('generationError')}</span>
  if (!isId(id)) return <span>DSH Visual Response</span>
  return (
    <div>
      <button type="button" className="vr-tool" aria-expanded={show} onClick={() => toggle(!show)}>
        <Icon name="graph" />
        {show ? t('hide') : t('show')}
      </button>
      {show && (
        <Visual
          scope={scope}
          key={id}
          id={id}
          insert={insert}
          grade={grade}
          submitQuiz={submitQuiz}
          generationMs={generationMs}
        />
      )}
    </div>
  )
}
// The action row mounts only on completion. During generation, keep the
// original readable until the replacement actually starts showing text.
function LiveRepair({ useChat }) {
  const anchor = useRef()
  const turn = useChat((s) => s.timeline?.turnOrder?.at(-1))
  const practice = useChat((s) => !s.timeline?.turns?.get(turn)?.end && practiceTurn(s, turn))
  React.useLayoutEffect(() => {
    if (practice) return watchPractice(anchor.current, turn, true)
  }, [turn, practice])
  const pair = useChat((s) => repairPair(s, turn, true))
  const patch = useChat((s) => {
    if (!pair) return false
    const reply = s.nodes.get(JSON.parse(pair)[1])
    const first = reply?.data.blocks?.find((b) => b.kind === 'text' && b.text.trim())
    return /^[`~]/.test(first?.text.trimStart())
  })
  React.useLayoutEffect(() => {
    if (!pair) return
    const root = anchor.current.closest('[data-conversation-scroll]')
    const nodes = replyNodes(root, turn, pair)
    if (nodes)
      return hideReply(
        nodes[inUse(nodes[0]) || (patch && nodes[0].querySelector('[data-vr-repair-slot]')) ? 1 : 0],
        'stream',
      )
  }, [turn, pair, patch])
  return pair || practice ? <span ref={anchor} hidden /> : null
}

function Input(props) {
  return (
    <>
      <Modes {...props} />
      {props.useChat && <LiveRepair useChat={props.useChat} />}
    </>
  )
}

// The native action slot supplies a message id. Resolve the turn only within
// its own row, even when the same session is visible in another pane.
function ReplyActions({ useChat, messageId }) {
  const anchor = useRef()
  const [turn, setTurn] = useState()
  React.useLayoutEffect(() => {
    setTurn(Number(anchor.current.closest('[data-turn-tail]')?.dataset.turnTail))
  }, [messageId])
  const pair = useChat((snapshot) => Number.isSafeInteger(turn) && repairPair(snapshot, turn))
  const [first, last] = pair ? JSON.parse(pair) : []
  const before = useChat((s) => first && s.nodes.get(first)?.data.blocks)
  const after = useChat((s) => last && s.nodes.get(last)?.data.blocks)
  const patch = useMemo(() => before && repairParts(before, replyParts(after)), [before, after])
  return (
    <span ref={anchor} style={{ display: 'contents' }}>
      {pair && patch !== null && (
        <ReplySwitch key={messageId} turn={turn} pair={pair} patch={patch?.raw} />
      )}
    </span>
  )
}

function ReplySwitch({ turn, pair, patch }) {
  useLanguage()
  const nav = useRef()
  const [original, selectOriginal] = useState()
  React.useLayoutEffect(() => {
    const nodes = replyNodes(nav.current.closest('[data-chat-flow]'), turn, pair)
    if (!nodes) return selectOriginal(undefined)
    // A retry must not dismiss an open figure or strand keyboard focus.
    if (original === undefined) return selectOriginal(inUse(nodes[0]))
    if (nav.current.contains(document.activeElement))
      nav.current.querySelector('button:enabled')?.focus({ preventScroll: true })
    if (!patch) return hideReply(nodes[original ? 1 : 0])
    const slots = nodes[0].querySelectorAll('[data-vr-repair-slot]')
    const replace = slots.length === 1 && repairSlots.get(slots[0])
    if (!replace) return
    const show = hideReply(nodes[1])
    if (!original) replace(patch)
    return () => {
      replace(undefined)
      show()
    }
  }, [turn, pair, original, patch])
  return (
    <span
      ref={nav}
      className="vr-reply-switch"
      role="group"
      aria-label={t('replyVersions')}
      hidden={original === undefined}
      data-vr-attempt={original ? 1 : 2}
    >
      <button
        type="button"
        title={t('previousReply')}
        aria-label={t('previousReply')}
        disabled={original}
        onClick={() => selectOriginal(true)}
      >
        <IconChevronLeftOutlineRegular aria-hidden="true" />
      </button>
      <span aria-live="polite" aria-atomic="true" title={t(original ? 'originalReply' : 'retriedReply')}>
        {original ? '1 / 2' : '2 / 2'}
      </span>
      <button
        type="button"
        title={t('nextReply')}
        aria-label={t('nextReply')}
        disabled={!original}
        onClick={() => selectOriginal(false)}
      >
        <IconChevronRightOutlineRegular aria-hidden="true" />
      </button>
    </span>
  )
}

function Tail({ useChat, turn, insert, scope, grade, submitQuiz }) {
  useLanguage()
  const original = useChat((snapshot) => {
    const pair = repairPair(snapshot, turn.turn, false, true)
    return pair && snapshot.nodes.get(JSON.parse(pair)[0]).data.blocks
  })
  const previous = useChat((snapshot) => {
    const pair = repairPair(snapshot, turn.turn)
    return pair && snapshot.nodes.get(JSON.parse(pair)[0]).data.blocks
  })
  const missing = useChat((snapshot) => missingIds(snapshot, turn.turn))
  const blocks = useChat(
    (snapshot) => snapshot.timeline?.turns?.get(turn.turn)?.data?.get('turn-tail')?.closing?.blocks,
  )
  const keys = useChat((snapshot) =>
    JSON.stringify(
      snapshot.locations
        .getTurn(turn.turn)
        .filter((key) => snapshot.nodes.get(key)?.kind === 'assistant-step'),
    ),
  )
  const marker = useRef()
  const practice = useChat((s) => practiceTurn(s, turn.turn))
  React.useLayoutEffect(() => {
    if (practice) return watchPractice(marker.current, turn.turn, false)
  }, [turn.turn, practice, blocks, keys])
  const [status, feedback] = useState('')
  const tokens = useMemo(
    () =>
      replyParts(original ? [...original, { kind: 'text', text: '\n\n' }, ...blocks] : blocks, missing),
    [original, blocks, missing],
  )
  useEffect(() => {
    if (!marker.current) return
    return bindAnswerCopy(
      marker.current,
      turn.turn,
      tokens,
      scope,
      original ? JSON.parse(keys).slice(0, -1) : JSON.parse(keys),
      async (id) => (await load('record?id=' + id, AbortSignal.timeout(3000), scope)).json(),
      feedback,
      previous,
      practice,
    )
  }, [turn.turn, tokens, scope, keys, previous, original, practice])
  if (!practice && !previous && !tokens.some((t) => typeof t !== 'string')) return null
  return (
    <>
      {missing &&
        missing
          .split(',')
          .map((id) => (
            <Visual
              scope={scope}
              key={id}
              id={id}
              insert={insert}
              grade={grade}
              submitQuiz={submitQuiz}
            />
          ))}
      <span ref={marker} role="status" className="vr-copy-feedback" hidden={!status}>
        {status}
      </span>
    </>
  )
}
export const plugin = {
  inject: ['slots', 'sessions', 'conversation', 'locale'],
  apply(ctx) {
    ctx.effect(() => connectLocale(ctx.locale), 'dsh-visual-response.locale')
    installPresetNames(ctx)
    watchPresets(ctx)
    const id = 'dsh-visual-response'
    ctx.slots.inject('settings.section', () =>
      ctx.slots.register(
        { name: 'settings.section', id, order: 1, label: () => t('preferences') },
        () => <GlobalPreferences sessions={ctx.sessions.list} />,
      ),
    )
    ctx.slots.inject('settings.section.icon', () =>
      ctx.slots.register({ name: 'settings.section.icon', id }, PreferenceIcon),
    )
    const fence = 'conversation.chat.markdown.fence',
      tool = 'tool.call.toolview'
    ctx.effect(() => {
      if (typeof styles !== 'undefined' && styles.insert) return styles.insert(css)
      const node = document.createElement('style')
      node.textContent = css
      document.head.append(node)
      return () => node.remove()
    }, 'dsh-visual-response.styles')
    ctx.effect(installSelectionCopy, 'dsh-visual-response.copy')
    const inject = (scope) => {
      const binding = ctx.sessions?.binding(scope)
      return {
        scope,
        submitQuiz(items, warn, reference) {
          return submitChoices(ctx.sessions, binding, scope, items, warn, reference)
        },
        grade(spec, data, key) {
          const session = ctx.sessions?.list?.getSnapshot()?.byId[scope]
          if (session?.projectionValues?.agentPreset === 'visual-learning')
            recordGrade(scope, spec, data, key)
        },
        insert(text, owner, append) {
          if (!binding || ctx.sessions.binding(scope) !== binding) return false
          try {
            return insertDraft(ctx.conversation.input, binding, text, owner, append)
          } catch {
            return false
          }
        },
      }
    }
    const left = 'conversation.input.left'
    ctx.slots.inject(left, () =>
      ctx.slots.register(
        {
          name: left,
          id: 'dsh-visual-response/mode',
          inject(session) {
            // Share the native picker's read-only store. It also knows the
            // staged selection before a new chat has a preset projection.
            const picker = ctx.slots
              .entries?.(left)
              .find(
                (entry) =>
                  entry.options.id === 'agent-preset' && entry.locale === 'settings.agentPreset',
              )
            const agentPresetSeat = picker?.inject?.(session)?.hooks?.agentPresetSeat
            return { session, ...(agentPresetSeat && { hooks: { agentPresetSeat } }) }
          },
        },
        Input,
      ),
    )
    const actions = 'conversation.chat.assistant-actions'
    ctx.slots.inject(actions, () =>
      ctx.slots.register({ name: actions, id: 'dsh-visual-response/replies', order: 20 }, ReplyActions),
    )
    const tail = 'conversation.chat.turnTail'
    ctx.slots.inject(tail, () =>
      ctx.slots.register({ name: tail, id: 'dsh-visual-response/tail', inject }, Tail),
    )
    // Some model replies shorten the language tag. Route only this specific
    // alias through the same validated fence, never ordinary Markdown code.
    for (const key of visualTags) {
      ctx.slots.inject(fence, () =>
        ctx.slots.register(
          {
            name: fence,
            key,
            id: key === 'dsh-visual' ? 'dsh-visual-response/fence' : 'dsh-visual-response/fence-short',
            inject,
          },
          Fence,
        ),
      )
    }
    ctx.slots.inject(tool, () => ctx.slots.register({ name: tool, key: 'visualize', inject }, Tool))
  },
}
