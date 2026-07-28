import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'

/**
 * Shunting-yard expression parser.
 * @description Builds an AST from expression tokens.
 */
export default class Expression {
  /** Current token read position */
  private tokenIndex = 0
  /** Operators seen for depth guarding */
  private operatorCount = 0

  /**
   * Create an expression parser.
   * @description Stores tokens for later parsing.
   * @param tokens - Lexed expression tokens
   */
  constructor(private readonly tokens: Types.ExprToken[]) {}

  /** Assert all tokens were consumed */
  assertEnd(): void {
    if (this.tokenIndex < this.tokens.length) {
      throw new SyntaxError('Unexpected token in DVE expression')
    }
  }

  /**
   * Parse tokens into an expression node.
   * @description Runs shunting-yard over the token stream.
   * @returns Root expression node
   */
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
   * @description Pops operands and pushes a node.
   * @param operands - Operand node stack
   * @param op - Operator to apply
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

  /**
   * Consume the current token.
   * @description Advances the read position by one.
   * @returns Consumed token or undefined
   */
  private consume(): Types.ExprToken | undefined {
    const currentToken = this.tokens[this.tokenIndex]
    this.tokenIndex++
    return currentToken
  }

  /**
   * Drain operators above a precedence.
   * @description Applies stacked operators until threshold.
   * @param operands - Operand node stack
   * @param operators - Operator stack
   * @param minPrecedence - Lowest precedence to drain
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

  /** Consume an expected colon token */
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
   * @description Throws when depth limit is exceeded.
   * @param operators - Operator stack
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

  /**
   * Match a member access dot.
   * @description Consumes a dot or optional-chain dot.
   * @returns True when a dot was matched
   */
  private matchMemberDot(): boolean {
    const token = this.peek()
    if (token?.kind === 'op' && (token.tokenValue === '.' || token.tokenValue === '?.')) {
      this.tokenIndex++
      return true
    }
    return false
  }

  /**
   * Parse trailing member accesses.
   * @description Builds member nodes over a base node.
   * @param base - Base expression node
   * @returns Node with member chain applied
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

  /**
   * Peek the current token.
   * @description Returns token without advancing.
   * @returns Current token or undefined
   */
  private peek(): Types.ExprToken | undefined {
    return this.tokens[this.tokenIndex]
  }

  /**
   * Look up operator precedence.
   * @description Returns negative one for unknown.
   * @param op - Operator symbol
   * @returns Precedence level for operator
   */
  private precedenceOf(op: string): number {
    return Constant.precedenceByOp.get(op) ?? -1
  }

  /**
   * Read a token in operand position.
   * @description Handles unary, paren, and primaries.
   * @param token - Current token
   * @param operands - Operand node stack
   * @param operators - Operator stack
   * @returns True when still expecting operand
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
   * Read a token in operator position.
   * @description Handles close, ternary, and binary.
   * @param token - Current token
   * @param operands - Operand node stack
   * @param operators - Operator stack
   * @returns Next parser position signal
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
