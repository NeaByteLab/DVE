import { assertEquals, assertThrows } from '@std/assert'
import Tokenizer from '@app/tokenizer.ts'

Deno.test('Tokenizer#tokenize complex expression', () => {
  const tokens = Tokenizer.tokenize('a > 1 ? "yes" : "no"')
  assertEquals(tokens.length, 7)
  assertEquals(tokens[0]?.kind, 'ident')
  assertEquals(tokens[1]?.tokenValue, '>')
  assertEquals(tokens[2]?.kind, 'number')
  assertEquals(tokens[3]?.tokenValue, '?')
  assertEquals(tokens[4]?.kind, 'string')
  assertEquals(tokens[5]?.tokenValue, ':')
  assertEquals(tokens[6]?.kind, 'string')
})

Deno.test('Tokenizer#tokenize consecutive unary operators', () => {
  const tokens = Tokenizer.tokenize('!!!x')
  assertEquals(tokens.length, 4)
  assertEquals(
    tokens.slice(0, 3).every((token) => token.kind === 'op' && token.tokenValue === '!'),
    true
  )
  assertEquals(tokens[3]?.kind, 'ident')
})

Deno.test('Tokenizer#tokenize decodes ECMA-262 hex and unicode escapes', () => {
  assertEquals(Tokenizer.tokenize("'\\x41'")[0]?.tokenValue, 'A')
  assertEquals(Tokenizer.tokenize("'\\u0041'")[0]?.tokenValue, 'A')
  assertEquals(Tokenizer.tokenize("'\\u{1F600}'")[0]?.tokenValue, '\u{1F600}')
})

Deno.test('Tokenizer#tokenize decodes standard single-char escapes', () => {
  assertEquals(Tokenizer.tokenize("'\\b\\f\\v\\0'")[0]?.tokenValue, '\b\f\v\0')
  assertEquals(Tokenizer.tokenize("'\\\\'")[0]?.tokenValue, '\\')
  assertEquals(Tokenizer.tokenize("'\\/'")[0]?.tokenValue, '/')
})

Deno.test('Tokenizer#tokenize double-quoted string', () => {
  const tokens = Tokenizer.tokenize('"world"')
  assertEquals(tokens[0]?.kind, 'string')
  assertEquals(tokens[0]?.tokenValue, 'world')
})

Deno.test('Tokenizer#tokenize empty string literal both quotes', () => {
  assertEquals(Tokenizer.tokenize('""')[0]?.tokenValue, '')
  assertEquals(Tokenizer.tokenize("''")[0]?.tokenValue, '')
})

Deno.test('Tokenizer#tokenize empty string returns empty array', () => {
  assertEquals(Tokenizer.tokenize(''), [])
})

Deno.test('Tokenizer#tokenize escaped backslash in string', () => {
  assertEquals(Tokenizer.tokenize("'\\\\'")[0]?.tokenValue, '\\')
})

Deno.test('Tokenizer#tokenize float number', () => {
  const tokens = Tokenizer.tokenize('3.14')
  assertEquals(tokens[0]?.kind, 'number')
  assertEquals(tokens[0]?.tokenValue, 3.14)
})

Deno.test('Tokenizer#tokenize identifier', () => {
  const tokens = Tokenizer.tokenize('foo')
  assertEquals(tokens.length, 1)
  assertEquals(tokens[0]?.kind, 'ident')
  assertEquals(tokens[0]?.tokenValue, 'foo')
})

Deno.test('Tokenizer#tokenize identifier starting with $ or _ or @', () => {
  for (const name of ['$var', '_private', '@index']) {
    const tokens = Tokenizer.tokenize(name)
    assertEquals(tokens[0]?.kind, 'ident')
    assertEquals(tokens[0]?.tokenValue, name)
  }
})

Deno.test('Tokenizer#tokenize integer number', () => {
  const tokens = Tokenizer.tokenize('42')
  assertEquals(tokens.length, 1)
  assertEquals(tokens[0]?.kind, 'number')
  assertEquals(tokens[0]?.tokenValue, 42)
})

Deno.test('Tokenizer#tokenize invalid character throws SyntaxError', () => {
  assertThrows(() => Tokenizer.tokenize('a # b'), SyntaxError, 'Invalid DVE expression token')
})

Deno.test('Tokenizer#tokenize never emits a NaN-valued number token', () => {
  for (const text of ['1e', '1E', '1e+', '1e-']) {
    let threw = false
    try {
      const tokens = Tokenizer.tokenize(text)
      for (const token of tokens) {
        assertEquals(token.kind === 'number' && Number.isNaN(token.tokenValue), false)
      }
    } catch (_error) {
      threw = true
    }
    assertEquals(threw, true)
  }
})

Deno.test('Tokenizer#tokenize number followed by dot with no digits', () => {
  const tokens = Tokenizer.tokenize('5.')
  assertEquals(tokens[0]?.kind, 'number')
  assertEquals(tokens[0]?.tokenValue, 5)
})

Deno.test('Tokenizer#tokenize number followed by identifier', () => {
  const tokens = Tokenizer.tokenize('42abc')
  assertEquals(tokens.length, 2)
  assertEquals(tokens[0]?.tokenValue, 42)
  assertEquals(tokens[1]?.kind, 'ident')
  assertEquals(tokens[1]?.tokenValue, 'abc')
})

Deno.test('Tokenizer#tokenize number with leading zeros', () => {
  const tokens = Tokenizer.tokenize('007')
  assertEquals(tokens[0]?.kind, 'number')
  assertEquals(tokens[0]?.tokenValue, 7)
})

Deno.test('Tokenizer#tokenize rejects exponent without digits (ECMA-262)', () => {
  for (const text of ['1e', '1E', '1e+', '1e-', '2.5e', '10E+']) {
    assertThrows(() => Tokenizer.tokenize(text), SyntaxError, 'Invalid numeric exponent')
  }
})

Deno.test('Tokenizer#tokenize scientific notation', () => {
  for (
    const [text, value] of [
      ['1e3', 1000],
      ['2E2', 200],
      ['1.5e2', 150],
      ['5e-1', 0.5]
    ]
  ) {
    const tokens = Tokenizer.tokenize(text as string)
    assertEquals(tokens[0]?.kind, 'number')
    assertEquals(tokens[0]?.tokenValue, value)
  }
})

Deno.test('Tokenizer#tokenize single-char operators', () => {
  for (const op of ['(', ')', '?', ':', '.', '!', '+', '-', '*', '/', '%', '>', '<']) {
    const tokens = Tokenizer.tokenize(op)
    assertEquals(tokens[0]?.kind, 'op')
    assertEquals(tokens[0]?.tokenValue, op)
  }
})

Deno.test('Tokenizer#tokenize single-quoted string', () => {
  const tokens = Tokenizer.tokenize("'hello'")
  assertEquals(tokens.length, 1)
  assertEquals(tokens[0]?.kind, 'string')
  assertEquals(tokens[0]?.tokenValue, 'hello')
})

Deno.test('Tokenizer#tokenize string with escape sequences', () => {
  const tokens = Tokenizer.tokenize("'line1\\nline2\\ttab\\rret'")
  assertEquals(tokens[0]?.tokenValue, 'line1\nline2\ttab\rret')
})

Deno.test('Tokenizer#tokenize string with escaped quote', () => {
  assertEquals(Tokenizer.tokenize("'it\\'s'")[0]?.tokenValue, "it's")
})

Deno.test('Tokenizer#tokenize three-char operators === and !==', () => {
  const tokens = Tokenizer.tokenize('a === b !== c')
  assertEquals(tokens[1]?.tokenValue, '===')
  assertEquals(tokens[3]?.tokenValue, '!==')
})

Deno.test('Tokenizer#tokenize throws on an unknown escape sequence', () => {
  assertThrows(() => Tokenizer.tokenize("'\\q'"), SyntaxError, 'Invalid escape sequence "\\q"')
})

Deno.test('Tokenizer#tokenize throws on malformed hex escape', () => {
  assertThrows(
    () => Tokenizer.tokenize("'\\x4z'"),
    SyntaxError,
    'Invalid hexadecimal escape sequence'
  )
  assertThrows(
    () => Tokenizer.tokenize("'\\u041'"),
    SyntaxError,
    'Invalid hexadecimal escape sequence'
  )
})

Deno.test('Tokenizer#tokenize throws on out-of-range unicode code point', () => {
  assertThrows(
    () => Tokenizer.tokenize("'\\u{110000}'"),
    SyntaxError,
    'Unicode code point out of range'
  )
})

Deno.test('Tokenizer#tokenize throws on unterminated unicode escape', () => {
  assertThrows(
    () => Tokenizer.tokenize("'\\u{41'"),
    SyntaxError,
    'Unterminated unicode escape sequence'
  )
})

Deno.test('Tokenizer#tokenize tokens without whitespace', () => {
  const tokens = Tokenizer.tokenize('"a"+"b"')
  assertEquals(tokens.length, 3)
  assertEquals(tokens[0]?.tokenValue, 'a')
  assertEquals(tokens[1]?.tokenValue, '+')
  assertEquals(tokens[2]?.tokenValue, 'b')
})

Deno.test('Tokenizer#tokenize two-char operators', () => {
  for (const op of ['&&', '||', '??', '>=', '<=', '==', '!=', '?.']) {
    const tokens = Tokenizer.tokenize(`a ${op} b`)
    assertEquals(tokens[1]?.tokenValue, op)
  }
})

Deno.test('Tokenizer#tokenize unterminated string throws SyntaxError', () => {
  assertThrows(() => Tokenizer.tokenize("'no end"), SyntaxError, 'Unterminated string literal')
})

Deno.test('Tokenizer#tokenize whitespace only returns empty array', () => {
  assertEquals(Tokenizer.tokenize('   \t\n\r  '), [])
})
