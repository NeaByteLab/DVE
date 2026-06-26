import type * as Types from '@app/types.ts'
import { assertEquals, assertRejects, assertThrows } from '@std/assert'
import DVE from '@app/index.ts'

function render(template: string, data: Types.DataRecord = {}, layouts: Types.StringRecord = {}) {
  const dve = new DVE({ resolveInclude: (path) => layouts[path] ?? '' })
  return dve.render(dve.compile(template), data)
}

async function drain(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let result = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    result += decoder.decode(value, { stream: true })
  }
  return result + decoder.decode()
}

Deno.test('DVE events do not emit view:error for a successful render', () => {
  const events: Types.DveEvent[] = []
  const dve = new DVE({ onEmit: (event) => events.push(event) })
  dve.render(dve.compile('ok'), {})
  assertEquals(events.filter((event) => event.eventKind === 'view:error').length, 0)
})

Deno.test('DVE events emit view:compiled then view:rendered with timing', () => {
  const events: Types.DveEvent[] = []
  const dve = new DVE({ onEmit: (event) => events.push(event) })
  dve.render(dve.compile('Hi {{ name }}.', 'greet'), { name: 'X' }, 'greet')
  assertEquals(
    events.map((event) => event.eventKind),
    ['view:compiled', 'view:rendered']
  )
  const rendered = events[1] as Extract<Types.DveEvent, { eventKind: 'view:rendered' }>
  assertEquals(rendered.eventName, 'greet')
  assertEquals(typeof rendered.durationMs, 'number')
  assertEquals(rendered.durationMs >= 0, true)
})

Deno.test('DVE events emit view:error when render fails', () => {
  const events: Types.DveEvent[] = []
  const dve = new DVE({ onEmit: (event) => events.push(event), maxIterations: 1 })
  assertThrows(() => dve.render(dve.compile('{{#each xs as x}}{{x}}{{/each}}'), { xs: [1, 2, 3] }))
  const errors = events.filter((event) => event.eventKind === 'view:error')
  assertEquals(errors.length, 1)
  assertEquals(
    (errors[0] as Extract<Types.DveEvent, { eventKind: 'view:error' }>).eventError instanceof Error,
    true
  )
})

Deno.test('DVE#compile rejects an oversized template', () => {
  const dve = new DVE({ maxTemplateSize: 10 })
  assertThrows(() => dve.compile('this is way too long'), RangeError, 'exceeds maximum of 10')
})

Deno.test('DVE#render accepts a block filling a slot nested in if', () => {
  const layouts = { 'c.dve': '{{#if on}}{{#slot s}}d{{/slot}}{{/if}}' }
  assertEquals(render('{{< c.dve}}{{#block s}}X{{/block}}{{/}}', { on: true }, layouts), 'X')
})

Deno.test('DVE#render blocks a self-referencing include via depth limit', () => {
  const dve = new DVE({ resolveInclude: () => '{{> loop.dve}}' })
  assertThrows(() => dve.render(dve.compile('{{> loop.dve}}')), RangeError, 'include depth')
})

Deno.test('DVE#render comment is removed from output', () => {
  assertEquals(render('A{{!-- secret --}}B'), 'AB')
})

Deno.test('DVE#render compile is reusable across renders with different data', () => {
  const dve = new DVE()
  const compiled = dve.compile('Hi {{ name }}.')
  assertEquals(dve.render(compiled, { name: 'A' }), 'Hi A.')
  assertEquals(dve.render(compiled, { name: 'B' }), 'Hi B.')
})

Deno.test('DVE#render each exposes @index/@first/@last/@length', () => {
  const tpl = '{{#each items as x}}({{@index}}/{{@length}} {{@first}}{{@last}}={{x}});{{/each}}'
  assertEquals(
    render(tpl, { items: ['a', 'b', 'c'] }),
    '(0/3 truefalse=a);(1/3 falsefalse=b);(2/3 falsetrue=c);'
  )
})

Deno.test('DVE#render each exposes parent-scope variables', () => {
  assertEquals(
    render('{{#each items as x}}{{title}}:{{x}};{{/each}}', { title: 'T', items: ['a', 'b'] }),
    'T:a;T:b;'
  )
})

Deno.test('DVE#render each does not leak loop scope between sibling loops', () => {
  const tpl = '{{#each a as x}}{{@index}}{{/each}}|{{#each b as y}}{{@index}}:{{y}}{{/each}}'
  assertEquals(render(tpl, { a: [0, 0, 0], b: ['p', 'q'] }), '012|0:p1:q')
})

Deno.test('DVE#render each meta vars resolve via the simple path', () => {
  const tpl = '{{#each xs as x}}{{@first}}/{{@last}}/{{@index}}/{{@length}};{{/each}}'
  assertEquals(render(tpl, { xs: ['a', 'b'] }), 'true/false/0/2;false/true/1/2;')
})

Deno.test('DVE#render each keeps parent scope across reused iterations', () => {
  assertEquals(render('{{#each xs as x}}{{t}}{{x}}{{/each}}', { t: 'T', xs: [1, 2] }), 'T1T2')
})

Deno.test('DVE#render each renders all items', () => {
  assertEquals(render('{{#each items as x}}{{x}},{{/each}}', { items: [1, 2, 3] }), '1,2,3,')
})

Deno.test('DVE#render each with empty array and no else renders nothing', () => {
  assertEquals(render('{{#each xs as x}}{{x}}{{/each}}', { xs: [] }), '')
})

Deno.test('DVE#render each with empty array renders else branch', () => {
  assertEquals(render('{{#each xs as x}}{{x}}{{else}}NONE{{/each}}', { xs: [] }), 'NONE')
})

Deno.test('DVE#render each with non-array renders else branch', () => {
  assertEquals(render('{{#each xs as x}}{{x}}{{else}}NONE{{/each}}', { xs: 'nope' }), 'NONE')
})

Deno.test('DVE#render each with null renders else branch', () => {
  assertEquals(render('{{#each xs as x}}{{x}}{{else}}NONE{{/each}}', { xs: null }), 'NONE')
})

Deno.test('DVE#render else-if chooses the matching branch', () => {
  const tpl = '{{#if a}}A{{else if b}}B{{else}}C{{/if}}'
  assertEquals(render(tpl, { a: 1, b: 1 }), 'A')
  assertEquals(render(tpl, { a: 0, b: 1 }), 'B')
  assertEquals(render(tpl, { a: 0, b: 0 }), 'C')
})

Deno.test('DVE#render escapes variable by default', () => {
  assertEquals(render('{{ value }}', { value: '<script>' }), '&lt;script&gt;')
})

Deno.test('DVE#render evaluates bare literal keywords correctly', () => {
  assertEquals(render('{{#if true}}Y{{else}}N{{/if}}'), 'Y')
  assertEquals(render('{{#if false}}Y{{else}}N{{/if}}'), 'N')
  assertEquals(render('{{#if null}}Y{{else}}N{{/if}}'), 'N')
  assertEquals(render('{{ true }}'), 'true')
  assertEquals(render('{{ false }}'), 'false')
})

Deno.test('DVE#render if/else chooses the correct branch', () => {
  assertEquals(render('{{#if ok}}YES{{else}}NO{{/if}}', { ok: true }), 'YES')
  assertEquals(render('{{#if ok}}YES{{else}}NO{{/if}}', { ok: false }), 'NO')
})

Deno.test('DVE#render include renders nested template', () => {
  assertEquals(
    render('{{> partial.dve}}', { name: 'Nea' }, { 'partial.dve': 'Hi {{ name }}.' }),
    'Hi Nea.'
  )
})

Deno.test('DVE#render include with empty path renders nothing', () => {
  assertEquals(render('[{{> }}]', {}), '[]')
})

Deno.test('DVE#render included template does not inherit parent slot fills', () => {
  const layouts: Types.StringRecord = {
    'layout.dve': '{{#slot s}}D{{/slot}}|{{> part.dve}}',
    'part.dve': '{{#slot s}}PART-DEFAULT{{/slot}}',
    'page.dve': '{{< layout.dve}}{{#block s}}FILLED{{/block}}{{/}}'
  }
  assertEquals(render(layouts['page.dve']!, {}, layouts), 'FILLED|PART-DEFAULT')
})

Deno.test('DVE#render inheritance fills slots from blocks', () => {
  const layout = '[T:{{#slot title}}D{{/slot}}|B:{{#slot body}}E{{/slot}}]'
  const child = '{{< main.dve}}{{#block title}}H{{/block}}{{#block body}}{{ u }}{{/block}}{{/}}'
  assertEquals(render(child, { u: 'Nea' }, { 'main.dve': layout }), '[T:H|B:Nea]')
})

Deno.test('DVE#render inheritance uses slot default when block missing', () => {
  const layout = '[T:{{#slot title}}D{{/slot}}|B:{{#slot body}}E{{/slot}}]'
  const child = '{{< main.dve}}{{#block title}}H{{/block}}{{/}}'
  assertEquals(render(child, {}, { 'main.dve': layout }), '[T:H|B:E]')
})

Deno.test('DVE#render multi-level inheritance falls back to deep slot default', () => {
  const layouts: Types.StringRecord = {
    'base.dve': 'B[{{#slot a}}da{{/slot}}]',
    'mid.dve': '{{< base.dve}}{{#block a}}M[{{#slot z}}dz{{/slot}}]{{/block}}{{/}}',
    'page.dve': '{{< mid.dve}}{{/}}'
  }
  assertEquals(render(layouts['page.dve']!, {}, layouts), 'B[M[dz]]')
})

Deno.test('DVE#render multi-level inheritance propagates nested slot fills', () => {
  const layouts: Types.StringRecord = {
    'base.dve': 'B[{{#slot a}}da{{/slot}}]',
    'mid.dve': '{{< base.dve}}{{#block a}}M[{{#slot b}}db{{/slot}}]{{/block}}{{/}}',
    'top.dve': '{{< mid.dve}}{{#block b}}T[{{#slot c}}dc{{/slot}}]{{/block}}{{/}}',
    'page.dve': '{{< top.dve}}{{#block c}}LEAF{{/block}}{{/}}'
  }
  assertEquals(render(layouts['page.dve']!, {}, layouts), 'B[M[T[LEAF]]]')
})

Deno.test('DVE#render nested each keeps outer-scope visible', () => {
  const tpl = '{{#each groups as g}}{{#each g.items as i}}{{g.name}}-{{i}},{{/each}}{{/each}}'
  const data = {
    groups: [
      { name: 'G1', items: [1, 2] },
      { name: 'G2', items: [3] }
    ]
  }
  assertEquals(render(tpl, data), 'G1-1,G1-2,G2-3,')
})

Deno.test('DVE#render nested if/else works', () => {
  const tpl = '{{#if outer}}{{#if inner}}BOTH{{else}}OUTER{{/if}}{{else}}NONE{{/if}}'
  assertEquals(render(tpl, { outer: true, inner: true }), 'BOTH')
  assertEquals(render(tpl, { outer: true, inner: false }), 'OUTER')
  assertEquals(render(tpl, { outer: false, inner: true }), 'NONE')
})

Deno.test('DVE#render null variable renders empty', () => {
  assertEquals(render('Hello {{ name }}.', { name: null }), 'Hello .')
})

Deno.test('DVE#render raw triple-brace does not escape', () => {
  assertEquals(render('{{{ value }}}', { value: '<b>ok</b>' }), '<b>ok</b>')
})

Deno.test('DVE#render re-resolves includes (no stale cached AST)', () => {
  let version = 1
  const dve = new DVE({ resolveInclude: () => `V${version}` })
  const compiled = dve.compile('{{> part.dve}}')
  assertEquals(dve.render(compiled, {}), 'V1')
  version = 2
  assertEquals(dve.render(compiled, {}), 'V2')
})

Deno.test('DVE#render rejects a block that targets a non-existent slot', () => {
  const layouts = { 'l.dve': '[{{#slot real}}D{{/slot}}]' }
  assertThrows(
    () => render('{{< l.dve}}{{#block ghost}}G{{/block}}{{/}}', {}, layouts),
    ReferenceError,
    'Block "ghost" has no matching slot'
  )
})

Deno.test('DVE#render rejects a typo block name (no silent drop)', () => {
  const layouts = { 'l.dve': '[{{#slot title}}D{{/slot}}]' }
  assertThrows(
    () => render('{{< l.dve}}{{#block ttile}}X{{/block}}{{/}}', {}, layouts),
    ReferenceError,
    'Block "ttile" has no matching slot'
  )
})

Deno.test('DVE#render rejects each exceeding the per-loop budget', () => {
  const dve = new DVE({ maxIterations: 5 })
  assertThrows(
    () => dve.render(dve.compile('{{#each xs as x}}{{x}}{{/each}}'), { xs: Array(10).fill(0) }),
    RangeError,
    'iterations'
  )
})

Deno.test('DVE#render rejects unclosed block at compile time', () => {
  const dve = new DVE()
  assertThrows(() => dve.compile('{{#if ok}}yes'), SyntaxError, 'Unclosed {{#if}} block')
})

Deno.test('DVE#render rejects when output exceeds the output-size budget', () => {
  const dve = new DVE({ maxOutputSize: 100 })
  const items = Array.from({ length: 1000 }, (_, i) => i)
  assertThrows(
    () => dve.render(dve.compile('{{#each items as x}}{{x}}{{/each}}'), { items }),
    RangeError,
    'output characters'
  )
})

Deno.test('DVE#render rejects when total iterations exceed the budget', () => {
  const dve = new DVE({ maxRenderIterations: 50 })
  const tpl = '{{#each groups as g}}{{#each g.items as i}}x{{/each}}{{/each}}'
  const groups = Array.from({ length: 10 }, () => ({ items: Array.from({ length: 10 }, () => 0) }))
  assertThrows(() => dve.render(dve.compile(tpl), { groups }), RangeError, 'total iterations')
})

Deno.test('DVE#render renders a plain template', () => {
  assertEquals(render('Hello World'), 'Hello World')
})

Deno.test('DVE#render renders a simple variable', () => {
  assertEquals(render('Hello {{ name }}.', { name: 'World' }), 'Hello World.')
})

Deno.test('DVE#render security constructor gadget resolves to nothing', () => {
  assertEquals(render('[{{ x.constructor }}|{{ x.constructor.constructor }}]', { x: {} }), '[|]')
})

Deno.test('DVE#render security does not leak polluted Object.prototype', () => {
  const proto = Object.prototype as unknown as Record<string, unknown>
  proto['isAdmin'] = 'POLLUTED'
  try {
    assertEquals(render('[{{ isAdmin }}]', { probe: {} }), '[]')
  } finally {
    delete proto['isAdmin']
  }
})

Deno.test('DVE#render security escapes a full XSS payload', () => {
  const payload = `<img src=x onerror="alert('x')">&<>'"`
  assertEquals(
    render('{{ payload }}', { payload }),
    '&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;&lt;&gt;&#39;&quot;'
  )
})

Deno.test('DVE#render security rejects function-call expressions', () => {
  assertThrows(() => render('{{ payload() }}', { payload: () => 'x' }), SyntaxError)
})

Deno.test('DVE#render slot fill containing a same-named slot uses default (no recursion)', () => {
  const layouts: Types.StringRecord = {
    'l.dve': '[{{#slot x}}default{{/slot}}]',
    'p.dve': '{{< l.dve}}{{#block x}}<{{#slot x}}inner{{/slot}}>{{/block}}{{/}}'
  }
  assertEquals(render(layouts['p.dve']!, {}, layouts), '[<inner>]')
})

Deno.test('DVE#render supports JS-like expressions', () => {
  assertEquals(render('{{ 2 + 3 * 4 }}'), '14')
  assertEquals(render('{{ a ?? "fb" }}', { a: null }), 'fb')
  assertEquals(render('{{ user.name }}', { user: { name: 'Nea' } }), 'Nea')
})

Deno.test('DVE#render throws when no resolver is configured for include', () => {
  const dve = new DVE()
  assertThrows(
    () => dve.render(dve.compile('{{> partial.dve}}')),
    ReferenceError,
    'No include resolver configured'
  )
})

Deno.test('DVE#render undefined variable renders empty', () => {
  assertEquals(render('Hello {{ name }}.', {}), 'Hello .')
})

Deno.test('DVE#render whitespace control trims around tag', () => {
  assertEquals(render('a   {{~ v ~}}   b', { v: 'V' }), 'aVb')
})

Deno.test('DVE#renderStream invokes onChunk for each emitted chunk', async () => {
  const chunks: string[] = []
  const dve = new DVE({ onChunk: (chunk) => chunks.push(chunk) })
  await drain(dve.renderStream(dve.compile('a{{ v }}b'), { v: 'X' }))
  assertEquals(chunks.join(''), 'aXb')
})

Deno.test('DVE#renderStream produces the same output as render', async () => {
  const dve = new DVE()
  const compiled = dve.compile('{{#each xs as x}}{{x}},{{/each}}')
  const out = await drain(dve.renderStream(compiled, { xs: [1, 2, 3] }))
  assertEquals(out, '1,2,3,')
})

Deno.test('DVE#renderStream returns a ReadableStream', () => {
  const dve = new DVE()
  const stream = dve.renderStream(dve.compile('Hi {{ name }}.'), { name: 'X' })
  assertEquals(stream instanceof ReadableStream, true)
  return stream.cancel()
})

Deno.test('DVE#renderStream surfaces render errors through the stream', async () => {
  const dve = new DVE({ maxOutputSize: 5 })
  const items = Array.from({ length: 100 }, (_, i) => i)
  const stream = dve.renderStream(dve.compile('{{#each items as x}}{{x}}{{/each}}'), { items })
  await assertRejects(() => drain(stream), RangeError)
})

Deno.test('DVE#renderString compiles and renders in one call', () => {
  const dve = new DVE()
  assertEquals(dve.renderString('Hi {{ name }}.', { name: 'X' }), 'Hi X.')
})

Deno.test('DVE#renderString matches compile + render output', () => {
  const dve = new DVE()
  const tpl = '{{#each xs as x}}{{x}},{{/each}}'
  const data = { xs: [1, 2, 3] }
  assertEquals(dve.renderString(tpl, data), dve.render(dve.compile(tpl), data))
})

Deno.test('DVE#renderStringStream matches renderString output', async () => {
  const dve = new DVE()
  const tpl = '{{#each xs as x}}{{x}};{{/each}}'
  const data = { xs: [1, 2, 3] }
  const out = await drain(dve.renderStringStream(tpl, data))
  assertEquals(out, dve.renderString(tpl, data))
})

Deno.test('DVE#validate aggregates multiple problems into one error', () => {
  const layouts: Types.StringRecord = { 'l.dve': '[{{#slot real}}D{{/slot}}]' }
  const dve = new DVE({ resolveInclude: (path) => layouts[path] ?? '' })
  let message = ''
  try {
    dve.validate(dve.compile('{{< l.dve}}{{#block g1}}G{{/block}}{{#block g2}}G{{/block}}{{/}}'))
  } catch (error) {
    message = (error as Error).message
  }
  assertEquals(message.includes('"g1"') && message.includes('"g2"'), true)
})

Deno.test('DVE#validate catches a ghost block before any render', () => {
  const layouts: Types.StringRecord = { 'l.dve': '[{{#slot real}}D{{/slot}}]' }
  const dve = new DVE({ resolveInclude: (path) => layouts[path] ?? '' })
  assertThrows(
    () => dve.validate(dve.compile('{{< l.dve}}{{#block ghost}}G{{/block}}{{/}}'), 'pg'),
    Error,
    'Block "ghost" has no matching slot'
  )
})

Deno.test('DVE#validate catches a malformed expression at boot', () => {
  const dve = new DVE()
  assertThrows(
    () => dve.validate(dve.compile('{{ a + }}')),
    Error,
    'Unexpected end of DVE expression'
  )
})

Deno.test('DVE#validate emits a view:validated event', () => {
  const events: Types.DveEvent[] = []
  const dve = new DVE({ onEmit: (event) => events.push(event) })
  dve.validate(dve.compile('plain'), 'plain')
  assertEquals(events.some((event) => event.eventKind === 'view:validated'), true)
})

Deno.test('DVE#validate passes for a structurally correct inheritance graph', () => {
  const layouts: Types.StringRecord = {
    'base.dve': 'B[{{#slot a}}da{{/slot}}]',
    'mid.dve': '{{< base.dve}}{{#block a}}M[{{#slot b}}db{{/slot}}]{{/block}}{{/}}',
    'page.dve': '{{< mid.dve}}{{#block b}}LEAF{{/block}}{{/}}'
  }
  const dve = new DVE({ resolveInclude: (path) => layouts[path] ?? '' })
  dve.validate(dve.compile(layouts['page.dve']!, 'page'), 'page')
})

Deno.test('DVE#validate rejects an over-nested expression at boot', () => {
  const dve = new DVE()
  const tpl = '{{ ' + '('.repeat(5000) + '1' + ')'.repeat(5000) + ' }}'
  assertThrows(() => dve.validate(dve.compile(tpl)), Error, 'nesting exceeded 64 levels')
})
