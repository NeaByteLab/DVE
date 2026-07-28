import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'

/**
 * Expression lexer producing tokens.
 * @description Scans source into typed expression tokens.
 */
export default class Tokenizer {
  /**
   * Tokenize an expression string.
   * @description Scans operators, numbers, strings, idents.
   * @param expressionText - Expression source text
   * @returns Ordered list of expression tokens
   */
  static tokenize(expressionText: string): Types.ExprToken[] {
    const exprTokens: Types.ExprToken[] = []
    let cursorIndex = 0
    while (cursorIndex < expressionText.length) {
      const currentChar = expressionText[cursorIndex] ?? ''
      if (Tokenizer.isWhitespace(currentChar)) {
        cursorIndex++
        continue
      }
      const opBucket = Constant.operatorsByFirstChar.get(currentChar)
      if (opBucket) {
        let matchedOp: Types.TokenOp | undefined
        for (let opIndex = 0; opIndex < opBucket.length; opIndex++) {
          if (expressionText.startsWith(opBucket[opIndex]!, cursorIndex)) {
            matchedOp = opBucket[opIndex]
            break
          }
        }
        if (matchedOp) {
          exprTokens.push({ kind: 'op', tokenValue: matchedOp })
          cursorIndex += matchedOp.length
          continue
        }
      }
      if (currentChar === "'" || currentChar === '"') {
        const [stringValue, nextIndex] = Tokenizer.readString(expressionText, cursorIndex)
        exprTokens.push({ kind: 'string', tokenValue: stringValue })
        cursorIndex = nextIndex
        continue
      }
      if (Tokenizer.isDigitChar(currentChar)) {
        let endIndex = Tokenizer.skipDigits(expressionText, cursorIndex)
        if (expressionText[endIndex] === '.') {
          endIndex = Tokenizer.skipDigits(expressionText, endIndex + 1)
        }
        const expChar = expressionText[endIndex]
        if (expChar === 'e' || expChar === 'E') {
          let expEnd = endIndex + 1
          const signChar = expressionText[expEnd]
          if (signChar === '+' || signChar === '-') {
            expEnd++
          }
          if (!Tokenizer.isDigitChar(expressionText[expEnd] ?? '')) {
            throw new SyntaxError(
              `Invalid numeric exponent in DVE expression near ${
                expressionText.slice(cursorIndex, expEnd + 1)
              }`
            )
          }
          endIndex = Tokenizer.skipDigits(expressionText, expEnd)
        }
        const numberText = expressionText.slice(cursorIndex, endIndex)
        const numberValue = Number(numberText)
        if (!Number.isFinite(numberValue)) {
          throw new SyntaxError(`Invalid numeric literal "${numberText}" in DVE expression`)
        }
        exprTokens.push({ kind: 'number', tokenValue: numberValue })
        cursorIndex = endIndex
        continue
      }
      if (Tokenizer.isIdentStart(currentChar)) {
        let endIndex = cursorIndex + 1
        while (
          endIndex < expressionText.length &&
          Tokenizer.isIdentifierChar(expressionText[endIndex] ?? '')
        ) {
          endIndex++
        }
        const identifierName = expressionText.slice(cursorIndex, endIndex)
        exprTokens.push({ kind: 'ident', tokenValue: identifierName })
        cursorIndex = endIndex
        continue
      }
      throw new SyntaxError(
        `Invalid DVE expression token near ${expressionText.slice(cursorIndex, cursorIndex + 10)}`
      )
    }
    return exprTokens
  }

  /**
   * Test for a decimal digit.
   * @description Checks character in zero to nine.
   * @param inputChar - Character to test
   * @returns True when character is a digit
   */
  private static isDigitChar(inputChar: string): boolean {
    return inputChar >= '0' && inputChar <= '9'
  }

  /**
   * Test a string for hex digits.
   * @description Returns false on any non-hex character.
   * @param text - Text to validate
   * @returns True when all characters are hex
   */
  private static isHexDigits(text: string): boolean {
    for (let index = 0; index < text.length; index++) {
      const char = text[index] ?? ''
      const isHex = (char >= '0' && char <= '9') ||
        (char >= 'a' && char <= 'f') ||
        (char >= 'A' && char <= 'F')
      if (!isHex) {
        return false
      }
    }
    return true
  }

  /**
   * Test for identifier start character.
   * @description Allows letters, underscore, dollar, at.
   * @param inputChar - Character to test
   * @returns True when valid identifier start
   */
  private static isIdentStart(inputChar: string): boolean {
    return (
      (inputChar >= 'a' && inputChar <= 'z') ||
      (inputChar >= 'A' && inputChar <= 'Z') ||
      inputChar === '_' ||
      inputChar === '$' ||
      inputChar === '@'
    )
  }

  /**
   * Test for identifier body character.
   * @description Allows identifier start or a digit.
   * @param inputChar - Character to test
   * @returns True when valid identifier character
   */
  private static isIdentifierChar(inputChar: string): boolean {
    return Tokenizer.isIdentStart(inputChar) || Tokenizer.isDigitChar(inputChar)
  }

  /**
   * Test for a whitespace character.
   * @description Matches space, newline, tab, return.
   * @param inputChar - Character to test
   * @returns True when character is whitespace
   */
  private static isWhitespace(inputChar: string): boolean {
    return inputChar === ' ' || inputChar === '\n' || inputChar === '\t' || inputChar === '\r'
  }

  /**
   * Read a backslash escape sequence.
   * @description Decodes simple, hex, and unicode escapes.
   * @param source - Source string
   * @param backslashIndex - Index of the backslash
   * @returns Decoded value with next index
   */
  private static readEscape(source: string, backslashIndex: number): Types.ScanResult {
    const code = source[backslashIndex + 1]
    if (code === undefined) {
      throw new SyntaxError('Unterminated escape sequence in DVE expression')
    }
    const single = Constant.escapeSequences[code]
    if (single !== undefined) {
      return [single, backslashIndex + 2]
    }
    if (code === 'x') {
      return Tokenizer.readHexEscape(source, backslashIndex + 2, 2)
    }
    if (code === 'u') {
      if (source[backslashIndex + 2] === '{') {
        return Tokenizer.readUnicodeCodePoint(source, backslashIndex + 3)
      }
      return Tokenizer.readHexEscape(source, backslashIndex + 2, 4)
    }
    throw new SyntaxError(`Invalid escape sequence "\\${code}" in DVE expression`)
  }

  /**
   * Read fixed-length hex escape.
   * @description Parses exact digit count as code point.
   * @param source - Source string
   * @param start - Index of first hex digit
   * @param digitCount - Number of hex digits
   * @returns Decoded character with next index
   */
  private static readHexEscape(
    source: string,
    start: number,
    digitCount: number
  ): Types.ScanResult {
    const hexDigits = source.slice(start, start + digitCount)
    if (hexDigits.length !== digitCount || !Tokenizer.isHexDigits(hexDigits)) {
      throw new SyntaxError(`Invalid hexadecimal escape sequence in DVE expression`)
    }
    return [String.fromCodePoint(parseInt(hexDigits, 16)), start + digitCount]
  }

  /**
   * Read a quoted string literal.
   * @description Decodes escapes until closing quote.
   * @param source - Source string
   * @param openIndex - Index of opening quote
   * @returns Decoded string with next index
   */
  private static readString(source: string, openIndex: number): Types.ScanResult {
    const quoteChar = source[openIndex]
    let cursor = openIndex + 1
    let value = ''
    while (cursor < source.length) {
      const char = source[cursor] ?? ''
      if (char === '\\') {
        const [decoded, nextCursor] = Tokenizer.readEscape(source, cursor)
        value += decoded
        cursor = nextCursor
        continue
      }
      if (char === quoteChar) {
        return [value, cursor + 1]
      }
      value += char
      cursor++
    }
    throw new SyntaxError('Unterminated string literal in DVE expression')
  }

  /**
   * Read a braced unicode code point.
   * @description Parses hex until the closing brace.
   * @param source - Source string
   * @param start - Index after opening brace
   * @returns Decoded character with next index
   */
  private static readUnicodeCodePoint(source: string, start: number): Types.ScanResult {
    const closeIndex = source.indexOf('}', start)
    if (closeIndex === -1) {
      throw new SyntaxError('Unterminated unicode escape sequence in DVE expression')
    }
    const hexDigits = source.slice(start, closeIndex)
    if (hexDigits.length === 0 || !Tokenizer.isHexDigits(hexDigits)) {
      throw new SyntaxError('Invalid unicode escape sequence in DVE expression')
    }
    const codePoint = parseInt(hexDigits, 16)
    if (codePoint > 0x10ffff) {
      throw new SyntaxError('Unicode code point out of range in DVE expression')
    }
    return [String.fromCodePoint(codePoint), closeIndex + 1]
  }

  /**
   * Skip consecutive digit characters.
   * @description Returns index past the digit run.
   * @param source - Source string
   * @param start - Index to begin scanning
   * @returns Index after last digit
   */
  private static skipDigits(source: string, start: number): number {
    let index = start
    while (index < source.length && Tokenizer.isDigitChar(source[index] ?? '')) {
      index++
    }
    return index
  }
}
