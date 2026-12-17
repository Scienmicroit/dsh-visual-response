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
        'Revision only. JSON string of changed fields, e.g. {"numbers":[9,1]} or {"sliders":{"a":{"min":-3,"max":3}},"content":{"x":[-3,3]}}. Omit unchanged fields. Arrays replace, null removes optional fields. Never combine patch with a full definition.',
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
export function patchSpec(base, raw) {
  if (typeof raw !== 'string' || raw.length > 80000) throw Error('Expected patch JSON string')
  const delta = JSON.parse(raw)
  if (!object(delta) || !Object.keys(delta).length) throw Error('Empty patch')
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
