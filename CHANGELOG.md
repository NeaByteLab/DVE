# Changelog

All notable changes to DVE are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [0.1.0] - 2026-06-20

### Added

- Initial release of DVE, the Deserve Template Engine, extracted from [Deserve](https://github.com/NeaByteLab/Deserve) into a standalone, zero-dependency package that runs on Node, Deno, Bun, edge runtimes, and the browser via CDN
- A single `DVE` class as the public entry point, created with optional `EngineOptions` for include resolution, lifecycle observation, per-chunk streaming, and the render limits below
- `compile(text, name?)` parses a template into a reusable AST, throwing a `SyntaxError` for malformed input and a `RangeError` when the source exceeds `maxTemplateSize`
- `render(compiled, data?, name?)` renders a compiled template to a string, and `renderString(text, data?, name?)` compiles and renders in one call
- `renderStream(compiled, data?, name?)` and `renderStringStream(text, data?, name?)` return a standard `ReadableStream<Uint8Array>`, ready to hand straight to a `Response` body on an edge runtime, skipping empty chunks as it goes
- `validate(compiled, name?)` statically checks a compiled template, confirming every expression parses, every include and layout resolves, and every `{{#block}}` matches a layout `{{#slot}}`, throwing one aggregated error that lists all problems
- Template tags for escaped output `{{ value }}`, raw output `{{{ value }}}`, comments `{{!-- ... --}}`, includes `{{> path}}`, layout inheritance with `{{< layout}}` plus `{{#block}}` and `{{#slot}}`, conditionals with `{{#if}}` / `{{else if}}` / `{{else}}`, loops with `{{#each items as item}}`, and whitespace trimming with `~`
- Loop metadata helpers `@index`, `@first`, `@last`, and `@length` available inside every `{{#each}}` body
- A small sandboxed expression language supporting member access (`.` and null-safe `?.`), unary `! + -`, the full set of binary and comparison operators, nullish and logical operators, ternaries, grouping, string and numeric literals, and the literals `true`, `false`, `null`, and `undefined`
- Optional lifecycle events through `onEmit`, streaming `view:compiled`, `view:validated`, `view:rendered`, and `view:error`, plus an `onChunk` callback that observes each streamed chunk
- An editor extension under `editor/` providing syntax highlighting and snippets for `.dve` files in VS Code, Cursor, and Trae
- Documentation under `docs/` covering the engine, syntax, and expression language

### Security

- HTML escaping applied to every `{{ value }}` by default, so user data cannot inject markup, with raw output reserved for the explicit `{{{ value }}}` tag
- A sandboxed expression language that cannot call functions, index with brackets, assign, or run arbitrary code, and that reads only own data properties so the prototype chain stays unreachable
- Bounded rendering with caps on per-`{{#each}}` iterations, total render iterations, output size, template size, and include, expression, and block nesting depth, each crossing the limit with a clear error instead of hanging
