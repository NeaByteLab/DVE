import type * as Types from '@app/types.ts'

/**
 * Shared benchmark fixtures.
 * @description Template texts, data, and stream helper.
 */
export default class Fixture {
  /** Include and layout resolver sources */
  static readonly layoutSources: Readonly<Record<string, string>> = {
    'partials/row.dve': '<li>{{ item }}</li>',
    'layouts/main.dve':
      '<title>{{#slot title}}Untitled{{/slot}}</title><main>{{#slot body}}{{/slot}}</main>'
  }
  /** Simple variable template text */
  static readonly simpleText = 'Hello {{ name }}.'
  /** Raw output template text */
  static readonly rawText = '{{{ html }}}'
  /** Escaped output template text */
  static readonly escapedText = '{{ html }}'
  /** Comment template text */
  static readonly commentText = 'a {{!-- removed --}} b {{ name }}'
  /** Expression template text */
  static readonly exprText =
    'Hello {{ user.name }}, {{ user.age + 1 }} next year, {{ user.admin ? "ADMIN" : "USER" }}.'
  /** If else chain template text */
  static readonly ifChainText =
    '{{#if user.admin}}ADMIN{{else if user.member}}MEMBER{{else}}GUEST{{/if}}'
  /** Whitespace control template text */
  static readonly whitespaceText = '{{#each items as item~}}\n  {{ item }}\n{{~/each}}'
  /** Each item template text */
  static readonly eachItemText = '{{#each items as item}}({{ item }});{{/each}}'
  /** Each else template text */
  static readonly eachElseText = '{{#each items as item}}{{ item }}{{else}}empty{{/each}}'
  /** Each metadata template text */
  static readonly eachMetaText =
    '{{#each items as item}}({{ @index }}/{{ @length }} {{#if @first}}F{{else}}-{{/if}}{{#if @last}}L{{else}}-{{/if}}={{ item }});{{/each}}'
  /** Nested each template text */
  static readonly eachNestedText =
    '{{#each rows as row}}[{{#each row as cell}}{{ @index }}:{{ cell }};{{/each}}]{{/each}}'
  /** Compile loop template text */
  static readonly loopText =
    '{{#each items as item}}({{ @index }}/{{ @length }}={{ item }});{{/each}}'
  /** Include in loop template text */
  static readonly includeText = '<ul>{{#each items as item}}{{> partials/row.dve}}{{/each}}</ul>'
  /** Layout extend template text */
  static readonly layoutText =
    '{{< layouts/main.dve}}{{#block title}}Home{{/block}}{{#block body}}<p>{{ msg }}</p>{{/block}}{{/}}'

  /** Simple render data */
  static readonly simpleData: Types.DataRecord = { name: 'World' }
  /** Raw render data */
  static readonly rawData: Types.DataRecord = { html: '<b>bold</b>' }
  /** Escaped render data */
  static readonly escapedData: Types.DataRecord = { html: '<b>"bold" & \'quoted\'</b>' }
  /** Expression render data */
  static readonly exprData: Types.DataRecord = { user: { name: 'Ann', age: 29, admin: true } }
  /** If chain render data */
  static readonly ifData: Types.DataRecord = { user: { admin: false, member: true } }
  /** Layout render data */
  static readonly layoutData: Types.DataRecord = { msg: 'Welcome' }
  /** Empty array render data */
  static readonly emptyData: Types.DataRecord = { items: [] }
  /** Fifty item render data */
  static readonly items50: Types.DataRecord = {
    items: Array.from({ length: 50 }, (_, index) => index)
  }
  /** Five hundred item render data */
  static readonly items500: Types.DataRecord = {
    items: Array.from({ length: 500 }, (_, index) => index)
  }
  /** Nested rows render data */
  static readonly rowsData: Types.DataRecord = {
    rows: Array.from({ length: 20 }, () => ['a', 'b', 'c', 'd', 'e'])
  }
  /** Expression evaluator scope */
  static readonly evalScope: Types.DataRecord = {
    item: 5,
    name: 'World',
    user: { name: 'Ann', age: 29, admin: true },
    '@index': 3,
    '@length': 50,
    '@first': false,
    '@last': true
  }
  /** Plain text for escaping */
  static readonly plainText = 'plain text with no special characters at all'
  /** Rich text for escaping */
  static readonly richText = '<script>alert("x & y")</script> <b>\'bold\'</b>'

  /**
   * Drain a readable stream fully.
   * @description Reads every chunk until the stream ends.
   * @param stream - Readable byte stream to drain
   */
  static async drainStream(stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader()
    while (true) {
      const next = await reader.read()
      if (next.done) {
        break
      }
    }
  }
}
