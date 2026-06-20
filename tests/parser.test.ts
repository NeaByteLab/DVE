import { assertEquals, assertThrows } from '@std/assert'
import Parser from '@app/parser.ts'

Deno.test('Parser#parse accepts block nesting at the depth limit', () => {
  const tpl = '{{#if a}}'.repeat(64) + 'x' + '{{/if}}'.repeat(64)
  assertEquals(Parser.parse(tpl).length, 1)
})

Deno.test('Parser#parse close without open throws', () => {
  assertThrows(
    () => Parser.parse('{{/if}}'),
    SyntaxError,
    'Unexpected {{/if}} without matching opening block'
  )
})

Deno.test('Parser#parse comment is removed', () => {
  const nodes = Parser.parse('A{{!-- hidden --}}B')
  assertEquals(
    nodes.map((node) => node.type),
    ['text', 'text']
  )
  assertEquals((nodes[0] as { textValue: string }).textValue, 'A')
  assertEquals((nodes[1] as { textValue: string }).textValue, 'B')
})

Deno.test('Parser#parse comment with inner close stops at first --}}', () => {
  const nodes = Parser.parse('A{{!-- x }} y --}}B')
  assertEquals(
    nodes.map((node) => (node as { textValue: string }).textValue),
    ['A', 'B']
  )
})

Deno.test('Parser#parse consecutive tags without text between', () => {
  const nodes = Parser.parse('{{a}}{{b}}')
  assertEquals(nodes.length, 2)
  assertEquals((nodes[0] as { dataPath: string }).dataPath, 'a')
  assertEquals((nodes[1] as { dataPath: string }).dataPath, 'b')
})

Deno.test('Parser#parse delimiter ambiguity matches first valid close', () => {
  assertEquals((Parser.parse('{{{ x }}')[0] as { type: string }).type, 'var')
  const nested = Parser.parse('{{ {{ }}')
  assertEquals(nested.length, 1)
  assertEquals(nested[0]?.type, 'text')
  assertEquals((nested[0] as { textValue: string }).textValue, '{{ ')
})

Deno.test('Parser#parse directive-like variable names are not mistaken for blocks', () => {
  assertEquals(Parser.parse('{{ ifx }}')[0]?.type, 'var')
  assertEquals(Parser.parse('{{ iffy }}')[0]?.type, 'var')
  assertEquals(Parser.parse('{{ eachX }}')[0]?.type, 'var')
})

Deno.test('Parser#parse each block', () => {
  const nodes = Parser.parse('{{#each items as item}}{{item}}{{/each}}')
  assertEquals(nodes[0]?.type, 'each')
})

Deno.test('Parser#parse each with else branch', () => {
  const nodes = Parser.parse('{{#each xs as x}}{{x}}{{else}}none{{/each}}')
  const node = nodes[0] as { childNodes: unknown[]; elseBranch: unknown[] }
  assertEquals(node.childNodes.length, 1)
  assertEquals(node.elseBranch.length, 1)
})

Deno.test('Parser#parse each with underscore identifier', () => {
  const nodes = Parser.parse('{{#each items as _item}}{{_item}}{{/each}}')
  assertEquals((nodes[0] as { itemAlias: string }).itemAlias, '_item')
})

Deno.test('Parser#parse each without as clause defaults to item', () => {
  const nodes = Parser.parse('{{#each items}}{{item}}{{/each}}')
  assertEquals((nodes[0] as { itemAlias: string }).itemAlias, 'item')
})

Deno.test('Parser#parse else inside each block throws', () => {
  assertThrows(
    () => Parser.parse('{{#each items}}{{else if x}}{{/each}}'),
    SyntaxError,
    'Unexpected {{else if}} inside {{#each}} block'
  )
})

Deno.test('Parser#parse else without if throws', () => {
  assertThrows(() => Parser.parse('{{else}}'), SyntaxError, 'Unexpected {{else}} without matching')
})

Deno.test('Parser#parse else-if adds branches', () => {
  const nodes = Parser.parse('{{#if a}}A{{else if b}}B{{else}}C{{/if}}')
  const node = nodes[0] as { ifBranches: { testExpr: string }[]; elseBranch: unknown[] }
  assertEquals(node.ifBranches.length, 2)
  assertEquals(node.ifBranches[0]?.testExpr, 'a')
  assertEquals(node.ifBranches[1]?.testExpr, 'b')
  assertEquals(node.elseBranch.length, 1)
})

Deno.test('Parser#parse else-if after else throws', () => {
  assertThrows(
    () => Parser.parse('{{#if a}}A{{else}}B{{else if c}}C{{/if}}'),
    SyntaxError,
    'Unexpected {{else if}} after {{else}}'
  )
})

Deno.test('Parser#parse empty #block/#slot name throws a clear error (no bypass)', () => {
  assertThrows(
    () => Parser.parse('{{#block }}{{/block}}'),
    SyntaxError,
    'Missing name for {{#block}}'
  )
  assertThrows(
    () => Parser.parse('{{#block}}{{/block}}'),
    SyntaxError,
    'Missing name for {{#block}}'
  )
  assertThrows(() => Parser.parse('{{#slot }}{{/slot}}'), SyntaxError, 'Missing name for {{#slot}}')
  assertThrows(() => Parser.parse('{{#slot}}{{/slot}}'), SyntaxError, 'Missing name for {{#slot}}')
})

Deno.test('Parser#parse empty #each iterable throws a clear error', () => {
  assertThrows(
    () => Parser.parse('{{#each }}{{/each}}'),
    SyntaxError,
    'Missing iterable for {{#each}}'
  )
  assertThrows(
    () => Parser.parse('{{#each}}{{/each}}'),
    SyntaxError,
    'Missing iterable for {{#each}}'
  )
})

Deno.test('Parser#parse empty #if condition throws a clear error', () => {
  assertThrows(() => Parser.parse('{{#if }}{{/if}}'), SyntaxError, 'Missing condition for {{#if}}')
  assertThrows(() => Parser.parse('{{#if}}{{/if}}'), SyntaxError, 'Missing condition for {{#if}}')
})

Deno.test('Parser#parse empty extend path throws a clear error', () => {
  assertThrows(() => Parser.parse('{{<}}{{/}}'), SyntaxError, 'Missing layout path for {{<}}')
  assertThrows(() => Parser.parse('{{< }}{{/}}'), SyntaxError, 'Missing layout path for {{<}}')
})

Deno.test('Parser#parse empty raw tag is ignored', () => {
  const nodes = Parser.parse('a{{{}}}b')
  assertEquals(nodes.length, 2)
})

Deno.test('Parser#parse empty string returns empty array', () => {
  assertEquals(Parser.parse(''), [])
})

Deno.test('Parser#parse empty tag is ignored', () => {
  const nodes = Parser.parse('a{{}}b')
  assertEquals(
    nodes.map((node) => node.type),
    ['text', 'text']
  )
})

Deno.test('Parser#parse empty {{else if}} condition throws a clear error', () => {
  assertThrows(
    () => Parser.parse('{{#if a}}A{{else if }}B{{/if}}'),
    SyntaxError,
    'Missing condition for {{else if}}'
  )
  assertThrows(
    () => Parser.parse('{{#if a}}A{{else if}}B{{/if}}'),
    SyntaxError,
    'Missing condition for {{else if}}'
  )
})

Deno.test('Parser#parse extend with block frame', () => {
  const nodes = Parser.parse('{{< layout.dve}}{{#block body}}hi{{/block}}{{/}}')
  assertEquals(nodes[0]?.type, 'extend')
  const node = nodes[0] as {
    templatePath: string
    childNodes: Array<{ type: string; nodeName: string }>
  }
  assertEquals(node.templatePath, 'layout.dve')
  assertEquals(node.childNodes[0]?.type, 'block')
  assertEquals(node.childNodes[0]?.nodeName, 'body')
})

Deno.test('Parser#parse hash-prefixed token is never treated as a variable', () => {
  assertThrows(() => Parser.parse('{{#ify}}'), SyntaxError, 'Unknown directive {{#ify}}')
})

Deno.test('Parser#parse honors a custom max template size', () => {
  assertThrows(() => Parser.parse('xxxxxxxxxxxxxxx', 10), RangeError, 'exceeds maximum of 10')
})

Deno.test('Parser#parse if block uses branches', () => {
  const nodes = Parser.parse('{{#if ok}}yes{{/if}}')
  assertEquals(nodes[0]?.type, 'if')
  const node = nodes[0] as { ifBranches: unknown[]; elseBranch: unknown[] }
  assertEquals(node.ifBranches.length, 1)
  assertEquals(node.elseBranch.length, 0)
})

Deno.test('Parser#parse if/else block', () => {
  const nodes = Parser.parse('{{#if ok}}yes{{else}}no{{/if}}')
  const node = nodes[0] as { ifBranches: { childNodes: unknown[] }[]; elseBranch: unknown[] }
  assertEquals(node.ifBranches[0]?.childNodes.length, 1)
  assertEquals(node.elseBranch.length, 1)
})

Deno.test('Parser#parse include tag', () => {
  const nodes = Parser.parse('{{> partial.dve}}')
  assertEquals(nodes[0]?.type, 'include')
  assertEquals((nodes[0] as { templatePath: string }).templatePath, 'partial.dve')
})

Deno.test('Parser#parse include with empty path is ignored', () => {
  const nodes = Parser.parse('a{{> }}b')
  assertEquals(
    nodes.map((node) => node.type),
    ['text', 'text']
  )
})

Deno.test('Parser#parse mismatched close throws', () => {
  assertThrows(
    () => Parser.parse('{{#if ok}}{{/each}}'),
    SyntaxError,
    'Unexpected {{/each}} without matching opening block'
  )
})

Deno.test('Parser#parse mixed text and tags', () => {
  const nodes = Parser.parse('Hello {{name}}!')
  assertEquals(
    nodes.map((node) => node.type),
    ['text', 'var', 'text']
  )
})

Deno.test('Parser#parse multiline comment is removed', () => {
  const nodes = Parser.parse('X{{!--\nline\n--}}Y')
  assertEquals(
    nodes.map((node) => node.type),
    ['text', 'text']
  )
})

Deno.test('Parser#parse nested each blocks', () => {
  const nodes = Parser.parse('{{#each o as a}}{{#each i as b}}{{b}}{{/each}}{{/each}}')
  assertEquals(nodes[0]?.type, 'each')
})

Deno.test('Parser#parse nested if blocks', () => {
  const nodes = Parser.parse('{{#if a}}{{#if b}}inner{{/if}}{{/if}}')
  assertEquals(nodes[0]?.type, 'if')
  const inner = (nodes[0] as { ifBranches: { childNodes: Array<{ type: string }> }[] })
    .ifBranches[0]?.childNodes
  assertEquals(inner?.[0]?.type, 'if')
})

Deno.test('Parser#parse pathological unclosed openers parse in linear time', () => {
  const bomb = '{{'.repeat(100_000)
  const start = performance.now()
  const nodes = Parser.parse(bomb)
  const elapsed = performance.now() - start
  assertEquals(nodes.length, 1)
  assertEquals(nodes[0]?.type, 'text')
  assertEquals(elapsed < 1000, true)
})

Deno.test('Parser#parse plain text returns text node', () => {
  const nodes = Parser.parse('Hello World')
  assertEquals(nodes.length, 1)
  assertEquals(nodes[0]?.type, 'text')
})

Deno.test('Parser#parse processes every tag alternation branch in linear time', () => {
  const vectors: [string, string][] = [
    ['var openers', '{{'.repeat(100_000)],
    ['raw openers', '{{{'.repeat(100_000)],
    ['comment openers', '{{!--'.repeat(100_000)],
    ['lone braces', '{'.repeat(200_000)],
    ['alternating brace-char', '{x'.repeat(100_000)],
    ['unclosed comment body', '{{!--' + 'a'.repeat(500_000)],
    ['unclosed raw body', '{{{' + 'a'.repeat(500_000)],
    ['unclosed var body', '{{' + 'a'.repeat(500_000)],
    ['near-miss closers', '{{a}'.repeat(100_000)],
    ['tempered inner braces', '{{a{b'.repeat(100_000)]
  ]
  for (const [label, input] of vectors) {
    const start = performance.now()
    Parser.parse(input, input.length + 1)
    const elapsed = performance.now() - start
    assertEquals(
      elapsed < 500,
      true,
      `${label} took ${elapsed.toFixed(1)}ms (expected linear < 500ms)`
    )
  }
})

Deno.test('Parser#parse raw variable tag', () => {
  const nodes = Parser.parse('{{{html}}}')
  assertEquals(nodes[0]?.type, 'var')
  assertEquals((nodes[0] as { rawFlag: boolean }).rawFlag, true)
})

Deno.test('Parser#parse rejects block nesting beyond the depth limit', () => {
  const tpl = '{{#if a}}'.repeat(5000) + 'x' + '{{/if}}'.repeat(5000)
  assertThrows(() => Parser.parse(tpl), SyntaxError, 'block nesting exceeded 64 levels')
})

Deno.test('Parser#parse rejects template exceeding max size', () => {
  assertThrows(
    () => Parser.parse('x'.repeat(1_000_001)),
    RangeError,
    'Template size 1000001 exceeds maximum'
  )
})

Deno.test('Parser#parse slot with default content', () => {
  const nodes = Parser.parse('{{#slot title}}Default{{/slot}}')
  assertEquals(nodes[0]?.type, 'slot')
  assertEquals((nodes[0] as { nodeName: string }).nodeName, 'title')
  assertEquals((nodes[0] as { childNodes: unknown[] }).childNodes.length, 1)
})

Deno.test('Parser#parse tags with extra whitespace are trimmed', () => {
  const nodes = Parser.parse('{{  name  }}')
  assertEquals((nodes[0] as { dataPath: string }).dataPath, 'name')
})

Deno.test('Parser#parse unclosed each block throws', () => {
  assertThrows(() => Parser.parse('{{#each items}}{{item}}'), SyntaxError, 'Unclosed {{#each}}')
})

Deno.test('Parser#parse unclosed extend block throws', () => {
  assertThrows(() => Parser.parse('{{< layout.dve}}'), SyntaxError, 'Unclosed {{#extend}} block')
})

Deno.test('Parser#parse unclosed if block throws', () => {
  assertThrows(() => Parser.parse('{{#if ok}}yes'), SyntaxError, 'Unclosed {{#if}} block')
})

Deno.test('Parser#parse unknown closing directive throws a clear error', () => {
  assertThrows(
    () => Parser.parse('{{#if c}}Y{{/foo}}'),
    SyntaxError,
    'Unknown directive {{/foo}}'
  )
})

Deno.test('Parser#parse unknown hash directive throws a clear error', () => {
  assertThrows(
    () => Parser.parse('{{#if c}}Y{{#else}}N{{/if}}'),
    SyntaxError,
    'Unknown directive {{#else}}'
  )
  assertThrows(
    () => Parser.parse('{{#whatever}}x{{/whatever}}'),
    SyntaxError,
    'Unknown directive {{#whatever}}'
  )
  assertThrows(() => Parser.parse('{{#iff c}}Y'), SyntaxError, 'Unknown directive {{#iff c}}')
})

Deno.test('Parser#parse variable tag is not raw', () => {
  const nodes = Parser.parse('{{name}}')
  assertEquals(nodes[0]?.type, 'var')
  assertEquals((nodes[0] as { rawFlag: boolean }).rawFlag, false)
})

Deno.test('Parser#parse whitespace control trims surrounding text', () => {
  const nodes = Parser.parse('a   {{~ v ~}}   b')
  assertEquals(nodes.length, 3)
  assertEquals((nodes[0] as { textValue: string }).textValue, 'a')
  assertEquals((nodes[2] as { textValue: string }).textValue, 'b')
})
