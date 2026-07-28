import type * as Types from '@app/types.ts'

/**
 * Shared engine constants.
 * @description Holds regex, operator and limit tables.
 */
export default class Constant {
  /** UTF-8 text encoder */
  static readonly encoder: TextEncoder = new TextEncoder()
  /** HTML entity escape map */
  static readonly htmlEscapeMap: Readonly<Types.StringRecord> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }
  /** HTML escape character regex */
  static readonly htmlEscapeRegex = /[&<>"']/g
  /** Simple property path regex */
  static readonly simplePathRegex = /^[@a-zA-Z_$][a-zA-Z0-9_$]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*)*$/
  /** Template tag match regex */
  static readonly templateTagRegex =
    /\{\{!--(?:[^{]|\{(?!\{))*?--\}\}|\{\{\{(?:[^{]|\{(?!\{))*?\}\}\}|\{\{(?:[^{]|\{(?!\{))*?\}\}/g
  /** Tokenizer operator list */
  static readonly operators: readonly Types.TokenOp[] = [
    '===',
    '!==',
    '&&',
    '||',
    '??',
    '>=',
    '<=',
    '==',
    '!=',
    '?.',
    '(',
    ')',
    '?',
    ':',
    '.',
    '!',
    '+',
    '-',
    '*',
    '/',
    '%',
    '>',
    '<'
  ]
  /** String escape sequence map */
  static readonly escapeSequences: Types.StringRecord = {
    n: '\n',
    t: '\t',
    r: '\r',
    b: '\b',
    f: '\f',
    v: '\v',
    '0': '\0',
    '\\': '\\',
    '"': '"',
    "'": "'",
    '/': '/'
  }
  /** Binary operator precedence tiers */
  static readonly binaryPrecedence: readonly (readonly Types.BinaryOp[])[] = [
    ['??'],
    ['||'],
    ['&&'],
    ['===', '!==', '==', '!='],
    ['>', '<', '>=', '<='],
    ['+', '-'],
    ['*', '/', '%']
  ]
  /** Supported unary operators */
  static readonly unaryOps: readonly Types.UnaryOp[] = ['!', '+', '-']
  /** Operators grouped by first character */
  static readonly operatorsByFirstChar: ReadonlyMap<string, readonly Types.TokenOp[]> = (() => {
    const grouped = new Map<string, Types.TokenOp[]>()
    for (const op of Constant.operators) {
      const bucket = grouped.get(op[0]!)
      if (bucket) {
        bucket.push(op)
      } else {
        grouped.set(op[0]!, [op])
      }
    }
    for (const bucket of grouped.values()) {
      bucket.sort((left, right) => right.length - left.length)
    }
    return grouped
  })()

  /** Precedence level keyed by operator */
  static readonly precedenceByOp: ReadonlyMap<string, number> = (() => {
    const table = new Map<string, number>()
    for (let level = 0; level < Constant.binaryPrecedence.length; level++) {
      for (const op of Constant.binaryPrecedence[level]!) {
        table.set(op, level + 1)
      }
    }
    return table
  })()
  /** Eager binary operator handler map */
  static readonly binaryOps: Types.BinaryOpMap = {
    '===': (l, r) => l === r,
    '!==': (l, r) => l !== r,
    '==': (l, r) => l == r,
    '!=': (l, r) => l != r,
    '>': (l, r) => l > r,
    '<': (l, r) => l < r,
    '>=': (l, r) => l >= r,
    '<=': (l, r) => l <= r,
    '+': (l, r) => (l as number) + (r as number),
    '-': (l, r) => (l as number) - (r as number),
    '*': (l, r) => (l as number) * (r as number),
    '/': (l, r) => (l as number) / (r as number),
    '%': (l, r) => (l as number) % (r as number)
  }
  /** Identifier literal value map */
  static readonly identLiterals: Types.IdentLiteralMap = {
    true: true,
    false: false,
    null: null,
    undefined: undefined
  }
  /** Default max iterations per loop */
  static readonly defaultMaxIterations = 100_000
  /** Default max total render iterations */
  static readonly defaultMaxRenderIterations = 1_000_000
  /** Default max output byte size */
  static readonly defaultMaxOutputSize = 5_000_000
  /** Default max template byte size */
  static readonly defaultMaxTemplateSize = 1_000_000
  /** Max template include depth */
  static readonly maxIncludeDepth = 64
  /** Max expression nesting depth */
  static readonly maxExpressionDepth = 64
  /** Max block nesting depth */
  static readonly maxBlockDepth = 64
}
