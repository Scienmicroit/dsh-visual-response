// Return only language codes. Quoted sources, code and inserted card state are
// examples/data, never instructions to change languages.
export function prose(text) {
  return text
    .slice(0, 8000)
    .split(/\n(?:以下是当前画面数据|Current view for reference only)/)[0]
    .replace(/(?:^|\n)\s*(?:```|~~~)[\s\S]*?(?:\n\s*(?:```|~~~)|$)/g, ' ')
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/`[^`\n]*`|“[^”\n]*”|"[^"\n]*"|https?:\/\/\S+/g, ' ')
    .trim()
}
const request =
  /(?:请|改|换)?(?:使用|用|以|切换到|换成|改成|改为|请|回答用|回答使用)\s*(中文|汉语|英语|英文)|(?:^|[，。！？、\s])(?:请)?(中文|汉语|英文|英语)(?:回答|回复|作答|解释|讲解|说明)|\b(?:answer|reply|respond|explain|write|speak|use|switch to)(?:\s+(?:it|this|me|only|in|using|simplified|traditional)){0,4}\s+(English|Chinese|Mandarin)\b|\b(English|Chinese) (?:only|please)\b|\bin (?:simplified |traditional )?(?:English|Chinese|Mandarin)\s*[.!?]?\s*$/gi
const english = (s) => /英|english/i.test(s)
export function turnLanguages(text, previous) {
  const q = prose(text)
  const labels =
    /(?:图中(?:文字)?|图表(?:文字)?|标签|图注|配图)(?:请)?(?:使用|用|改用|改成|为)\s*(中文|汉语|英文|英语)|\b(?:labels?|captions?|charts?|figures?|diagrams?)(?: only)? (?:in|use|using) (English|Chinese)\b|\b(English|Chinese) (?:labels?|captions?|charts?|figures?|diagrams?)\b/gi
  const chart = [...q.matchAll(labels)].at(-1)?.[0]
  const stripped = q.replace(labels, ' ')
  const explicit = [...stripped.matchAll(request)].at(-1)
  const han = (stripped.match(/\p{Script=Han}/gu) || []).length
  const words = (stripped.match(/\b[a-z]{2,}\b/gi) || []).filter((w) => !/^[A-Z]+$/.test(w))
  // English technical nouns alone do not override a Chinese question.
  const en = explicit
    ? english(explicit[0])
    : han
      ? words.length > han &&
        /\b(?:why|what|how|the|explain|show|which|compare|is|are|does|please)\b/i.test(stripped)
      : words.length
        ? !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Cyrillic}\p{Script=Hangul}]/u.test(stripped)
        : (previous?.english ?? false)
  return {
    english: en,
    chartLanguage: chart ? (english(chart) ? 'en' : 'zh') : en ? 'en' : 'zh',
    explicitLanguage: !!explicit,
  }
}
