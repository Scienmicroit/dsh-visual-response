import { compareLabels } from './locale/format.js'
import { local } from './locale/language.js'
const fields = ['kind', 'title', 'columns', 'rows']
const text = (s, max) =>
  typeof s === 'string' &&
  s.length <= max &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(s)
const cell = (v) => v === null || typeof v === 'boolean' || Number.isFinite(v) || text(v, 500)

// Retain the original ordering and complete records. Never shift a value to
// a different column, fill a missing field with zero or export a partial row.
export function tableData(item) {
  const { title, columns, rows } = item || {}
  if (
    item?.kind !== 'table' ||
    !Object.keys(item).every((key) => fields.includes(key)) ||
    (title !== undefined && (!text(title, 160) || !title.trim())) ||
    !Array.isArray(columns) ||
    !columns.length ||
    columns.length > 12 ||
    !columns.every((c) => text(c, 80) && c.trim()) ||
    new Set(columns.map((c) => c.trim())).size !== columns.length ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 200
  )
    throw Error(
      local(
        '表格需要 1–12 个不同列名和 1–200 行数据',
        'Provide 1–12 distinct column names and 1–200 rows',
      ),
    )
  const issues = []
  const kept = rows.filter((row, i) => {
    if (Array.isArray(row) && row.length === columns.length && row.every(cell)) return true
    issues.push(
      local('第 ', 'Row ') +
        (i + 1) +
        local(
          ' 行列数或内容无效，已跳过',
          ' has invalid content or a mismatched column count. Skipped.',
        ),
    )
    return false
  })
  if (!kept.length)
    throw Error(local('表格缺少与列对应的有效数据', 'No valid rows match the table columns'))
  return { rows: kept, issues }
}

export const checkTable = (item) => tableData(item).issues

export function tableState(saved, count) {
  const query = text(saved?.query, 120) ? saved.query.replace(/[\r\n]/g, '') : ''
  const valid =
    [1, -1].includes(saved?.order) &&
    Number.isInteger(saved.column) &&
    saved.column >= 0 &&
    saved.column < count
  return { query, column: valid ? saved.column : -1, order: valid ? saved.order : 0 }
}

const normalize = (v) =>
  String(v ?? '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
function numeric(s) {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s))
}
export function visibleRows(rows, { query, column, order }) {
  const term = normalize(query)
  const visible = rows.filter((r) => !term || r.some((v) => normalize(v).includes(term)))
  if (!order) return visible
  return visible.sort((a, b) => {
    const x = normalize(a[column])
    const y = normalize(b[column])
    // Missing values stay at the end in both directions. A stable sort
    // keeps the source order of ties even after toggling directions.
    if (!x || !y) return Number(!x) - Number(!y)
    const first = numeric(x),
      second = numeric(y)
    if (first !== second) return first ? -1 : 1
    return order * (first ? Number(x) - Number(y) : compareLabels(x, y))
  })
}

function escapeCSV(value) {
  let s = String(value ?? '')
  // Quoting protects commas and line breaks. It does not neutralize formulas.
  // Also guard headings, leading invisible characters and full-width operators.
  if (typeof value === 'string' && /^[\s\p{Cf}]*[=+@-]/u.test(s.normalize('NFKC'))) s = "'" + s
  return '"' + s.replaceAll('"', '""') + '"'
}
// Preserve source precision and order. A scatter series can have its own
// sample count. Neither visibility nor chart zoom changes the original rows.
export function chartTable(p, en = false) {
  const unit = p.unit ? ' (' + p.unit + ')' : ''
  if (p.kind === 'scatter')
    return {
      columns: [en ? 'Series' : '系列', 'X', 'Y' + unit],
      rows: p.series.flatMap((s) => s.data.map(([x, y]) => [s.name, x, y])),
    }
  return {
    columns: [en ? 'Category' : '类别', ...p.series.map((s) => s.name + unit)],
    rows: p.labels.map((label, i) => [label, ...p.series.map((s) => s.data[i])]),
  }
}

// Series need not be additive. Never infer a total, a time axis or a
// percentage change from a zero/negative base.
export function seriesStats(data) {
  const first = data[0],
    last = data.at(-1)
  const delta = last - first
  return {
    first,
    last,
    delta,
    min: Math.min(...data),
    max: Math.max(...data),
    rate: first > 0 ? (delta / first) * 100 : undefined,
  }
}

export function chartFacts(p) {
  if (p.kind === 'pie') {
    const data = p.series[0].data
    const sum = data.reduce((n, x) => n + x, 0)
    return {
      totals: { sum },
      series: p.labels.map((name, i) => ({
        name: String(name),
        value: data[i],
        share: sum > 0 && Number.isFinite(sum) ? (data[i] / sum) * 100 : undefined,
      })),
    }
  }
  if (p.kind !== 'line' && p.kind !== 'bar') return
  return { series: p.series.map(({ name, data }) => ({ name, data, ...seriesStats(data) })) }
}
export function clipboardRows(columns, rows) {
  return [columns, ...rows]
    .map((row) =>
      row
        .map((value) => {
          if (typeof value === 'number') return String(value)
          return escapeCSV(value)
            .slice(1, -1)
            .replaceAll('""', '"')
            .replace(/[\t\r\n]/g, ' ')
        })
        .join('\t'),
    )
    .join('\n')
}
export function exportRows(columns, rows) {
  return '\ufeff' + [columns, ...rows].map((row) => row.map(escapeCSV).join(',')).join('\r\n') + '\r\n'
}
