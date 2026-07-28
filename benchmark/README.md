# Performance Benchmarks

Micro-benchmarks for the DVE template engine, run with [`deno bench`](https://docs.deno.com/runtime/reference/cli/bench/).

## Quick Start

From the repo root:

```bash
deno task bench
```

Run a single file:

```bash
deno bench benchmark/compile.bench.ts
deno bench benchmark/render.bench.ts
deno bench benchmark/eval.bench.ts
```

## What It Covers

| File               | Measures                                                        |
| ------------------ | --------------------------------------------------------------- |
| `compile.bench.ts` | Compiling and validating templates into reusable ASTs           |
| `render.bench.ts`  | End-to-end render across every template feature, plus streaming |
| `eval.bench.ts`    | Expression evaluator and HTML escape paths in isolation         |

## Test Environment

- **Machine**: Apple M3 Pro
- **Runtime**: Deno 2.9.4 (aarch64-apple-darwin)

## Results

Each number is the best of 3 `deno task bench` runs.

### Compile

| Benchmark                   | time/iter | iter/s    |
| --------------------------- | --------- | --------- |
| compile simple variable     | 316.5 ns  | 3,159,000 |
| compile expression template | 1.4 µs    | 736,000   |
| compile loop template       | 1.0 µs    | 997,400   |
| compile layout template     | 953.2 ns  | 1,049,000 |
| validate layout template    | 949.5 ns  | 1,053,000 |

### Render

| Benchmark                      | time/iter | iter/s     |
| ------------------------------ | --------- | ---------- |
| render simple variable         | 141.0 ns  | 7,094,000  |
| render raw output              | 59.2 ns   | 16,880,000 |
| render escaped output          | 424.7 ns  | 2,354,000  |
| render with comment            | 148.5 ns  | 6,732,000  |
| render expression evaluation   | 408.4 ns  | 2,448,000  |
| render if else chain           | 100.6 ns  | 9,945,000  |
| render whitespace control (50) | 4.6 µs    | 218,900    |
| render each item only (50)     | 5.7 µs    | 175,500    |
| render each else empty         | 59.1 ns   | 16,910,000 |
| render each meta (50)          | 19.8 µs   | 50,600     |
| render each meta (500)         | 198.4 µs  | 5,041      |
| render each nested (20x5)      | 20.1 µs   | 49,650     |
| render include in loop (50)    | 24.0 µs   | 41,700     |
| render layout extend           | 1.4 µs    | 708,300    |
| render stream each meta (50)   | 103.7 µs  | 9,643      |

### Eval

| Benchmark                  | time/iter | iter/s     |
| -------------------------- | --------- | ---------- |
| eval plain identifier      | 51.0 ns   | 19,600,000 |
| eval meta var @index       | 50.1 ns   | 19,950,000 |
| eval meta var @first       | 49.2 ns   | 20,320,000 |
| eval dotted path           | 81.6 ns   | 12,250,000 |
| eval expression cold parse | 281.6 ns  | 3,551,000  |
| run prepared dotted path   | 21.2 ns   | 47,210,000 |
| run prepared deep path     | 17.3 ns   | 57,940,000 |
| run prepared expression    | 36.9 ns   | 27,090,000 |
| run prepared logical       | 78.0 ns   | 12,830,000 |
| run prepared ternary       | 46.4 ns   | 21,530,000 |
| run prepared nullish       | 63.0 ns   | 15,870,000 |
| escape plain text          | 42.5 ns   | 23,510,000 |
| escape rich text           | 480.6 ns  | 2,081,000  |
