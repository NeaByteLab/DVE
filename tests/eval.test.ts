import { assertEquals, assertThrows } from '@std/assert'
import Eval from '@app/eval.ts'
import type * as Types from '@app/types.ts'

Deno.test('Eval#evaluate arithmetic operators', () => {
  assertEquals(Eval.evaluate('a + b', { a: 3, b: 4 }), 7)
  assertEquals(Eval.evaluate('a - b', { a: 10, b: 3 }), 7)
  assertEquals(Eval.evaluate('a * b', { a: 3, b: 4 }), 12)
  assertEquals(Eval.evaluate('a / b', { a: 10, b: 2 }), 5)
  assertEquals(Eval.evaluate('a % b', { a: 10, b: 3 }), 1)
})

Deno.test('Eval#evaluate path does not resolve inherited members', () => {
  assertEquals(Eval.evaluate('a.constructor', { a: {} }), undefined)
  assertEquals(Eval.evaluate('a.toString', { a: {} }), undefined)
})

Deno.test('Eval#evaluate path reads own string length', () => {
  assertEquals(Eval.evaluate('a.length', { a: 'hello' }), 5)
})

Deno.test('Eval#evaluate path resolves a deep segment chain', () => {
  assertEquals(Eval.evaluate('a.b.c', { a: { b: { c: 9 } } }), 9)
})

Deno.test('Eval#evaluate path returns undefined for a missing segment', () => {
  assertEquals(Eval.evaluate('a.b.c', { a: {} }), undefined)
})

Deno.test('Eval#evaluate path returns undefined when traversing null', () => {
  assertEquals(Eval.evaluate('a.b', { a: null }), undefined)
})

Deno.test('Eval#evaluate bare boolean keyword resolves to its literal value', () => {
  assertEquals(Eval.evaluate('true', {}), true)
  assertEquals(Eval.evaluate('false', {}), false)
  assertEquals(Eval.evaluate('null', {}), null)
  assertEquals(Eval.evaluate('undefined', {}), undefined)
})

Deno.test('Eval#evaluate bare literal is consistent with literal in complex expression', () => {
  assertEquals(Eval.evaluate('true', {}), Eval.evaluate('!!true', {}))
  assertEquals(Eval.evaluate('true && 1', {}), 1)
  assertEquals(Eval.evaluate('false || 2', {}), 2)
})

Deno.test('Eval#evaluate chained nullish coalescing', () => {
  assertEquals(Eval.evaluate('a ?? b ?? c', { c: 'found' }), 'found')
})

Deno.test('Eval#evaluate complex nested expression', () => {
  assertEquals(Eval.evaluate('a > 0 ? a * 2 : -a', { a: 5 }), 10)
  assertEquals(Eval.evaluate('a > 0 ? a * 2 : -a', { a: -3 }), 3)
})

Deno.test('Eval#evaluate decimal number literal', () => {
  assertEquals(Eval.evaluate('3.14', {}), 3.14)
})

Deno.test('Eval#evaluate deep dotted path', () => {
  assertEquals(Eval.evaluate('a.b.c', { a: { b: { c: 42 } } }), 42)
})

Deno.test('Eval#evaluate division by zero returns Infinity', () => {
  assertEquals(Eval.evaluate('a / b', { a: 1, b: 0 }), Infinity)
})

Deno.test('Eval#evaluate dotted path fast path', () => {
  assertEquals(Eval.evaluate('user.name', { user: { name: 'Bob' } }), 'Bob')
})

Deno.test('Eval#evaluate dotted path on missing key returns undefined', () => {
  assertEquals(Eval.evaluate('a.b.c', { a: {} }), undefined)
})

Deno.test('Eval#evaluate dotted path on null returns undefined', () => {
  assertEquals(Eval.evaluate('a.b', { a: null }), undefined)
})

Deno.test('Eval#evaluate empty expression returns undefined', () => {
  assertEquals(Eval.evaluate('', {}), undefined)
})

Deno.test('Eval#evaluate keeps resolving paths that merely contain a literal keyword', () => {
  assertEquals(Eval.evaluate('trueish', { trueish: 9 }), 9)
  assertEquals(Eval.evaluate('a.true', { a: { 'true': 3 } } as Types.DataRecord), 3)
})

Deno.test('Eval#evaluate keyword literal is not shadowed by own scope property', () => {
  assertEquals(Eval.evaluate('true', { true: 'shadowed' }), true)
  assertEquals(Eval.evaluate('null', { null: 'shadowed' }), null)
})

Deno.test('Eval#evaluate keyword literals resolve inside expressions', () => {
  assertEquals(Eval.evaluate('a == true', { a: true }), true)
  assertEquals(Eval.evaluate('true && 5', {}), 5)
  assertEquals(Eval.evaluate('a ?? null', { a: undefined }), null)
})

Deno.test('Eval#evaluate logical AND short-circuits', () => {
  assertEquals(Eval.evaluate('a && b', { a: false, b: 42 }), false)
  assertEquals(Eval.evaluate('a && b', { a: true, b: 42 }), 42)
})

Deno.test('Eval#evaluate logical OR short-circuits', () => {
  assertEquals(Eval.evaluate('a || b', { a: 'yes', b: 'no' }), 'yes')
  assertEquals(Eval.evaluate('a || b', { a: '', b: 'fallback' }), 'fallback')
})

Deno.test('Eval#evaluate loose equality', () => {
  assertEquals(Eval.evaluate('a == b', { a: 1, b: '1' }), true)
})

Deno.test('Eval#evaluate loose inequality', () => {
  assertEquals(Eval.evaluate('a != b', { a: 1, b: 2 }), true)
})

Deno.test('Eval#evaluate member access on non-object returns undefined', () => {
  assertEquals(Eval.evaluate('a.b', { a: 42 }), undefined)
})

Deno.test('Eval#evaluate member access via expression path', () => {
  assertEquals(Eval.evaluate('a.b + 1', { a: { b: 5 } }), 6)
})

Deno.test('Eval#evaluate missing identifier returns undefined', () => {
  assertEquals(Eval.evaluate('missing', {}), undefined)
})

Deno.test('Eval#evaluate NaN arithmetic', () => {
  assertEquals(Number.isNaN(Eval.evaluate('a / b', { a: 0, b: 0 }) as number), true)
})

Deno.test('Eval#evaluate nullish coalescing', () => {
  assertEquals(Eval.evaluate('a ?? b', { a: null, b: 'd' }), 'd')
  assertEquals(Eval.evaluate('a ?? b', { a: undefined, b: 'd' }), 'd')
  assertEquals(Eval.evaluate('a ?? b', { a: 0, b: 'd' }), 0)
  assertEquals(Eval.evaluate('a ?? b', { a: '', b: 'd' }), '')
})

Deno.test('Eval#evaluate number literal', () => {
  assertEquals(Eval.evaluate('42', {}), 42)
})

Deno.test('Eval#evaluate optional chaining returns undefined for null object', () => {
  assertEquals(Eval.evaluate('a?.b', { a: null }), undefined)
})

Deno.test('Eval#evaluate parenthesized expression', () => {
  assertEquals(Eval.evaluate('(a + b) * c', { a: 1, b: 2, c: 3 }), 9)
})

Deno.test('Eval#evaluate reads own length of a string primitive', () => {
  assertEquals(Eval.evaluate('a.length', { a: 'hello' }), 5)
})

Deno.test('Eval#evaluate relational operators', () => {
  assertEquals(Eval.evaluate('a > b', { a: 5, b: 3 }), true)
  assertEquals(Eval.evaluate('a < b', { a: 3, b: 5 }), true)
  assertEquals(Eval.evaluate('a >= b', { a: 5, b: 5 }), true)
  assertEquals(Eval.evaluate('a <= b', { a: 3, b: 5 }), true)
})

Deno.test('Eval#evaluate resolves bare literal keywords (not as data paths)', () => {
  assertEquals(Eval.evaluate('true', {}), true)
  assertEquals(Eval.evaluate('false', {}), false)
  assertEquals(Eval.evaluate('null', {}), null)
  assertEquals(Eval.evaluate('undefined', {}), undefined)
})

Deno.test('Eval#evaluate scientific notation in arithmetic', () => {
  assertEquals(Eval.evaluate('1e3 + 1', {}), 1001)
})

Deno.test('Eval#evaluate scientific notation literals', () => {
  assertEquals(Eval.evaluate('1e3', {}), 1000)
  assertEquals(Eval.evaluate('2E2', {}), 200)
  assertEquals(Eval.evaluate('1.5e2', {}), 150)
  assertEquals(Eval.evaluate('5e-1', {}), 0.5)
})

Deno.test('Eval#evaluate security does not resolve inherited identifier', () => {
  assertEquals(Eval.evaluate('constructor', {}), undefined)
  assertEquals(Eval.evaluate('toString', {}), undefined)
  assertEquals(Eval.evaluate('__proto__', {}), undefined)
})

Deno.test('Eval#evaluate security does not resolve inherited member access', () => {
  assertEquals(Eval.evaluate('a.constructor', { a: { x: 1 } }), undefined)
  assertEquals(Eval.evaluate('a.toString', { a: {} }), undefined)
  assertEquals(Eval.evaluate('a.__proto__', { a: 'abc' }), undefined)
  assertEquals(Eval.evaluate('a.toUpperCase', { a: 'abc' }), undefined)
})

Deno.test('Eval#evaluate security rejects computed member access (invalid token)', () => {
  assertThrows(() => Eval.evaluate('arr[0]', { arr: [1, 2, 3] }), SyntaxError)
  assertThrows(() => Eval.evaluate('a["b"]', { a: { b: 1 } }), SyntaxError)
})

Deno.test('Eval#evaluate security rejects function call expressions', () => {
  assertThrows(() => Eval.evaluate('fn()', { fn: () => 9 }), SyntaxError)
  assertThrows(() => Eval.evaluate('a.b()', { a: { b: () => 9 } }), SyntaxError)
})

Deno.test('Eval#evaluate security resolves own data property shadowing a builtin name', () => {
  assertEquals(Eval.evaluate('a.hasOwnProperty', { a: { hasOwnProperty: 'mine' } }), 'mine')
})

Deno.test('Eval#evaluate simple identifier from scope', () => {
  assertEquals(Eval.evaluate('name', { name: 'Alice' }), 'Alice')
})

Deno.test('Eval#evaluate strict equality', () => {
  assertEquals(Eval.evaluate('a === b', { a: 1, b: 1 }), true)
  assertEquals(Eval.evaluate('a === b', { a: 1, b: '1' }), false)
})

Deno.test('Eval#evaluate strict inequality', () => {
  assertEquals(Eval.evaluate('a !== b', { a: 1, b: 2 }), true)
  assertEquals(Eval.evaluate('a !== b', { a: 1, b: 1 }), false)
})

Deno.test('Eval#evaluate string concatenation', () => {
  assertEquals(Eval.evaluate('a + b', { a: 'hello ', b: 'world' }), 'hello world')
})

Deno.test('Eval#evaluate string literal', () => {
  assertEquals(Eval.evaluate('"hello"', {}), 'hello')
})

Deno.test('Eval#evaluate ternary operator', () => {
  assertEquals(Eval.evaluate('a ? "yes" : "no"', { a: true }), 'yes')
  assertEquals(Eval.evaluate('a ? "yes" : "no"', { a: false }), 'no')
})

Deno.test('Eval#evaluate unary minus negates', () => {
  assertEquals(Eval.evaluate('-a', { a: 5 }), -5)
  assertEquals(Eval.evaluate('-a', { a: '3' }), -3)
})

Deno.test('Eval#evaluate unary minus on non-numeric', () => {
  assertEquals(Eval.evaluate('-a', { a: true }), -1)
})

Deno.test('Eval#evaluate unary not', () => {
  assertEquals(Eval.evaluate('!a', { a: true }), false)
  assertEquals(Eval.evaluate('!a', { a: false }), true)
  assertEquals(Eval.evaluate('!a', { a: 0 }), true)
})

Deno.test('Eval#evaluate unary plus converts to number', () => {
  assertEquals(Eval.evaluate('+a', { a: '5' }), 5)
  assertEquals(Eval.evaluate('+a', { a: 3 }), 3)
})

Deno.test('Eval#evaluate unary plus on null', () => {
  assertEquals(Eval.evaluate('+a', { a: null }), 0)
})

Deno.test('Eval#evaluate unary plus on undefined yields NaN', () => {
  assertEquals(Number.isNaN(Eval.evaluate('+a', {}) as number), true)
})

Deno.test('Eval#evaluate whitespace-only returns undefined', () => {
  assertEquals(Eval.evaluate('   ', {}), undefined)
})
