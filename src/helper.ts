import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'

/**
 * Template engine helper utilities.
 * @description Provides escaping and safe property lookup.
 */
export default class Helper {
  /**
   * Escape HTML special characters.
   * @description Replaces unsafe characters with HTML entities.
   * @param text - Raw text to escape
   * @returns HTML-safe escaped string
   */
  static escape(text: string): string {
    return text.replace(Constant.htmlEscapeRegex, (ch) => Constant.htmlEscapeMap[ch]!)
  }

  /**
   * Resolve value at dotted path.
   * @description Walks dot-separated path through nested objects.
   * @param dataObject - Root object to traverse
   * @param dataPath - Dot-separated property path
   * @returns Value found at path
   */
  static lookup(dataObject: unknown, dataPath: string): unknown {
    let currentValue: unknown = dataObject
    let scanStart = 0
    const pathLength = dataPath.length
    while (scanStart <= pathLength) {
      let scanEnd = dataPath.indexOf('.', scanStart)
      if (scanEnd === -1) {
        scanEnd = pathLength
      }
      let segStart = scanStart
      let segEnd = scanEnd
      while (segStart < segEnd && dataPath.charCodeAt(segStart) === 32) {
        segStart++
      }
      while (segEnd > segStart && dataPath.charCodeAt(segEnd - 1) === 32) {
        segEnd--
      }
      if (segEnd > segStart) {
        const pathSegment = dataPath.slice(segStart, segEnd)
        currentValue = Helper.readOwn(currentValue, pathSegment)
      }
      scanStart = scanEnd + 1
    }
    return currentValue
  }

  /**
   * Read own property safely.
   * @description Returns property only when owned by base.
   * @param base - Object or string to read
   * @param key - Property name to access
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
   * Normalize value into Error.
   * @description Wraps non-Error values in Error instance.
   * @param value - Value to convert
   * @returns Error instance for value
   */
  static toError(value: unknown): Error {
    return value instanceof Error ? value : new Error(String(value))
  }
}
