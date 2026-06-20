import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'

/**
 * DVE expression parser.
 * @description Builds expression tree from token list.
 */
export default class Expression {
  /** Current token scan index */
  private tokenIndex = 0
  /** Operators consumed so far */
  private operatorCount = 0

  /**
   * Create an expression parser.
   * @description Stores tokens for later parsing.
   * @param tokens - Expression tokens to parse
   */
  constructor(private readonly tokens: Types.ExprToken[]) {}

  /** Assert all tokens consumed */
  assertEnd(): void {
    if (this.tokenIndex < this.tokens.length) {
      throw new SyntaxError('Unexpected token in DVE expression')
    }
  }

  /** Parse an expression tree */
  parse(): Types.ExprNode {
    const operands: Types.ExprNode[] = []
    const operators: Types.ParseOp[] = []
    let expectOperand = true
    while (this.tokenIndex < this.tokens.length) {
      const token = this.peek()!
      if (expectOperand) {
        expectOperand = this.readOperandPosition(token, operands, operators)
        continue
      }
      const closed = this.readOperatorPosition(token, operands, operators)
      if (closed === 'stop') {
        break
      }
      expectOperand = closed === 'operator'
    }
    if (expectOperand) {
      throw new SyntaxError('Unexpected end of DVE expression')
    }
    this.drainTo(operands, operators, 0)
    if (operators.length > 0) {
      throw new SyntaxError(`Expected ')' in DVE expression`)
    }
    return operands[operands.length - 1]!
  }

  /**
   * Apply an operator to operands.
   * @description Pops operands and pushes combined node.
   * @param operands - Operand node stack
   * @param op - Operator descriptor to apply
   */
  private apply(operands: Types.ExprNode[], op: Types.ParseOp): void {
    if (op.opKind === 'unary') {
      const arg = operands.pop()!
      operands.push({ type: 'unary', opSymbol: op.opValue as Types.UnaryOp, argNode: arg })
      return
    }
    if (op.opKind === 'ternary') {
      const alternate = operands.pop()!
      const consequent = operands.pop()!
      const test = operands.pop()!
      operands.push({ type: 'ternary', testNode: test, thenNode: consequent, elseNode: alternate })
      return
    }
    const right = operands.pop()!
    const left = operands.pop()!
    operands.push({
      type: 'binary',
      opSymbol: op.opValue as Types.BinaryOp,
      leftNode: left,
      rightNode: right
    })
  }

  /** Consume the current token */
  private consume(): Types.ExprToken | undefined {
    const currentToken = this.tokens[this.tokenIndex]
    this.tokenIndex++
    return currentToken
  }

  /**
   * Drain operators above precedence.
   * @description Applies stacked operators meeting precedence threshold.
   * @param operands - Operand node stack
   * @param operators - Operator descriptor stack
   * @param minPrecedence - Lowest precedence to apply
   */
  private drainTo(
    operands: Types.ExprNode[],
    operators: Types.ParseOp[],
    minPrecedence: number
  ): void {
    while (operators.length > 0) {
      const top = operators[operators.length - 1]!
      if (top.opKind === 'paren' || top.opLevel < minPrecedence) {
        break
      }
      operators.pop()
      this.apply(operands, top)
    }
  }

  /** Expect and consume a colon */
  private expectColon(): void {
    const token = this.peek()
    if (token?.kind === 'op' && token.tokenValue === ':') {
      this.tokenIndex++
      return
    }
    throw new SyntaxError(`Expected ':' in DVE expression`)
  }

  /**
   * Guard against excessive nesting.
   * @description Throws when nesting depth exceeds limit.
   * @param operators - Operator descriptor stack
   * @throws SyntaxError when nesting depth exceeded
   */
  private guardDepth(operators: Types.ParseOp[]): void {
    this.operatorCount++
    if (
      operators.length > Constant.maxExpressionDepth ||
      this.operatorCount > Constant.maxExpressionDepth
    ) {
      throw new SyntaxError(
        `DVE expression nesting exceeded ${Constant.maxExpressionDepth} levels`
      )
    }
  }

  /** Match a member access dot */
  private matchMemberDot(): boolean {
    const token = this.peek()
    if (token?.kind === 'op' && (token.tokenValue === '.' || token.tokenValue === '?.')) {
      this.tokenIndex++
      return true
    }
    return false
  }

  /**
   * Parse member access chain.
   * @description Wraps base in member access nodes.
   * @param base - Base expression node
   * @returns Expression node with member access
   * @throws SyntaxError on missing member identifier
   */
  private parseMember(base: Types.ExprNode): Types.ExprNode {
    let exprNode = base
    while (this.matchMemberDot()) {
      const propToken = this.consume()
      if (!propToken || propToken.kind !== 'ident') {
        throw new SyntaxError('Expected identifier after member access in DVE expression')
      }
      exprNode = { type: 'member', objectNode: exprNode, propertyName: propToken.tokenValue }
    }
    return exprNode
  }

  /** Peek the current token */
  private peek(): Types.ExprToken | undefined {
    return this.tokens[this.tokenIndex]
  }

  /**
   * Find operator precedence level.
   * @description Returns precedence tier for binary operator.
   * @param op - Operator symbol to look up
   * @returns Precedence level or negative one
   */
  private precedenceOf(op: string): number {
    for (let level = 0; level < Constant.binaryPrecedence.length; level++) {
      if (Constant.binaryPrecedence[level]!.includes(op as Types.BinaryOp)) {
        return level + 1
      }
    }
    return -1
  }

  /**
   * Read token in operand position.
   * @description Handles unary, paren, and primary operands.
   * @param token - Current token to read
   * @param operands - Operand node stack
   * @param operators - Operator descriptor stack
   * @returns True when still expecting operand
   * @throws SyntaxError on invalid primary token
   */
  private readOperandPosition(
    token: Types.ExprToken,
    operands: Types.ExprNode[],
    operators: Types.ParseOp[]
  ): boolean {
    if (token.kind === 'op' && Constant.unaryOps.includes(token.tokenValue as Types.UnaryOp)) {
      this.tokenIndex++
      operators.push({
        opKind: 'unary',
        opValue: token.tokenValue,
        opLevel: Number.MAX_SAFE_INTEGER
      })
      this.guardDepth(operators)
      return true
    }
    if (token.kind === 'op' && token.tokenValue === '(') {
      this.tokenIndex++
      operators.push({ opKind: 'paren', opValue: '(', opLevel: 0 })
      this.guardDepth(operators)
      return true
    }
    const primary = this.consume()
    if (!primary) {
      throw new SyntaxError('Unexpected end of DVE expression')
    }
    if (primary.kind === 'number' || primary.kind === 'string') {
      operands.push(this.parseMember({ type: 'literal', literalValue: primary.tokenValue }))
      return false
    }
    if (primary.kind === 'ident') {
      operands.push(this.parseMember({ type: 'ident', identName: primary.tokenValue }))
      return false
    }
    throw new SyntaxError('Invalid primary in DVE expression')
  }

  /**
   * Read token in operator position.
   * @description Handles paren, ternary, and binary operators.
   * @param token - Current token to read
   * @param operands - Operand node stack
   * @param operators - Operator descriptor stack
   * @returns Next parser position state
   */
  private readOperatorPosition(
    token: Types.ExprToken,
    operands: Types.ExprNode[],
    operators: Types.ParseOp[]
  ): 'operator' | 'operand' | 'stop' {
    if (token.kind !== 'op') {
      return 'stop'
    }
    if (token.tokenValue === ')') {
      this.drainTo(operands, operators, 1)
      const top = operators.pop()
      if (!top || top.opKind !== 'paren') {
        return 'stop'
      }
      this.tokenIndex++
      operands.push(this.parseMember(operands.pop()!))
      return 'operand'
    }
    if (token.tokenValue === '?') {
      this.tokenIndex++
      this.drainTo(operands, operators, 1)
      const consequent = this.parse()
      this.expectColon()
      const alternate = this.parse()
      const test = operands.pop()!
      operands.push({ type: 'ternary', testNode: test, thenNode: consequent, elseNode: alternate })
      return 'operand'
    }
    const precedence = this.precedenceOf(token.tokenValue)
    if (precedence < 0) {
      return 'stop'
    }
    this.tokenIndex++
    this.drainTo(operands, operators, precedence)
    operators.push({ opKind: 'binary', opValue: token.tokenValue, opLevel: precedence })
    this.guardDepth(operators)
    return 'operator'
  }
}
