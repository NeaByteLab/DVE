import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'

/**
 * DVE expression tokenizer.
 * @description Splits expression text into typed tokens.
 */
export default class Tokenizer {
  /**
   * Tokenize a DVE expression.
   * @description Converts expression text into token list.
   * @param expressionText - Source expression to tokenize
   * @returns Array of parsed expression tokens
   * @throws SyntaxError on invalid token or literal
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
   * Check for decimal digit.
   * @description Reports whether character is digit zero-nine.
   * @param inputChar - Single character to test
   * @returns True when character is a digit
   */
  private static isDigitChar(inputChar: string): boolean {
    return inputChar >= '0' && inputChar <= '9'
  }

  /**
   * Check for hexadecimal digits.
   * @description Reports whether all characters are hex digits.
   * @param text - String of characters to test
   * @returns True when every character is hexadecimal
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
   * Check for identifier start.
   * @description Reports whether character begins an identifier.
   * @param inputChar - Single character to test
   * @returns True when character starts an identifier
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
   * Check for identifier character.
   * @description Reports whether character continues an identifier.
   * @param inputChar - Single character to test
   * @returns True when character is identifier part
   */
  private static isIdentifierChar(inputChar: string): boolean {
    return Tokenizer.isIdentStart(inputChar) || Tokenizer.isDigitChar(inputChar)
  }

  /**
   * Check for whitespace character.
   * @description Reports whether character is whitespace.
   * @param inputChar - Single character to test
   * @returns True when character is whitespace
   */
  private static isWhitespace(inputChar: string): boolean {
    return inputChar === ' ' || inputChar === '\n' || inputChar === '\t' || inputChar === '\r'
  }

  /**
   * Read an escape sequence.
   * @description Decodes escape starting at backslash position.
   * @param source - Source text containing the escape
   * @param backslashIndex - Index of the leading backslash
   * @returns Decoded value and next scan index
   * @throws SyntaxError on invalid or unterminated escape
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
   * Read a hexadecimal escape.
   * @description Decodes fixed-length hex escape into a character.
   * @param source - Source text containing the escape
   * @param start - Index of the first hex digit
   * @param digitCount - Number of hex digits to read
   * @returns Decoded character and next scan index
   * @throws SyntaxError on invalid hexadecimal escape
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
   * Read a string literal.
   * @description Decodes quoted literal including escape sequences.
   * @param source - Source text containing the literal
   * @param openIndex - Index of the opening quote
   * @returns Decoded string and next scan index
   * @throws SyntaxError on unterminated string literal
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
   * Read a unicode code point.
   * @description Decodes braced unicode escape into a character.
   * @param source - Source text containing the escape
   * @param start - Index after the opening brace
   * @returns Decoded character and next scan index
   * @throws SyntaxError on invalid or out-of-range escape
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
   * Skip consecutive decimal digits.
   * @description Advances index past digit characters.
   * @param source - Source text to scan
   * @param start - Index to begin scanning
   * @returns Index after the last digit
   */
  private static skipDigits(source: string, start: number): number {
    let index = start
    while (index < source.length && Tokenizer.isDigitChar(source[index] ?? '')) {
      index++
    }
    return index
  }
}
