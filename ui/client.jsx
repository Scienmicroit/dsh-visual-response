import { mathKinds } from '../math.js'
import { actionsFor, intents, actionPrompt } from '../actions.js'
import { answerColors } from './palette.js'
import { modelDirectory } from './effort.js'
import { recordGrade } from './learning.jsx'
import { softwareKinds } from '../software.js'
import React, { useState, useRef, useEffect, useMemo } from 'react'
import template from '../engine/frame.html'
import { figureWidth } from './figure-width.js'
import css from './style.css'
import { Modes } from './modes.jsx'
import { isId, storedFigures, svgViewBox } from '../spec.js'
import { resultId, missingIds } from './tail.js'
import { parseInline, draftSpec, svgDraft, maxInlineLength, savedPlot } from './inline.js'
import { question } from './question.js'
import { inheritProgress, progressKey, readProgress, saveProgress } from './progress.js'
import { watchSteps } from './step-links.js'
import { registerCopy, bindAnswerCopy, installSelectionCopy, answerParts, unavailable } from './copy.js'
import { figureText } from './copy-text.js'
import { attachMotion } from './motion.js'
import { observeVisibility, watchFrame } from './visibility.js'
import { ExpressionError } from '../math.js'

const api = '/api/dsh-visual-response/'
const renderTimeout = '加载超时 · 图表在可见区域等待了 15 秒，仍未完成绘制。'
const icons = {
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
  return template.replace(/__TOKEN__|__DATA__|__RUNTIME__/g, (k) =>
    k === '__DATA__' ? data : k === '__TOKEN__' ? nonce : code.replace(/<\/script/gi, '<\\/script'),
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
function Card({ copyKey, record, code, draft = false, scope, history, insert, grade, seed }) {
  const { id, spec, version } = record
  const lesson = useMemo(() => (spec.type === 'lesson' ? JSON.parse(spec.content) : null), [spec])
  const maxWidth = useMemo(() => (draft ? undefined : figureWidth(spec, lesson)), [draft, spec, lesson])
  const [copyFallback, setCopyFallback] = useState(false)
  const [manual, setManual] = useState('')
  const asked = useRef(false)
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
  const key = useMemo(
    () => (draft ? null : progressKey(scope, record.fromInline ? null : id, mounted)),
    [draft, scope, id, mounted],
  )
  const saved = useMemo(() => ({ current: readProgress(key) ?? seed }), [key, mounted])
  const [example, setExample] = useState(null)
  const temporary = example?.owner === saved
  const progress = temporary ? example : saved
  const visible = useRef('')
  const text = () => figureText(mounted, progress.current, error ? '' : visible.current, !!error)
  useEffect(() => {
    if (!draft) return registerCopy(slot.current, copyKey, scope, text)
  }, [mounted, progress, draft, copyKey, scope, error])
  const nonce = useMemo(token, [attempt, dark, id, mounted, key, progress])
  const retried = useRef(false)
  const [theme, setTheme] = useState(null)
  React.useLayoutEffect(() => {
    const root =
      slot.current.closest('[data-chat-node-key]') ??
      slot.current.closest('[data-text-interaction-source]')
    setTheme({ spec: mounted, bindings: draft ? [] : answerColors(root, mounted) })
  }, [mounted, draft])
  const html = useMemo(
    () =>
      theme?.spec === mounted
        ? makePage(mounted, dark, nonce, code, draft, progress.current, theme.bindings)
        : undefined,
    [mounted, dark, nonce, code, draft, theme],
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
    visible.current = ''
    setReady(false)
    asked.current = false
    setCopyFallback(false)
    setManual('')
    dialog.current.style.removeProperty('--vr-content-height')
    slot.current.style.removeProperty('--vr-measured-width')
    fail('')
    notify('')
    const monitor = watchFrame(frame.current, {
      pause: () => send('pause'),
      resume: () => send('resume'),
      onTimeout: () => fail(renderTimeout),
    })
    let steps
    const onMessage = (e) => {
      if (e.source !== frame.current?.contentWindow || e.data?.token !== nonce) return
      const { event, data } = e.data
      if (event === 'width' && !draft && Number.isSafeInteger(data) && data > 0 && data <= 8192) {
        slot.current.style.setProperty('--vr-measured-width', Math.max(380, data) + 'px')
      }
      if (
        event === 'size' &&
        Number.isSafeInteger(data) &&
        data > 0 &&
        dialog.current.dataset.modal !== 'open'
      ) {
        dialog.current.style.setProperty('--vr-content-height', data + 'px')
      }
      if (event === 'grade' && !draft && !temporary && !readOnly) grade?.(mounted, data)
      if (event === 'state' && !draft && data?.state) {
        const { visible: labels, ...snapshot } = data
        visible.current = typeof labels === 'string' ? labels.slice(0, 16000) : ''
        progress.current = snapshot
        if (data.total && !steps) {
          steps = watchSteps(slot.current, mounted, (index, modified) => {
            setSource(false)
            if (modified) setExample({ owner: saved, pending: index })
            else send('seek', index)
          })
        }
        steps?.update(data)
        if (!readOnly && !temporary) saveProgress(key, snapshot)
        if (temporary && progress.pending !== undefined) {
          const target = progress.pending
          delete progress.pending
          if (target < data.total) send('seek', target)
          else notify('原图中找不到这一步。')
        }
      }
      if (event === 'summary' && asked.current && !draft && typeof data === 'string') {
        const action = asked.current
        asked.current = false
        const text =
          action === true
            ? question(record, progress.current, data)
            : actionPrompt(action, record, progress.current, data)
        if (dialog.current.hasAttribute('data-modal')) motion.current?.close()
        if (insert?.(text)) notify('已追加到输入框，编辑后可发送。')
        else {
          setManual(text)
          notify('可复制下方追问。')
        }
      }
      if (event === 'ready') {
        monitor.finish()
        retried.current = false
        setReady(true)
        fail('')
      }
      if (event === 'failure') {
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
      if (event === 'exportError') notify('图片导出失败，可改用 HTML。')
      if (event === 'png' && typeof data === 'string' && data.startsWith('data:image/png;base64,')) {
        const bytes = Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0))
        save(new Blob([bytes], { type: 'image/png' }), basename + '.png')
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      monitor.dispose()
      steps?.dispose()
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
  const syncLayout = () => send(dialog.current.dataset.modal === 'open' ? 'fullscreen' : 'inline')
  React.useLayoutEffect(syncLayout, [phase, nonce])
  useEffect(() => {
    if (draft && (ready || error) && spec !== mounted) send('preview', spec.content)
  }, [draft, ready, error, spec, mounted, nonce])
  const restart = () => {
    retried.current = false
    progress.current = undefined
    if (!temporary) saveProgress(key)
    setSource(false)
    reset((v) => v + 1)
  }
  const exportHTML = () => {
    const math =
      mounted.type === 'function' ||
      (mounted.type === 'lesson' && mathKinds.includes(JSON.parse(mounted.content).kind))
    const standalone =
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>DSH Visual Response</title><style>body{margin:0}iframe{display:block;width:100%;height:100dvh;border:0}</style><iframe sandbox="allow-scripts" srcdoc="' +
      makePage(
        mounted,
        dark,
        token(),
        code,
        false,
        math ? progress.current : undefined,
        theme?.bindings,
        true,
      )
        .replaceAll('&', '&amp;')
        .replaceAll('"', '&quot;')
        .replaceAll('<', '&lt;') +
      '"></iframe>'
    save(new Blob([standalone], { type: 'text/html' }), basename + '.html')
  }
  const repair = async () => {
    try {
      await navigator.clipboard.writeText(
        id
          ? '请重新调用 visualize 修正「' +
              spec.title +
              '」，previous 为 ' +
              id +
              '。错误信息为 ' +
              error
          : '请在正文中重新绘制「' + spec.title + '」。错误信息为 ' + error,
      )
      notify('已复制，请粘贴到对话中重新生成。')
    } catch {
      notify('请在对话中要求重新生成这张图。')
    }
  }
  const readOnly =
    spec.static ||
    (spec.type === 'lesson' && ['ns', 'matrix', ...softwareKinds].includes(lesson.kind)) ||
    ['drawing', 'svg', 'diagram', 'formula'].includes(spec.type)
  const actions = draft ? [] : actionsFor(mounted)
  const compact = !!readOnly && !draft && !history && version <= 1
  const modal = phase !== 'inline'
  const full = modal ? '退出全屏' : '全屏'
  return (
    <div ref={slot} className="vr-slot" data-figure={compact || undefined} style={{ maxWidth }}>
      <dialog open ref={dialog} className="vr-card" data-dark={dark} aria-label={spec.title}>
        <div className="vr-head">
          <div className="vr-heading">{spec.title}</div>
          {history}
          {draft ? (
            <span className="vr-progress" role="status">
              正在绘制
            </span>
          ) : (
            <div className="vr-actions" role="group" aria-label="图表操作">
              <button
                type="button"
                disabled={!ready || !!error}
                title="将画面信息追加到输入框，不会自动发送"
                onClick={() => {
                  asked.current = true
                  send('question')
                }}
              >
                追问
              </button>
              <button
                type="button"
                aria-label="复制图表文字"
                title="复制图表文字"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text())
                    notify('已复制图表文字。')
                  } catch {
                    setCopyFallback(true)
                    notify('请选中下方文字手动复制。')
                  }
                }}
              >
                <Icon name="copy" />
              </button>
              <button type="button" onClick={() => send('png')} disabled={!ready || !!error}>
                <Icon name="save" /> PNG
              </button>
              <button type="button" onClick={exportHTML}>
                HTML
              </button>
              <button
                type="button"
                title="查看源码"
                aria-label="查看源码"
                aria-pressed={source}
                onClick={() => {
                  send('pause')
                  setSource(!source)
                }}
              >
                <Icon name="source" />
              </button>
              {!readOnly && (
                <button type="button" title="重置" aria-label="重置" onClick={restart}>
                  <Icon name="reset" />
                </button>
              )}
              <button
                type="button"
                ref={button}
                title={full}
                aria-label={full}
                onClick={() => motion.current.toggle()}
              >
                <Icon name={modal ? 'close' : 'expand'} />
              </button>
            </div>
          )}
        </div>
        {temporary && (
          <div className="vr-example">
            <span>正在对照正文原例，临时操作不会覆盖你的进度。</span>
            <button
              type="button"
              onClick={() => {
                setSource(false)
                setExample(null)
              }}
            >
              返回我的进度
            </button>
          </div>
        )}
        <div
          className="vr-body"
          hidden={!!error && !source && !draft}
          style={{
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
            tabIndex={source || draft ? -1 : 0}
          />
          {!ready && !error && (
            <div className="vr-loading" role="status">
              正在绘制…
            </div>
          )}
          {source && (
            <pre className="vr-source" tabIndex="0">
              {JSON.stringify({ ...record, spec: { ...spec, content: undefined } }, null, 2) +
                '\n\n' +
                spec.content}
            </pre>
          )}
        </div>
        {!draft && !source && (error || copyFallback) && (
          <div className="vr-readable">
            <strong>图表文字</strong>
            <div>{text()}</div>
            {copyFallback && !error && <button onClick={() => setCopyFallback(false)}>收起</button>}
          </div>
        )}
        {ready && !error && actions.length > 0 && (
          <div className="vr-follow" role="group" aria-label="继续对话">
            {actions.map((action) => (
              <button
                key={action}
                type="button"
                title="将当前画面和追问追加到输入框，确认后发送"
                onClick={() => {
                  asked.current = action
                  send('question')
                }}
              >
                {intents[action][0]}
              </button>
            ))}
            <span>可编辑后发送</span>
          </div>
        )}
        {!draft && error && (
          <div className="vr-alert" role="alert">
            <span>{error}</span>
            <button onClick={restart}>重试</button>
            <button onClick={repair}>复制修复请求</button>
          </div>
        )}
        {!draft && (notice || (!error && spec.description)) && (
          <div className="vr-caption" aria-live="polite">
            {notice || spec.description}
          </div>
        )}
        {manual && (
          <div className="vr-alert">
            <textarea
              aria-label="追问内容"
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
                  notify('已复制，请粘贴到对话中。')
                  setManual('')
                } catch {
                  notify('请选中文字手动复制。')
                }
              }}
            >
              复制追问
            </button>
            <button
              type="button"
              onClick={() => {
                setManual('')
                notify('')
              }}
            >
              关闭
            </button>
          </div>
        )}
      </dialog>
    </div>
  )
}
async function load(path, signal) {
  const res = await fetch(api + path, { signal })
  if (!res.ok) throw Error('无法加载图形，请确认插件已启用且本地记录仍在。')
  return res
}
function loadMessage(signal, record = false) {
  const target = record ? '本地图表记录' : '绘图组件'
  if (signal.aborted && signal.reason?.name === 'TimeoutError')
    return '加载超时 · 读取' + target + '超过 20 秒，请重试。'
  return '加载失败 · 无法读取' + target + (record ? '，请确认原记录仍在。' : '，请确认插件已启用。')
}
function Fallback({ scope, copyKey, text, children }) {
  const ref = useRef()
  useEffect(() => registerCopy(ref.current, copyKey, scope, () => text), [copyKey, scope, text])
  return (
    <div ref={ref} className="vr-fallback">
      <div className="vr-readable">
        <strong>图表文字</strong>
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
  return [ref, active]
}

function Pending({ anchor, spec }) {
  const bounds = spec?.type === 'svg' && svgViewBox(spec.content)
  const style = bounds
    ? { aspectRatio: bounds[2] / bounds[3], maxWidth: figureWidth(spec) }
    : { minHeight: spec?.height || 260 }
  return (
    <div ref={anchor} className="vr-slot vr-pending" style={style} aria-busy="true">
      <div className="vr-status">{spec?.title || '正在加载可视化…'}</div>
    </div>
  )
}
function Visual({ id, insert, scope, grade }) {
  const [anchor, active] = useOnApproach()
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
    let fallback
    ;(async () => {
      const record = await (await load('record?id=' + current, signal)).json()
      if (record.id !== current) throw Error('图形标识不匹配')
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
      const code = await (await load(record.spec.type, signal)).text()
      let seed
      const previous = record.spec.previous
      if (previous && !readProgress(progressKey(scope, record.id, record.spec))) {
        try {
          const parent = await (
            await load('record?id=' + previous, AbortSignal.any([signal, AbortSignal.timeout(1500)]))
          ).json()
          if (parent.id === previous) seed = inheritProgress(parent, record.spec, scope)
        } catch {
          // A missing previous version must not prevent displaying the new one.
        }
      }
      if (!signal.aborted) {
        set({ record, code, seed })
        wait(false)
      }
    })().catch(() => {
      if (!controller.signal.aborted) {
        fail({ message: loadMessage(signal, !fallback), record: fallback })
        wait(false)
      }
    })
    return () => controller.abort()
  }, [active, current, retry, scope])
  const older = loaded?.record.spec.previous
  const back = () => setPath(path.slice(0, -1))
  const history =
    older || path.length > 1 ? (
      <span className="vr-history" aria-label="版本历史">
        <button
          type="button"
          title="上一版本"
          aria-label="上一版本"
          disabled={pending || !older || path.includes(older)}
          onClick={() => setPath([...path, older])}
        >
          ‹
        </button>
        v{loaded.record.version}
        <button
          type="button"
          title="下一版本"
          aria-label="下一版本"
          disabled={pending || path.length === 1}
          onClick={back}
        >
          ›
        </button>
        {path.length > 2 && (
          <button type="button" onClick={() => setPath([id])}>
            返回原图
          </button>
        )}
      </span>
    ) : null
  if (error)
    return (
      <Fallback
        scope={scope}
        copyKey={id}
        text={
          error.record
            ? figureText(
                error.record.spec,
                readProgress(
                  progressKey(scope, error.record.fromInline ? null : current, error.record.spec),
                ),
                '',
                true,
              )
            : unavailable(id)
        }
      >
        <div className="vr-status">
          {error.message}
          {path.length > 1 && <button onClick={back}>返回</button>}
          <button onClick={() => setRetry(retry + 1)}>重试</button>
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
      history={history}
      insert={insert}
      grade={grade}
    />
  ) : (
    <Pending anchor={anchor} />
  )
}
function Inline({ copyKey, spec, draft = false, scope, insert, grade }) {
  const [anchor, active] = useOnApproach(draft)
  const [retry, retryLoad] = useState(0)
  const [asset, setAsset] = useState(null)
  const type = spec.type
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    load(type, signal)
      .then((r) => r.text())
      .then((code) => {
        if (!signal.aborted) setAsset({ type, code })
      })
      .catch(() => {
        if (!controller.signal.aborted) setAsset({ type, error: loadMessage(signal) })
      })
    return () => controller.abort()
  }, [active, type, retry])
  if (asset?.type !== type) return <Pending anchor={anchor} spec={spec} />
  if (asset.error)
    return (
      <Fallback
        scope={scope}
        copyKey={copyKey}
        text={figureText(spec, readProgress(progressKey(scope, null, spec)), '', true)}
      >
        <div className="vr-status">
          {asset.error}
          <button
            onClick={() => {
              setAsset(null)
              retryLoad((n) => n + 1)
            }}
          >
            重试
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
      record={{ version: 1, spec }}
      code={asset.code}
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
      {title || '正在生成可视化'}
      {type === 'interactive' && prefix ? ' · 已接收 ' + prefix.length + ' 字符' : ''}
    </div>
  )
}

function Fence({ code, children, streaming, scope, insert, grade }) {
  const raw = code.trim()
  const result = useMemo(() => {
    if (!raw.startsWith('{')) return null
    if (streaming && !raw.endsWith('}')) return { error: '图形 JSON 不完整' }
    try {
      return { spec: parseInline(raw) }
    } catch (e) {
      return { error: e.message, expression: e instanceof ExpressionError }
    }
  }, [raw, streaming])
  const spec = result?.spec
  if (isId(raw)) return <Visual scope={scope} key={raw} id={raw} insert={insert} grade={grade} />
  if (spec) return <Inline copyKey={raw} spec={spec} scope={scope} insert={insert} grade={grade} />
  if (streaming && raw.length <= maxInlineLength) return <Progress raw={raw} />
  if (!result && raw.length <= maxInlineLength) return children
  return (
    <Fallback scope={scope} copyKey={raw} text={unavailable(raw)}>
      <details className="vr-invalid">
        <summary>
          {result?.expression ? '表达式错误' : '图形解析失败'} · {result?.error || '图形过大'} · 查看源码
        </summary>
        <pre>{raw.slice(0, maxInlineLength)}</pre>
      </details>
    </Fallback>
  )
}
function Tool({ block, phase, insert, scope, grade }) {
  const [show, toggle] = useState(false)
  if (phase !== 'result') {
    // DSH republishes only fields observed during render, even if block
    // identity stays the same. Never evaluate an incomplete custom program.
    const type = block.args?.text?.('type')
    const title = block.args?.text?.('title')?.slice(0, 160)
    const content = type === 'svg' || type === 'interactive' ? block.args?.text?.('content') : ''
    return <Progress raw={content || ''} type={type || 'tool'} title={title} />
  }
  if (block.isError)
    return <span className="vr-status">{block.content?.[0]?.text || '可视化生成失败'}</span>
  const id = resultId(block)
  if (!isId(id)) return <span>DSH Visual Response</span>
  return (
    <div>
      <button type="button" className="vr-tool" aria-expanded={show} onClick={() => toggle(!show)}>
        <Icon name="graph" />
        {show ? '收起预览' : '查看可视化'}
      </button>
      {show && <Visual scope={scope} key={id} id={id} insert={insert} grade={grade} />}
    </div>
  )
}
function Tail({ useChat, turn, insert, scope, grade }) {
  const missing = useChat((snapshot) => missingIds(snapshot, turn.turn))
  const blocks = useChat(
    (snapshot) => snapshot.timeline?.turns?.get(turn.turn)?.data?.get('turn-tail')?.closing?.blocks,
  )
  const keys = useChat((snapshot) => JSON.stringify(snapshot.locations.getTurn(turn.turn)))
  const marker = useRef()
  const [status, feedback] = useState('')
  const tokens = useMemo(
    () =>
      answerParts(
        (blocks || [])
          .filter((b) => b.kind === 'text')
          .map((b) => b.text)
          .join(''),
        missing,
      ),
    [blocks, missing],
  )
  useEffect(() => {
    if (!marker.current) return
    return bindAnswerCopy(
      marker.current,
      turn.turn,
      tokens,
      scope,
      JSON.parse(keys),
      async (id) => (await load('record?id=' + id, AbortSignal.timeout(3000))).json(),
      feedback,
    )
  }, [turn.turn, tokens, scope, keys])
  if (!tokens.some((t) => typeof t !== 'string')) return null
  return (
    <>
      {missing &&
        missing
          .split(',')
          .map((id) => <Visual scope={scope} key={id} id={id} insert={insert} grade={grade} />)}
      <span ref={marker} role="status" className="vr-copy-feedback" hidden={!status}>
        {status}
      </span>
    </>
  )
}
export const plugin = {
  inject: ['slots', 'sessions', 'conversation'],
  apply(ctx) {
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
        grade(spec, data) {
          const session = ctx.sessions?.list?.getSnapshot()?.byId[scope]
          if (session?.projectionValues?.agentPreset === 'visual-learning')
            recordGrade(scope, spec, data)
        },
        insert(text) {
          if (!binding || ctx.sessions.binding(scope) !== binding) return false
          try {
            const input = ctx.conversation.input
            if (
              input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: 'append' }) !==
              'applied'
            )
              return false
            try {
              input.for(binding.ctx).focus()
            } catch {}
            return true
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
          inject: (session) => ({ session, directory: modelDirectory(ctx, session) }),
        },
        Modes,
      ),
    )
    const tail = 'conversation.chat.turnTail'
    ctx.slots.inject(tail, () =>
      ctx.slots.register({ name: tail, id: 'dsh-visual-response/tail', inject }, Tail),
    )
    // Some model replies shorten the language tag. Route only this specific
    // alias through the same validated fence, never ordinary Markdown code.
    for (const key of ['dsh-visual', 'dsh-vis']) {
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
