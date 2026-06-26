import DVE from '@app/index.ts'
import Fixture from '@bench/fixture.ts'

const engine = new DVE({ resolveInclude: (path) => Fixture.layoutSources[path] ?? '' })
const layoutCompiled = engine.compile(Fixture.layoutText, 'layout')

Deno.bench('compile expression template', () => {
  engine.compile(Fixture.exprText, 'expr')
})

Deno.bench('compile layout template', () => {
  engine.compile(Fixture.layoutText, 'layout')
})

Deno.bench('compile loop template', () => {
  engine.compile(Fixture.loopText, 'loop')
})

Deno.bench('compile simple variable', () => {
  engine.compile(Fixture.simpleText, 'simple')
})

Deno.bench('validate layout template', () => {
  engine.validate(layoutCompiled, 'layout')
})
