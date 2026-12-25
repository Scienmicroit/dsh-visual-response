import React, { useMemo, useState, useRef, useLayoutEffect } from 'react'
import {
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { chartFacts, chartTable, clipboardRows } from '../table.js'
import { t, useLanguage } from './locale.js'

export function ChartData({ spec, download, close }) {
  const language = useLanguage()
  const en = language === 'en'
  const { columns, rows, stats, pie } = useMemo(() => {
    const p = JSON.parse(spec.content)
    return { ...chartTable(p, en), stats: chartFacts(p)?.series, pie: p.kind === 'pie' }
  }, [spec, en])
  const format = (x) => (Number.isFinite(x) ? String(Number(x.toPrecision(12))) : '—')
  const percent = (x) => (Number.isFinite(x) ? format(+x.toFixed(2)) + '%' : '—')
  const [page, setPage] = useState(0)
  const [message, setMessage] = useState('')
  const scroller = useRef()
  const back = useRef()
  useLayoutEffect(() => {
    back.current.focus({ preventScroll: true })
  }, [])
  useLayoutEffect(() => {
    scroller.current.scrollTop = 0
  }, [page])
  const count = 100
  const start = page * count
  async function copy() {
    try {
      await navigator.clipboard.writeText(clipboardRows(columns, rows))
      setMessage(t('copiedData'))
    } catch {
      setMessage(t('manualCopy'))
    }
  }
  return (
    <div
      className="vr-data"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          close()
        }
      }}
    >
      <div>
        <button type="button" ref={back} aria-label={t('closeData')} onClick={close}>
          <IconChevronLeftOutlineRegular /> {t('closeData')}
        </button>
        <button type="button" onClick={copy}>
          {t('copyData')}
        </button>
        <button type="button" onClick={download}>
          {t('csv')}
        </button>
      </div>
      <div className="vr-grid" ref={scroller} tabIndex={0}>
        <table aria-label={t('dataNote')}>
          <thead>
            <tr>
              {columns.map((column, i) => (
                <th scope="col" key={i}>
                  {column}
                </th>
              ))}
              {pie && <th scope="col">{en ? 'Share' : '占比'}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + count).map((row, i) => (
              <tr key={i}>
                {row.map((value, j) => (
                  <td key={j}>{value}</td>
                ))}
                {pie && <td>{percent(stats[start + i].share)}</td>}
              </tr>
            ))}
          </tbody>
          {stats && !pie && rows.length > 1 && (
            <tfoot>
              {[
                ['min', en ? 'Minimum' : '最小值'],
                ['max', en ? 'Maximum' : '最大值'],
                ['delta', en ? 'Last − first' : '末项 − 首项'],
                ['rate', en ? 'Change from first' : '相对首项变化率'],
              ].map(([key, label]) => (
                <tr key={key}>
                  <td>{label}</td>
                  {stats.map((s, j) => (
                    <td key={j}>{key === 'rate' ? percent(s.rate) : format(s[key])}</td>
                  ))}
                </tr>
              ))}
            </tfoot>
          )}
        </table>
      </div>
      <div>
        <span role="status">{message || t('dataNote')}</span>
        {rows.length > count && (
          <button
            type="button"
            disabled={!page}
            aria-label={t('prevRows')}
            onClick={() => setPage(page - 1)}
          >
            <IconChevronLeftOutlineRegular />
          </button>
        )}
        {start + 1}–{Math.min(start + count, rows.length)} / {rows.length}
        {rows.length > count && (
          <button
            type="button"
            disabled={start + count >= rows.length}
            aria-label={t('nextRows')}
            onClick={() => setPage(page + 1)}
          >
            <IconChevronRightOutlineRegular />
          </button>
        )}
      </div>
    </div>
  )
}
