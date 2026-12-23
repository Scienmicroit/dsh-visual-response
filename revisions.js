import { validate, parameters } from './spec.js'
import { parseInline } from './ui/inline.js'

export const toolParameters = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ...parameters.properties,
    previousTitle: {
      type: 'string',
      description:
        'For a patch to an inline JSON figure without ID, supply its exact unique title instead of previous.',
    },
    patch: {
      type: 'string',
      description:
        'Revision only. JSON string of changed fields, e.g. {"numbers":[9,1]} or {"sliders":{"a":{"min":-3,"max":3}},"content":{"x":[-3,3]}}. For a single nested value prefer {"edits":[{"path":["curves",0,"expr"],"from":"x","value":"a*x"}]} with exact old values and zero-based paths inside structured content. Use edits alone. Never combine patch with a full definition.',
    },
  },
}
const object = (v) => v && typeof v === 'object' && !Array.isArray(v)
function merge(origin, changes, keys) {
  const out = { ...origin }
  for (const [key, value] of Object.entries(changes)) {
    if (!keys.includes(key)) throw Error('Unknown patch field: ' + key)
    if (value === null) delete out[key]
    else out[key] = value
  }
  return out
}
// Resolve only existing scalar fields on a private copy. An edit targeting
// a different revision must fail as a whole, even if its index still exists.
function editContent(base, edits) {
  if (
    !['function', 'chart', 'board', 'lesson', 'drawing'].includes(base.type) ||
    !Array.isArray(edits) ||
    !edits.length ||
    edits.length > 16
  )
    throw Error('Expected 1–16 edits in structured content')
  const copy = JSON.parse(base.content),
    seen = new Set()
  for (const edit of edits) {
    const path = edit?.path
    if (
      !object(edit) ||
      Object.keys(edit).length !== 3 ||
      !Array.isArray(path) ||
      !path.length ||
      path.length > 10 ||
      seen.has(JSON.stringify(path))
    )
      throw Error('Expected a unique edit path, from and value')
    seen.add(JSON.stringify(path))
    let parent = copy
    for (const [i, key] of path.entries()) {
      const valid = Array.isArray(parent)
        ? Number.isSafeInteger(key) && key >= 0
        : object(parent) &&
          typeof key === 'string' &&
          /^[a-zA-Z]\w{0,63}$/.test(key) &&
          !['constructor', 'prototype', 'kind', 'type'].includes(key)
      if (!valid || !Object.hasOwn(parent, key)) throw Error('Invalid visual edit path')
      if (i < path.length - 1) parent = parent[key]
      else {
        if (parent[key] !== edit.from)
          throw Error('Original value changed. Check the selected revision.')
        if (
          !['string', 'number', 'boolean'].includes(typeof edit.value) ||
          typeof edit.value !== typeof edit.from ||
          (typeof edit.value === 'number' && !Number.isFinite(edit.value))
        )
          throw Error('Replace a scalar with the same type')
        parent[key] = edit.value
      }
    }
  }
  return JSON.stringify(copy)
}
export function patchSpec(base, raw) {
  if (typeof raw !== 'string' || raw.length > 80000) throw Error('Expected patch JSON string')
  const delta = JSON.parse(raw)
  if (!object(delta) || !Object.keys(delta).length) throw Error('Empty patch')
  if (Object.hasOwn(delta, 'edits')) {
    if (Object.keys(delta).length !== 1) throw Error('Use edits alone')
    delta.content = editContent(base, delta.edits)
    delete delta.edits
  }
  const { sliders, ...fields } = delta
  if (sliders !== undefined) {
    if (!object(sliders) || 'controls' in fields || !Object.keys(sliders).length)
      throw Error('Expected sliders by key')
    fields.controls = (base.controls || []).slice()
    for (const [key, change] of Object.entries(sliders)) {
      const i = fields.controls.findIndex((c) => c.key === key)
      if (i < 0 || !object(change)) throw Error('Unknown slider: ' + key)
      fields.controls[i] = merge(fields.controls[i], change, ['min', 'max', 'step', 'label', 'value'])
    }
  }
  if (object(fields.content)) {
    const allowed = {
      board: ['columns', 'items'],
      drawing: ['direction', 'nodes', 'edges'],
      chart: ['labels', 'kind', 'unit', 'series', 'x', 'y'],
      function: ['curves', 'x', 'y'],
      lesson: [
        'kind',
        'a',
        'w',
        'blocks',
        'trueSide',
        'labels',
        'empty',
        'lines',
        'names',
        'diagram',
        'hint',
        'income',
        'unit',
        'weights',
        'criteria',
        'stages',
        'classes',
        'relations',
        'actors',
        'system',
        'cases',
        'entities',
        'notation',
        'external',
        'processes',
        'stores',
        'flows',
        'rows',
        'steps',
        'questions',
        'question',
        'options',
        'answer',
        'why',
        'feedback',
        'initial',
        'jobs',
        'policy',
        'quantum',
        'refs',
        'slots',
        'instructions',
        'forwarding',
        'items',
        'ops',
        'nodes',
        'edges',
        'order',
        'start',
        'directed',
        'expr',
        'at',
        'h',
        'k',
        'b',
        'n',
        'u',
        'v',
        'matrix',
        't',
      ],
    }[base.type]
    if (!allowed) throw Error('Expected replacement content string')
    fields.content = JSON.stringify(merge(JSON.parse(base.content), fields.content, allowed))
  }
  const result = merge(
    base,
    fields,
    Object.keys(parameters.properties).filter((k) => !['type', 'previous'].includes(k)),
  )
  delete result.previous
  return validate(result)
}

// Search only visible assistant text from this session. Never interpret a user
// example, tool result, discarded branch or partial program as the parent.
export function inlineParent(session, title) {
  if (!session?.id || typeof title !== 'string' || !title.trim() || title.length > 160)
    throw Error('Invalid inline title')
  let found
  for (const seq of session.surface?.nodes || []) {
    const event = session.eventAt(seq)
    if (event?.type !== 'assistant/message') continue
    for (const block of event.data.message.content) {
      if (block.type !== 'text') continue
      for (const match of block.text.matchAll(
        /^[ \t]*`{3,}dsh-vis(?:ual)?[ \t]*\r?\n([\s\S]*?)^[ \t]*`{3,}[ \t]*\r?$/gm,
      )) {
        let spec
        try {
          spec = parseInline(match[1].trim())
        } catch {
          continue
        }
        if (spec.title !== title) continue
        if (found && JSON.stringify(found) !== JSON.stringify(spec))
          throw Error('Ambiguous inline title. Ask which figure to revise.')
        found = spec
      }
    }
  }
  if (!found) throw Error('No matching visible inline figure. Check the title or provide a new figure.')
  return found
}
