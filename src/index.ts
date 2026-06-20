import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Helper from '@app/helper.ts'
import Parser from '@app/parser.ts'
import View from '@app/view.ts'

/**
 * DVE template engine.
 * @description Compiles, validates, and renders DVE templates.
 */
export default class DVE {
  /** Resolved render limit settings */
  private readonly limits: Types.RenderLimits
  /** Lifecycle event emit callback */
  private readonly onEmit: Types.EventEmit | undefined
  /** Output chunk callback */
  private readonly onChunk: Types.ChunkCallback | undefined

  /**
   * Create a template engine.
   * @description Resolves options into render limits.
   * @param options - Engine configuration options
   */
  constructor(options: Types.EngineOptions = {}) {
    this.limits = {
      maxIterations: options.maxIterations ?? Constant.defaultMaxIterations,
      maxRenderIterations: options.maxRenderIterations ?? Constant.defaultMaxRenderIterations,
      maxOutputSize: options.maxOutputSize ?? Constant.defaultMaxOutputSize,
      maxTemplateSize: options.maxTemplateSize ?? Constant.defaultMaxTemplateSize,
      resolveInclude: options.resolveInclude
    }
    this.onEmit = options.onEmit
    this.onChunk = options.onChunk
  }

  /**
   * Compile template into AST.
   * @description Parses template and emits compiled event.
   * @param text - Template source to compile
   * @param name - Template name for events
   * @returns Compiled abstract syntax tree result
   */
  compile(text: string, name = '<template>'): Types.CompileResult {
    const compileStart = this.onEmit ? performance.now() : 0
    const compileResult: Types.CompileResult = {
      astNodes: Parser.parse(text, this.limits.maxTemplateSize)
    }
    this.onEmit?.({
      eventKind: 'view:compiled',
      eventName: name,
      durationMs: performance.now() - compileStart
    })
    return compileResult
  }

  /**
   * Render compiled template to string.
   * @description Renders compiled AST against the data.
   * @param compiled - Compiled template result
   * @param data - Data scope for rendering
   * @param name - Template name for events
   * @returns Rendered output string
   */
  render(compiled: Types.CompileResult, data: Types.DataRecord = {}, name = '<template>'): string {
    return this.runToString(compiled, name, data)
  }

  /**
   * Render compiled template to stream.
   * @description Streams compiled AST output as bytes.
   * @param compiled - Compiled template result
   * @param data - Data scope for rendering
   * @param name - Template name for events
   * @returns Readable stream of output bytes
   */
  renderStream(
    compiled: Types.CompileResult,
    data: Types.DataRecord = {},
    name = '<template>'
  ): ReadableStream<Uint8Array> {
    return this.runToStream(compiled, name, data)
  }

  /**
   * Compile and render to string.
   * @description Compiles template then renders the output.
   * @param text - Template source to render
   * @param data - Data scope for rendering
   * @param name - Template name for events
   * @returns Rendered output string
   */
  renderString(text: string, data: Types.DataRecord = {}, name = '<template>'): string {
    return this.runToString(this.compile(text, name), name, data)
  }

  /**
   * Compile and render to stream.
   * @description Compiles template then streams output bytes.
   * @param text - Template source to render
   * @param data - Data scope for rendering
   * @param name - Template name for events
   * @returns Readable stream of output bytes
   */
  renderStringStream(
    text: string,
    data: Types.DataRecord = {},
    name = '<template>'
  ): ReadableStream<Uint8Array> {
    return this.runToStream(this.compile(text, name), name, data)
  }

  /**
   * Validate a compiled template.
   * @description Throws when validation problems are found.
   * @param compiled - Compiled template result
   * @param name - Template name for events
   * @throws Error when template fails validation
   */
  validate(compiled: Types.CompileResult, name = '<template>'): void {
    const validateStart = this.onEmit ? performance.now() : 0
    const problems = View.validate(compiled.astNodes, this.limits)
    if (problems.length > 0) {
      const error = new Error(
        `Template "${name}" failed validation:\n  - ${problems.join('\n  - ')}`
      )
      this.onEmit?.({ eventKind: 'view:error', eventName: name, eventError: error })
      throw error
    }
    this.onEmit?.({
      eventKind: 'view:validated',
      eventName: name,
      durationMs: performance.now() - validateStart
    })
  }

  /**
   * Emit error and throw.
   * @description Wraps error, emits event, then throws.
   * @param name - Template name for events
   * @param renderError - Error value to wrap
   * @throws Error wrapped from the render error
   */
  private fail(name: string, renderError: unknown): never {
    const error = Helper.toError(renderError)
    this.onEmit?.({ eventKind: 'view:error', eventName: name, eventError: error })
    throw error
  }

  /**
   * Run render into a stream.
   * @description Pulls render chunks into byte stream.
   * @param compiled - Compiled template result
   * @param name - Template name for events
   * @param data - Data scope for rendering
   * @returns Readable stream of output bytes
   */
  private runToStream(
    compiled: Types.CompileResult,
    name: string,
    data: Types.DataRecord
  ): ReadableStream<Uint8Array> {
    const chunks = View.render(compiled.astNodes, data, this.limits)
    const renderStart = this.onEmit ? performance.now() : 0
    return new ReadableStream<Uint8Array>({
      pull: (controller) => {
        try {
          let next = chunks.next()
          while (!next.done && next.value === '') {
            next = chunks.next()
          }
          if (next.done) {
            controller.close()
            this.onEmit?.({
              eventKind: 'view:rendered',
              eventName: name,
              durationMs: performance.now() - renderStart
            })
            return
          }
          this.onChunk?.(next.value, name)
          controller.enqueue(Constant.encoder.encode(next.value))
        } catch (renderError) {
          const failure = Helper.toError(renderError)
          this.onEmit?.({ eventKind: 'view:error', eventName: name, eventError: failure })
          controller.error(failure)
        }
      }
    })
  }

  /**
   * Run render into a string.
   * @description Concatenates render chunks into output.
   * @param compiled - Compiled template result
   * @param name - Template name for events
   * @param data - Data scope for rendering
   * @returns Rendered output string
   * @throws Error when rendering fails
   */
  private runToString(compiled: Types.CompileResult, name: string, data: Types.DataRecord): string {
    const renderStart = this.onEmit ? performance.now() : 0
    try {
      let outputHtml = ''
      for (const chunk of View.render(compiled.astNodes, data, this.limits)) {
        outputHtml += chunk
      }
      this.onEmit?.({
        eventKind: 'view:rendered',
        eventName: name,
        durationMs: performance.now() - renderStart
      })
      return outputHtml
    } catch (renderError) {
      this.fail(name, renderError)
    }
  }
}

/** Re-export all public engine types */
export type * from '@app/types.ts'
