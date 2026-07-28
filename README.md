<div align='center'>

# DVE (Deserve View Engine)

Tiny zero-dependency HTML template engine for every JavaScript runtime

[![Node](https://img.shields.io/badge/node-%3E%3D24-339933?logo=node.js&logoColor=white)](https://nodejs.org) [![Deno](https://img.shields.io/badge/deno-compatible-ffcb00?logo=deno&logoColor=000000)](https://deno.com) [![Bun](https://img.shields.io/badge/bun-compatible-f9f1e1?logo=bun&logoColor=000000)](https://bun.sh) [![CDN](https://img.shields.io/badge/cdn-jsdelivr%2Fesm.sh-blue)](https://cdn.jsdelivr.net/npm/@neabyte/dve)

[![Module type: Deno/ESM](https://img.shields.io/badge/module%20type-deno%2Fesm-brightgreen)](https://github.com/NeaByteLab/DVE) [![npm version](https://img.shields.io/npm/v/@neabyte/dve.svg)](https://www.npmjs.org/package/@neabyte/dve) [![JSR](https://jsr.io/badges/@neabyte/dve)](https://jsr.io/@neabyte/dve) [![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

</div>

## What is DVE?

DVE started life as the view engine inside [Deserve](https://github.com/NeaByteLab/Deserve). It was pulled out into its own package so the rendering layer is easier to maintain, lighter to depend on, and free to grow on its own. As a standalone library it now fits far more use cases than a single framework, from full server-rendered apps to edge functions, static builds, email templates, and anywhere else you need safe HTML from data.

DVE turns your HTML templates into finished pages, fast and safely. You write familiar `{{ value }}` tags, loops, conditionals, and reusable layouts. DVE fills them with your data and hands back ready-to-serve HTML, either as a string or a live stream. It ships as a single tiny package with no dependencies, so the same code runs on your server, at the edge, or straight from a CDN in the browser. And because user data is escaped by default and templates can't run arbitrary code, you get safe-by-default rendering without thinking about it.

If you want simple, predictable HTML rendering that just works everywhere, DVE is for you.

## Installation

> [!NOTE]
> **Prerequisites:** For **Deno** (install from [deno.com](https://deno.com/)). For **npm** use Node.js (e.g. [nodejs.org](https://nodejs.org/)).

**Deno (JSR):**

```bash
deno add jsr:@neabyte/dve
```

**npm:**

```bash
npm install @neabyte/dve
```

**CDN (jsDelivr/unpkg/esm.sh):**

```html
<script type="module">
  import DVE from 'https://cdn.jsdelivr.net/npm/@neabyte/dve/dist/index.mjs'
</script>
```

Or via [esm.sh](https://esm.sh):

```html
<script type="module">
  import DVE from 'https://esm.sh/@neabyte/dve'
</script>
```

Or via `importmap`:

```html
<script type="importmap">
  {
    "imports": {
      "@neabyte/dve": "https://cdn.jsdelivr.net/npm/@neabyte/dve/dist/index.mjs"
    }
  }
</script>
<script type="module">
  import DVE from '@neabyte/dve'
</script>
```

## Quick Start

```typescript
import DVE from '@neabyte/dve'

// Create one engine and reuse it across renders
const dve = new DVE()

// Render straight from template text in one call
const html = dve.renderString('Hello {{ user?.name ?? "Guest" }}.', {
  user: { name: 'Ada' }
})
// html is 'Hello Ada.'

// Compile once, then reuse the compiled template for many renders
const compiled = dve.compile('{{#each items as item}}{{ item }},{{/each}}')
dve.render(compiled, { items: [1, 2, 3] })
// returns '1,2,3,'
```

## Documentation

- **[Engine](docs/Engine.md)** - The `DVE` class: options, methods, events, and validation.
- **[Syntax](docs/Syntax.md)** - Template tags: variables, raw output, includes, layouts, conditionals, and loops.
- **[Expressions](docs/Expressions.md)** - The sandboxed expression language: operators, literals, and member access.
- **[Editor Extension](editor/README.md)** - Syntax highlighting and snippets for `.dve` files in VS Code, Cursor, and Trae.

The full index lives in [docs/README.md](docs/README.md).

## Build

**npm build (bundles to `dist/`):**

```bash
npm run build
```

## Testing

**Type check** - format, lint, and type-check:

```bash
deno task check
```

**Unit tests** - run all tests:

```bash
deno task test
```

- Tests live under `tests/` (dve, eval, expression, helper, parser, and tokenizer tests).

## Benchmarks

**Performance benchmarks** - run with `deno bench`:

```bash
deno task bench
```

- Benchmarks and results live in [benchmark/README.md](benchmark/README.md).

## License

This project is licensed under the MIT license. See the [LICENSE](LICENSE) file for details.
