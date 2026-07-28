import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Helper from '@app/helper.ts'
import Parser from '@app/parser.ts'
import View from '@app/view.ts'

/**
 * Public template engine facade.
 * @description Compiles, validates, and renders templates.
 */
export default class DVE {
  /** Resolved render limit configuration */
  private readonly limits: Types.RenderLimits
  /** Optional lifecycle event callback */
  private readonly onEmit: Types.EventEmit | undefined
  /** Optional streaming chunk callback */
  private readonly onChunk: Types.ChunkCallback | undefined

  /**
   * Create a template engine instance.
   * @description Applies options with default limits.
   * @param options - Engine construction options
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
   * Compile template text to an AST.
   * @description Parses text and emits a compiled event.
   * @param text - Template source text
   * @param name - Template name for events
   * @returns Compiled template result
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
   * Render a compiled template.
   * @description Produces the output as a string.
   * @param compiled - Compiled template result
   * @param data - Variable scope data
   * @param name - Template name for events
   * @returns Rendered output string
   */
  render(compiled: Types.CompileResult, data: Types.DataRecord = {}, name = '<template>'): string {
    return this.runToString(compiled, name, data)
  }

  /**
   * Render a compiled template to a stream.
   * @description Streams output as encoded chunks.
   * @param compiled - Compiled template result
   * @param data - Variable scope data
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
   * Compile and render template text.
   * @description Produces the output as a string.
   * @param text - Template source text
   * @param data - Variable scope data
   * @param name - Template name for events
   * @returns Rendered output string
   */
  renderString(text: string, data: Types.DataRecord = {}, name = '<template>'): string {
    return this.runToString(this.compile(text, name), name, data)
  }

  /**
   * Compile and stream template text.
   * @description Streams output as encoded chunks.
   * @param text - Template source text
   * @param data - Variable scope data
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
   * @description Throws when validation problems exist.
   * @param compiled - Compiled template result
   * @param name - Template name for events
   * @throws SyntaxError when validation fails
   */
  validate(compiled: Types.CompileResult, name = '<template>'): void {
    const validateStart = this.onEmit ? performance.now() : 0
    const problems = View.validate(compiled.astNodes, this.limits)
    if (problems.length > 0) {
      const error = new SyntaxError(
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
   * Emit an error event and throw.
   * @description Wraps and reports the render failure.
   * @param name - Template name for events
   * @param renderError - Underlying render error
   * @returns Never returns normally
   * @throws Error the wrapped render error
   */
  private fail(name: string, renderError: unknown): never {
    const error = Helper.toError(renderError)
    this.onEmit?.({ eventKind: 'view:error', eventName: name, eventError: error })
    throw error
  }

  /**
   * Render a template to a byte stream.
   * @description Enqueues chunks and reports events.
   * @param compiled - Compiled template result
   * @param name - Template name for events
   * @param data - Variable scope data
   * @returns Readable stream of output bytes
   */
  private runToStream(
    compiled: Types.CompileResult,
    name: string,
    data: Types.DataRecord
  ): ReadableStream<Uint8Array> {
    const renderStart = this.onEmit ? performance.now() : 0
    return new ReadableStream<Uint8Array>({
      start: (controller) => {
        try {
          View.render(compiled.astNodes, data, this.limits, (chunk) => {
            if (chunk === '') {
              return
            }
            this.onChunk?.(chunk, name)
            controller.enqueue(Constant.encoder.encode(chunk))
          })
          controller.close()
          this.onEmit?.({
            eventKind: 'view:rendered',
            eventName: name,
            durationMs: performance.now() - renderStart
          })
        } catch (renderError) {
          const failure = Helper.toError(renderError)
          this.onEmit?.({ eventKind: 'view:error', eventName: name, eventError: failure })
          controller.error(failure)
        }
      }
    })
  }

  /**
   * Render a template to a string.
   * @description Joins chunks and reports events.
   * @param compiled - Compiled template result
   * @param name - Template name for events
   * @param data - Variable scope data
   * @returns Rendered output string
   */
  private runToString(compiled: Types.CompileResult, name: string, data: Types.DataRecord): string {
    const renderStart = this.onEmit ? performance.now() : 0
    try {
      const parts: string[] = []
      View.render(compiled.astNodes, data, this.limits, (chunk) => parts.push(chunk))
      this.onEmit?.({
        eventKind: 'view:rendered',
        eventName: name,
        durationMs: performance.now() - renderStart
      })
      return parts.join('')
    } catch (renderError) {
      this.fail(name, renderError)
    }
  }
}

/** Re-export all public engine types */
export type * from '@app/types.ts'
