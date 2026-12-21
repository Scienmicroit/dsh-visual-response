// Anchorback Motion v1.0.6, MOT-003. Fitted samples from the reference demo
// (MIT, Scienmicroit): time, em offset, scale, opacity and blur in em.
// prettier-ignore
const outgoing = [
  [0,0,1,1,0], [25,.01,.985,.98,.004], [50,.055,.915,.865,.024],
  [75,.123,.818,.704,.049], [100,.211,.707,.5,.073], [125,.291,.603,.35,.088],
  [150,.359,.542,.247,.095], [180,.425,.477,.157,.103], [210,.472,.44,.098,.106],
  [260,.49,.43,.043,.106], [310,.50,.42,.014,.106], [360,.5,.42,0,.106], [600,.5,.42,0,.106],
]
// prettier-ignore
const incoming = [
  [0,-.44,.4,0,.11], [25,-.425,.42,.02,.11], [50,-.382,.467,.108,.106],
  [75,-.31,.537,.251,.096], [100,-.224,.647,.421,.082], [125,-.144,.748,.573,.066],
  [150,-.077,.82,.699,.05], [180,-.012,.882,.81,.034], [210,.029,.924,.881,.022],
  [260,.052,.966,.941,.01], [310,.042,.983,.978,.003], [360,.022,.99,1,0],
  [410,.005,1,1,0], [450,-.003,1,1,0], [500,-.007,1,1,0], [600,0,1,1,0],
]
const shift = [0, 0.09, 0.3, 0.52, 0.69, 0.8, 0.88, 0.93, 0.96, 0.99, 1]
function delay(index, count, resized) {
  if (count < 2) return 0
  const span = resized ? (count === 2 ? 120 : 160) : ((count === 2 ? 7 : 10) * 1000) / 60
  return (span * index) / (count - 1)
}

function roll(face, curve, direction, wait, current) {
  // On interruption, rebase each channel on its current visible value.
  const end = curve.at(-1)
  const frames = curve.map((row) => {
    const [, y, size, opacity, blur] = row.map((v, i) =>
      current && i ? end[i] + ((current[i] - end[i]) * (v - end[i])) / (curve[0][i] - end[i]) : v,
    )
    return {
      offset: row[0] / 600,
      transform: 'translateY(' + -direction * y + 'em) scale(' + size + ')',
      opacity,
      filter: 'blur(' + blur + 'em)',
    }
  })
  const run = face.animate(frames, { duration: 600, delay: wait, fill: 'both' })
  run.onfinish = () => {
    if (run.playState !== 'finished') return
    if (curve === outgoing) face.remove()
    run.cancel()
  }
}

// The decimal point and percent sign are fixed. Each integer place occupies
// one tabular advance. Missing leading digits are space, never leading zeros.
export function zoomDigits(box) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let previous = ''
  let active = []
  function settle() {
    for (const a of box.getAnimations({ subtree: true })) a.cancel()
    for (const face of box.querySelectorAll('[data-out]')) face.remove()
  }
  reduced.addEventListener('change', settle)
  function show(text) {
    if (text === previous) return
    const animate = previous && !reduced.matches
    const direction = Number(text) > Number(previous) ? 1 : -1
    const resized = text.length !== previous.length
    // Equal width compares positions. For a width change retain the longest
    // common prefix and then suffix without matching the same digit twice.
    const keep = new Map()
    if (previous && resized) {
      const limit = Math.min(text.length, previous.length) - 2
      keep.set(text.length - 2, active.at(-2))
      if (text.at(-1) === previous.at(-1)) keep.set(text.length - 1, active.at(-1))
      let i = 0
      while (i < limit && text[i] === previous[i]) {
        keep.set(i, active[i])
        i++
      }
      for (let j = 3; j <= limit - i + 2 && text.at(-j) === previous.at(-j); j++)
        keep.set(text.length - j, active.at(-j))
    } else {
      for (let i = 0; i < text.length; i++) if (text[i] === previous[i]) keep.set(i, active[i])
    }
    const retained = new Set(keep.values())
    const exiting = active.filter((face) => !retained.has(face))
    const moving = new Set()
    const samples = new Map()
    // Read before writing. A rapid reversal can reclaim the departing glyph.
    for (const face of box.children) {
      if (!face.getAnimations().length) continue
      moving.add(face.style.left)
      if (retained.has(face)) continue
      const style = getComputedStyle(face)
      const m = new DOMMatrixReadOnly(style.transform)
      const em = parseFloat(style.fontSize)
      samples.set(face, [
        0,
        (-direction * m.m42) / em,
        m.a,
        Number(style.opacity),
        (parseFloat(style.filter.slice(5)) || 0) / em,
      ])
    }
    const departing = new Map()
    for (const face of box.querySelectorAll('[data-out]'))
      departing.set(face.style.left + face.textContent, face)
    exiting.forEach((face, i) => {
      if (!animate) return face.remove()
      face.dataset.out = ''
      for (const a of face.getAnimations()) a.cancel()
      const wait = moving.has(face.style.left) ? 0 : delay(i, exiting.length, resized)
      roll(face, outgoing, direction, wait, samples.get(face))
    })
    let order = 0
    active = Array.from(text, (digit, i) => {
      const left = 6 - text.length + i + 'ch'
      let face = keep.get(i)
      if (face) {
        if (face.style.left !== left) {
          const from = getComputedStyle(face).left
          face.style.left = left
          if (animate)
            face.animate(
              shift.map((p, j) => ({
                offset: (j <= 8 ? j : 2 * j - 8) / 12,
                left: 'calc(' + from + ' * ' + (1 - p) + ' + ' + left + ' * ' + p + ')',
              })),
              600,
            )
        }
        return face
      }
      face = departing.get(left + digit)
      if (face) {
        for (const a of face.getAnimations()) a.cancel()
        delete face.dataset.out
      } else {
        face = document.createElement('span')
        face.style.left = left
        face.textContent = digit
        box.append(face)
      }
      const wait = delay(order++, text.length - keep.size, resized)
      if (animate) roll(face, incoming, direction, moving.has(left) ? 0 : wait, samples.get(face))
      return face
    })
    previous = text
  }
  return {
    show,
    dispose() {
      reduced.removeEventListener('change', settle)
      settle()
      box.replaceChildren()
    },
  }
}
