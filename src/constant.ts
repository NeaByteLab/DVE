import type * as Types from '@app/types.ts'

/**
 * Shared engine constants and lookup tables.
 * @description Static regexes, operator maps, and limits.
 */
export default class Constant {
  /** Shared UTF-8 text encoder */
  static readonly encoder: TextEncoder = new TextEncoder()
  /** HTML character to entity map */
  static readonly htmlEscapeMap: Readonly<Types.StringRecord> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }
  /** Matches HTML characters needing escape */
  static readonly htmlEscapeRegex = /[&<>"']/g
  /** Matches a simple dotted path expression */
  static readonly simplePathRegex = /^[@a-zA-Z_$][a-zA-Z0-9_$]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*)*$/
  /** Matches template tags and comments */
  static readonly templateTagRegex =
    /\{\{!--(?:[^{]|\{(?!\{))*?--\}\}|\{\{\{(?:[^{]|\{(?!\{))*?\}\}\}|\{\{(?:[^{]|\{(?!\{))*?\}\}/g
  /** All operator symbols longest first */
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
  /** Escape code to character map */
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
  /** Binary operators grouped by precedence */
  static readonly binaryPrecedence: readonly (readonly Types.BinaryOp[])[] = [
    ['??'],
    ['||'],
    ['&&'],
    ['===', '!==', '==', '!='],
    ['>', '<', '>=', '<='],
    ['+', '-'],
    ['*', '/', '%']
  ]
  /** Supported prefix unary operators */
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
  /** Identifier names resolving to literals */
  static readonly identLiterals: Types.IdentLiteralMap = {
    true: true,
    false: false,
    null: null,
    undefined: undefined
  }
  /** Default maximum entries per each loop */
  static readonly defaultMaxIterations = 100_000
  /** Default maximum total loop iterations */
  static readonly defaultMaxRenderIterations = 1_000_000
  /** Default maximum output characters */
  static readonly defaultMaxOutputSize = 5_000_000
  /** Default maximum template characters */
  static readonly defaultMaxTemplateSize = 1_000_000
  /** Maximum include or extend nesting depth */
  static readonly maxIncludeDepth = 64
  /** Maximum expression nesting depth */
  static readonly maxExpressionDepth = 64
  /** Maximum block nesting depth */
  static readonly maxBlockDepth = 64
}
