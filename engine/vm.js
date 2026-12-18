import { local } from '../locale/language.js'
// Only primitives cross the VM boundary. No browser functions are installed.
import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import { ExpressionError } from '../math.js'
const ready = newQuickJSWASMModuleFromVariant(variant)
export async function evaluate(code, { expression = false } = {}) {
  const engine = await ready
  const vm = engine.newContext()
  try {
    vm.runtime.setMemoryLimit(12 * 1024 * 1024)
    vm.runtime.setMaxStackSize(384 * 1024)
    const deadline = performance.now() + 85
    vm.runtime.setInterruptHandler(() => performance.now() > deadline)
    const result = vm.evalCode(code)
    if (result.error) {
      result.error.dispose()
      if (performance.now() >= deadline)
        throw Error(
          local(
            '计算超时，请简化循环或降低采样量。',
            'Computation timed out. Simplify the loop or reduce sampling.',
          ),
        )
      if (expression)
        throw new ExpressionError(
          local(
            '请检查括号、运算符和变量名，乘法请显式写 *。',
            'Check parentheses, operators and variables. Use * for multiplication.',
          ),
        )
      throw Error(
        local(
          '脚本运行失败，请检查表达式、变量名和返回值。',
          'Script failed. Check expressions, variables and the return value.',
        ),
      )
    }
    try {
      if (vm.typeof(result.value) !== 'string')
        throw Error(local('请返回 HTML 或 SVG 字符串。', 'Return an HTML or SVG string.'))
      const text = vm.getString(result.value)
      if (text.length > 220000) throw Error(local('单帧内容过大。', 'Frame too large.'))
      return text
    } finally {
      result.value.dispose()
    }
  } finally {
    vm.dispose()
  }
}
export function variables(state) {
  return Object.entries(state)
    .map(([k, v]) => 'const ' + k + '=' + JSON.stringify(v) + ';')
    .join('\n')
}
