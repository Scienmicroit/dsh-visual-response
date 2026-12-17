// Names are user-visible labels, never identifiers in the layout library or DOM.
export const softwareKinds = ['uml', 'usecase', 'er', 'dfd']
const classes = ['association', 'aggregation', 'composition', 'inheritance', 'realization', 'dependency']
// Keep the original label as the relation key. Only split for validation and layout.
export const softwareLineBreak = /\r?\n|[\u2028\u2029]/u
const text = (value, max = 32) =>
  typeof value === 'string' &&
  value.length <= max &&
  value.trim() &&
  value.split(softwareLineBreak).every((line) => !/[\u0000-\u001f\u007f-\u009f]/.test(line))
const optionalList = (values, n) => values === undefined || (Array.isArray(values) && values.length <= n)
const cardinality = (s) =>
  typeof s === 'string' &&
  /^(?:\*|[nNmM]|\d{1,4}(?:\.\.(?:\d{1,4}|\*))?)$/.test(s) &&
  (!s.includes('..') || s.endsWith('*') || Number(s.split('..')[0]) <= Number(s.split('..')[1]))

export function checkSoftware(p, only, check) {
  const names = new Map()
  function node(name, role) {
    check(
      text(name) && name.trim() === name && !names.has(name),
      'Use distinct names (1–32 chars, no surrounding spaces)',
    )
    names.set(name, role)
  }
  function group(items, role, required = true) {
    check(optionalList(items, 12) && (!required || items?.length), 'Expected ' + role + ' names')
    for (const item of items || []) node(item, role)
  }
  const er = p.kind === 'er'
  let count = 0
  if (p.kind === 'uml' || er) {
    if (er) {
      only('entities', 'relations', 'notation')
      check(p.notation === undefined || ['chen', 'table'].includes(p.notation), 'Choose chen or table')
    } else only('classes', 'relations')
    const items = er ? p.entities : p.classes
    check(optionalList(items, 12) && items?.length, 'Expected 1–12 classes or entities')
    for (const item of items) {
      const keys = er ? ['name', 'fields'] : ['name', 'fields', 'methods', 'stereotype']
      check(
        item && typeof item === 'object' && Object.keys(item).every((k) => keys.includes(k)),
        'Expected name and optional fields, methods or stereotype',
      )
      node(item.name, p.kind)
      check(
        item.stereotype === undefined || ['interface', 'abstract'].includes(item.stereotype),
        'Use interface or abstract',
      )
      for (const values of [item.fields, item.methods]) {
        check(
          optionalList(values, 12) && (values || []).every((x) => text(x, 72)),
          'Expected up to 12 short fields or methods',
        )
        count += values?.length || 0
      }
    }
    check(count <= (p.notation === 'chen' ? 18 : 80), 'Too many members. Split into smaller diagrams')
  } else if (p.kind === 'usecase') {
    only('actors', 'system', 'cases', 'relations')
    check(text(p.system, 48), 'Expected a system boundary name')
    group(p.actors, 'actor')
    group(p.cases, 'case')
  } else {
    only('external', 'processes', 'stores', 'flows')
    group(p.external, 'external', false)
    group(p.processes, 'process')
    group(p.stores, 'store', false)
  }
  check(names.size <= 12, 'Use up to 12 nodes')
  const edges = p.kind === 'dfd' ? p.flows : p.relations
  check(
    optionalList(edges, 20) && (['uml', 'er'].includes(p.kind) || edges?.length),
    'Expected up to 20 relations or flows',
  )
  for (const e of edges || []) {
    check(
      Array.isArray(e) && names.has(e[0]) && names.has(e[1]),
      'Both endpoints must exactly match node names',
    )
    const [a, b, kind, label, from, to] = e
    switch (p.kind) {
      case 'uml':
        check(
          e.length >= 3 &&
            e.length <= 6 &&
            classes.includes(kind) &&
            (label === undefined || label === '' || text(label)) &&
            (from === undefined || cardinality(from)) &&
            (to === undefined || cardinality(to)),
          'Use [from,to,relation,label?,fromMultiplicity?,toMultiplicity?]',
        )
        check(a !== b || kind === 'association', 'Only an association may refer to itself')
        break
      case 'er':
        check(
          (e.length === 5 ||
            (p.notation === 'chen' &&
              e.length === 6 &&
              Array.isArray(to) &&
              to.length <= 8 &&
              to.every((x) => text(x, 40)))) &&
            text(kind, 24) &&
            cardinality(label) &&
            cardinality(from),
          'Use [from,to,name,fromCardinality,toCardinality], e.g. 1 and N',
        )
        count += to?.length || 0
        check(count <= (p.notation === 'chen' ? 18 : 80), 'Too many attributes')
        break
      case 'usecase':
        check(
          a !== b &&
            names.get(b) === 'case' &&
            (names.get(a) === 'actor'
              ? e.length === 2
              : e.length === 3 && ['include', 'extend'].includes(kind)),
          'Use [actor,case] or [case,case,include|extend]',
        )
        break
      case 'dfd':
        check(
          e.length === 3 && a !== b && text(kind) && [names.get(a), names.get(b)].includes('process'),
          'A named data flow must connect two distinct nodes including at least one process',
        )
    }
  }
}
