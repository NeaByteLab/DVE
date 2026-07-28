import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'

/**
 * Shared utility helper functions.
 * @description Static helpers for escaping and lookups.
 */
export default class Helper {
  /**
   * Escape HTML-sensitive characters.
   * @description Replaces reserved characters with entities.
   * @param text - Raw text to escape
   * @returns Escaped HTML-safe string
   */
  static escape(text: string): string {
    return text.replace(Constant.htmlEscapeRegex, (ch) => Constant.htmlEscapeMap[ch]!)
  }

  /**
   * Read an own property safely.
   * @description Returns undefined for missing or invalid.
   * @param base - Source value to read from
   * @param key - Property name to read
   * @returns Property value or undefined
   */
  static readOwn(base: unknown, key: string): unknown {
    if (base === null || base === undefined) {
      return undefined
    }
    if (typeof base !== 'object' && typeof base !== 'string') {
      return undefined
    }
    if (!Object.hasOwn(base as Types.DataRecord, key)) {
      return undefined
    }
    return (base as Types.DataRecord)[key]
  }

  /**
   * Coerce an unknown value to Error.
   * @description Wraps non-error values in an Error.
   * @param value - Value to convert
   * @returns Error instance for the value
   */
  static toError(value: unknown): Error {
    return value instanceof Error ? value : new Error(String(value))
  }
}
