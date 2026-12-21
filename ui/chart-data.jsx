import React, { useMemo, useState, useRef, useLayoutEffect } from 'react'
import {
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { chartTable, clipboardRows } from '../table.js'
import { t, useLanguage } from './locale.js'

export function ChartData({ spec, download, close }) {
  const language = useLanguage()
  const { columns, rows } = useMemo(
    () => chartTable(JSON.parse(spec.content), language === 'en'),
    [spec, language],
  )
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
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + count).map((row, i) => (
              <tr key={i}>
                {row.map((value, j) => (
                  <td key={j}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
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
