import DVE from '@app/index.ts'
import Fixture from '@bench/fixture.ts'

const engine = new DVE()
const layoutEngine = new DVE({ resolveInclude: (path) => Fixture.layoutSources[path] ?? '' })

const simple = engine.compile(Fixture.simpleText, 'simple')
const raw = engine.compile(Fixture.rawText, 'raw')
const escaped = engine.compile(Fixture.escapedText, 'escaped')
const comment = engine.compile(Fixture.commentText, 'comment')
const expr = engine.compile(Fixture.exprText, 'expr')
const ifChain = engine.compile(Fixture.ifChainText, 'if-chain')
const whitespace = engine.compile(Fixture.whitespaceText, 'whitespace')
const eachItem = engine.compile(Fixture.eachItemText, 'each-item')
const eachElse = engine.compile(Fixture.eachElseText, 'each-else')
const eachMeta = engine.compile(Fixture.eachMetaText, 'each-meta')
const eachNested = engine.compile(Fixture.eachNestedText, 'each-nested')
const include = layoutEngine.compile(Fixture.includeText, 'include')
const layout = layoutEngine.compile(Fixture.layoutText, 'layout')

Deno.bench('render each else empty', () => {
  engine.render(eachElse, Fixture.emptyData, 'each-else')
})

Deno.bench('render each item only (50)', () => {
  engine.render(eachItem, Fixture.items50, 'each-item')
})

Deno.bench('render each meta (50)', () => {
  engine.render(eachMeta, Fixture.items50, 'each-meta')
})

Deno.bench('render each meta (500)', () => {
  engine.render(eachMeta, Fixture.items500, 'each-meta')
})

Deno.bench('render each nested (20x5)', () => {
  engine.render(eachNested, Fixture.rowsData, 'each-nested')
})

Deno.bench('render escaped output', () => {
  engine.render(escaped, Fixture.escapedData, 'escaped')
})

Deno.bench('render expression evaluation', () => {
  engine.render(expr, Fixture.exprData, 'expr')
})

Deno.bench('render if else chain', () => {
  engine.render(ifChain, Fixture.ifData, 'if-chain')
})

Deno.bench('render include in loop (50)', () => {
  layoutEngine.render(include, Fixture.items50, 'include')
})

Deno.bench('render layout extend', () => {
  layoutEngine.render(layout, Fixture.layoutData, 'layout')
})

Deno.bench('render raw output', () => {
  engine.render(raw, Fixture.rawData, 'raw')
})

Deno.bench('render simple variable', () => {
  engine.render(simple, Fixture.simpleData, 'simple')
})

Deno.bench('render stream each meta (50)', async () => {
  await Fixture.drainStream(engine.renderStream(eachMeta, Fixture.items50, 'each-meta'))
})

Deno.bench('render whitespace control (50)', () => {
  engine.render(whitespace, Fixture.items50, 'whitespace')
})

Deno.bench('render with comment', () => {
  engine.render(comment, Fixture.simpleData, 'comment')
})
