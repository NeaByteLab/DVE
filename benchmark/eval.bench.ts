import Eval from '@app/eval.ts'
import Helper from '@app/helper.ts'
import Fixture from '@bench/fixture.ts'

const scope = Fixture.evalScope

const preparedPath = Eval.prepare('user.name')
const preparedDeep = Eval.prepare('user.profile.name')
const preparedExpr = Eval.prepare('user.age + 1')
const preparedLogical = Eval.prepare('user.admin && user.age > 18')
const preparedTernary = Eval.prepare('user.admin ? "ADMIN" : "USER"')
const preparedNullish = Eval.prepare('user.nickname ?? user.name')

Deno.bench('eval dotted path', () => {
  Eval.evaluate('user.name', scope)
})

Deno.bench('eval expression cold parse', () => {
  Eval.evaluate('user.age + 1', scope)
})

Deno.bench('eval meta var @first', () => {
  Eval.evaluate('@first', scope)
})

Deno.bench('eval meta var @index', () => {
  Eval.evaluate('@index', scope)
})

Deno.bench('eval plain identifier', () => {
  Eval.evaluate('item', scope)
})

Deno.bench('escape plain text', () => {
  Helper.escape(Fixture.plainText)
})

Deno.bench('escape rich text', () => {
  Helper.escape(Fixture.richText)
})

Deno.bench('run prepared deep path', () => {
  Eval.run(preparedDeep, scope)
})

Deno.bench('run prepared dotted path', () => {
  Eval.run(preparedPath, scope)
})

Deno.bench('run prepared expression', () => {
  Eval.run(preparedExpr, scope)
})

Deno.bench('run prepared logical', () => {
  Eval.run(preparedLogical, scope)
})

Deno.bench('run prepared nullish', () => {
  Eval.run(preparedNullish, scope)
})

Deno.bench('run prepared ternary', () => {
  Eval.run(preparedTernary, scope)
})
