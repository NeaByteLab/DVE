import { assertEquals } from '@std/assert'
import Helper from '@app/helper.ts'

Deno.test('Helper#escape encodes all five HTML entities', () => {
  assertEquals(Helper.escape(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;')
})

Deno.test('Helper#escape leaves safe text untouched', () => {
  assertEquals(Helper.escape('plain text 123'), 'plain text 123')
})

Deno.test('Helper#escape neutralizes a script payload', () => {
  assertEquals(Helper.escape('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;')
})

Deno.test('Helper#escape on empty string returns empty string', () => {
  assertEquals(Helper.escape(''), '')
})

Deno.test('Helper#readOwn does not read inherited property', () => {
  assertEquals(Helper.readOwn({}, 'hasOwnProperty'), undefined)
})

Deno.test('Helper#readOwn does not resolve polluted Object.prototype', () => {
  const proto = Object.prototype as unknown as Record<string, unknown>
  proto['isAdmin'] = 'POLLUTED'
  try {
    assertEquals(Helper.readOwn({}, 'isAdmin'), undefined)
  } finally {
    delete proto['isAdmin']
  }
})

Deno.test('Helper#readOwn never returns the live Object.prototype', () => {
  assertEquals(Helper.readOwn({ a: 1 }, '__proto__'), undefined)
  assertEquals(Helper.readOwn({ a: 1 }, '__proto__') === Object.prototype, false)
  assertEquals(Helper.readOwn({ a: 1 }, 'constructor'), undefined)
})

Deno.test('Helper#readOwn on a JSON __proto__ key returns data not the real prototype', () => {
  const payload = JSON.parse('{"__proto__": {"evil": 1}}')
  const got = Helper.readOwn(payload, '__proto__')
  assertEquals(got === Object.prototype, false)
  assertEquals((got as Record<string, unknown>)['evil'], 1)
  assertEquals(Object.getPrototypeOf(payload) === Object.prototype, true)
  assertEquals(({} as Record<string, unknown>)['evil'], undefined)
})

Deno.test('Helper#readOwn reads own object property', () => {
  assertEquals(Helper.readOwn({ x: 1 }, 'x'), 1)
})

Deno.test('Helper#readOwn reads own string index and length', () => {
  assertEquals(Helper.readOwn('ab', 'length'), 2)
  assertEquals(Helper.readOwn('ab', '0'), 'a')
})

Deno.test('Helper#readOwn returns undefined for null or undefined base', () => {
  assertEquals(Helper.readOwn(null, 'x'), undefined)
  assertEquals(Helper.readOwn(undefined, 'x'), undefined)
})

Deno.test('Helper#readOwn returns undefined for primitive number base', () => {
  assertEquals(Helper.readOwn(42, 'toFixed'), undefined)
})
