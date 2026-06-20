import { assertEquals, assertThrows } from '@std/assert'
import Tokenizer from '@app/tokenizer.ts'
import Expression from '@app/expression.ts'

function parseExpr(expr: string) {
  const parser = new Expression(Tokenizer.tokenize(expr))
  const node = parser.parse()
  parser.assertEnd()
  return node
}

Deno.test('Expression#assertEnd throws on unconsumed tokens', () => {
  const parser = new Expression(Tokenizer.tokenize('a b'))
  parser.parse()
  assertThrows(() => parser.assertEnd(), SyntaxError, 'Unexpected token in DVE expression')
})

Deno.test('Expression#parse accepts reasonable nesting under the limit', () => {
  assertEquals(parseExpr('('.repeat(10) + '5' + ')'.repeat(10)).type, 'literal')
  assertEquals(parseExpr('1' + '+1'.repeat(20)).type, 'binary')
})

Deno.test('Expression#parse binary addition', () => {
  assertEquals(parseExpr('a + b').type, 'binary')
})

Deno.test('Expression#parse binary multiplication', () => {
  assertEquals(parseExpr('a * b').type, 'binary')
})

Deno.test('Expression#parse chained member access', () => {
  assertEquals(parseExpr('a.b.c.d').type, 'member')
})

Deno.test('Expression#parse empty tokens throws', () => {
  assertThrows(() => new Expression([]).parse(), SyntaxError, 'Unexpected end of DVE expression')
})

Deno.test('Expression#parse equality and inequality operators', () => {
  for (const op of ['===', '!==', '==', '!=']) {
    const node = parseExpr(`a ${op} b`)
    assertEquals(node.type, 'binary')
    assertEquals((node as { opSymbol: string }).opSymbol, op)
  }
})

Deno.test('Expression#parse expected identifier after dot throws', () => {
  assertThrows(
    () => parseExpr('a. 5'),
    SyntaxError,
    'Expected identifier after member access in DVE expression'
  )
})

Deno.test('Expression#parse expected identifier after optional chain throws', () => {
  assertThrows(
    () => parseExpr('a?. 5'),
    SyntaxError,
    'Expected identifier after member access in DVE expression'
  )
})

Deno.test('Expression#parse identifier', () => {
  assertEquals(parseExpr('foo').type, 'ident')
})

Deno.test('Expression#parse invalid primary token throws', () => {
  assertThrows(() => parseExpr(')'), SyntaxError, 'Invalid primary in DVE expression')
})

Deno.test('Expression#parse left-associative addition', () => {
  const node = parseExpr('a + b + c')
  assertEquals(node.type, 'binary')
  assertEquals((node as { leftNode: { type: string } }).leftNode.type, 'binary')
})

Deno.test('Expression#parse logical AND and OR', () => {
  assertEquals(parseExpr('a && b || c').type, 'binary')
})

Deno.test('Expression#parse member access', () => {
  assertEquals(parseExpr('a.b.c').type, 'member')
})

Deno.test('Expression#parse missing closing paren throws', () => {
  assertThrows(() => parseExpr('(a + b'), SyntaxError, "Expected ')' in DVE expression")
})

Deno.test('Expression#parse modulo and division', () => {
  for (const op of ['/', '%']) {
    assertEquals(parseExpr(`a ${op} b`).type, 'binary')
  }
})

Deno.test('Expression#parse nested ternary', () => {
  assertEquals(parseExpr('a ? b ? 1 : 2 : 3').type, 'ternary')
})

Deno.test('Expression#parse nullish coalescing', () => {
  assertEquals(parseExpr('a ?? b').type, 'binary')
})

Deno.test('Expression#parse number literal', () => {
  assertEquals(parseExpr('42').type, 'literal')
})

Deno.test('Expression#parse optional chaining', () => {
  assertEquals(parseExpr('a?.b').type, 'member')
})

Deno.test('Expression#parse parenthesized expression', () => {
  assertEquals(parseExpr('(a + b) * c').type, 'binary')
})

Deno.test('Expression#parse precedence multiplies before adds', () => {
  const node = parseExpr('a + b * c')
  assertEquals(node.type, 'binary')
  assertEquals((node as { opSymbol: string }).opSymbol, '+')
  assertEquals((node as { rightNode: { type: string } }).rightNode.type, 'binary')
})

Deno.test('Expression#parse rejects deeply chained unary', () => {
  assertThrows(() => parseExpr('!'.repeat(5000) + 'x'), SyntaxError, 'nesting exceeded 64 levels')
})

Deno.test('Expression#parse rejects deeply nested parens', () => {
  const expr = '('.repeat(5000) + '1' + ')'.repeat(5000)
  assertThrows(() => parseExpr(expr), SyntaxError, 'nesting exceeded 64 levels')
})

Deno.test('Expression#parse rejects long binary operator chain', () => {
  assertThrows(() => parseExpr('1' + '+1'.repeat(5000)), SyntaxError, 'nesting exceeded 64 levels')
})

Deno.test('Expression#parse relational operators', () => {
  for (const op of ['>', '<', '>=', '<=']) {
    assertEquals(parseExpr(`a ${op} b`).type, 'binary')
  }
})

Deno.test('Expression#parse string literal', () => {
  assertEquals(parseExpr('"hello"').type, 'literal')
})

Deno.test('Expression#parse subtraction records op', () => {
  const node = parseExpr('a - b')
  assertEquals(node.type, 'binary')
  assertEquals((node as { opSymbol: string }).opSymbol, '-')
})

Deno.test('Expression#parse ternary', () => {
  assertEquals(parseExpr('a ? b : c').type, 'ternary')
})

Deno.test('Expression#parse ternary missing colon throws', () => {
  assertThrows(() => parseExpr('a ? b c'), SyntaxError, "Expected ':' in DVE expression")
})

Deno.test('Expression#parse unary minus', () => {
  assertEquals(parseExpr('-5').type, 'unary')
})

Deno.test('Expression#parse unary not', () => {
  assertEquals(parseExpr('!x').type, 'unary')
})

Deno.test('Expression#parse unary plus', () => {
  assertEquals(parseExpr('+x').type, 'unary')
})
