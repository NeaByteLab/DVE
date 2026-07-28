import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Expression from '@app/expression.ts'
import Helper from '@app/helper.ts'
import Tokenizer from '@app/tokenizer.ts'

/**
 * DVE expression evaluator.
 * @description Evaluates parsed expressions against scope data.
 */
export default class Eval {
  /**
   * Evaluate an expression against scope.
   * @description Parses then evaluates the expression text.
   * @param expression - Expression source to evaluate
   * @param scope - Data scope for lookups
   * @returns Evaluated expression result value
   * @throws SyntaxError on invalid expression syntax
   */
  static evaluate(expression: string, scope: Types.DataRecord): unknown {
    return Eval.run(Eval.prepare(expression), scope)
  }

  /**
   * Prepare an expression for rendering.
   * @description Resolves path or parses node once.
   * @param expression - Expression source to prepare
   * @returns Prepared path or parsed node form
   * @throws SyntaxError on invalid expression syntax
   */
  static prepare(expression: string): Types.PreparedExpr {
    const trimmedExpression = expression.trim()
    if (!trimmedExpression) {
      return { kind: 'empty' }
    }
    if (
      !Object.hasOwn(Constant.identLiterals, trimmedExpression) &&
      Constant.simplePathRegex.test(trimmedExpression)
    ) {
      return { kind: 'path', pathSegs: trimmedExpression.split('.') }
    }
    const exprParser = new Expression(Tokenizer.tokenize(trimmedExpression))
    const astNode = exprParser.parse()
    exprParser.assertEnd()
    return { kind: 'node', exprNode: astNode }
  }

  /**
   * Run a prepared expression.
   * @description Looks up path or evaluates node tree.
   * @param prepared - Prepared expression form
   * @param scope - Data scope for lookups
   * @returns Evaluated expression result value
   */
  static run(prepared: Types.PreparedExpr, scope: Types.DataRecord): unknown {
    if (prepared.kind === 'empty') {
      return undefined
    }
    if (prepared.kind === 'path') {
      const segs = prepared.pathSegs
      let value: unknown = Helper.readOwn(scope, segs[0]!)
      for (let index = 1; index < segs.length; index++) {
        value = Helper.readOwn(value, segs[index]!)
      }
      return value
    }
    return Eval.evalNode(prepared.exprNode, scope)
  }

  /**
   * Validate an expression syntactically.
   * @description Parses expression without evaluating any value.
   * @param expression - Expression source to validate
   * @throws SyntaxError on invalid expression syntax
   */
  static validateExpression(expression: string): void {
    Eval.prepare(expression)
  }

  /**
   * Apply a binary operator.
   * @description Evaluates operands with short-circuit logic.
   * @param node - Binary expression node
   * @param scope - Data scope for lookups
   * @returns Result of the binary operation
   */
  private static evalBinary(node: Types.ExprBinaryNode, scope: Types.DataRecord): unknown {
    const leftValue = Eval.evalNode(node.leftNode, scope)
    if (node.opSymbol === '&&') {
      return leftValue ? Eval.evalNode(node.rightNode, scope) : leftValue
    }
    if (node.opSymbol === '||') {
      return leftValue ? leftValue : Eval.evalNode(node.rightNode, scope)
    }
    if (node.opSymbol === '??') {
      return leftValue !== null && leftValue !== undefined
        ? leftValue
        : Eval.evalNode(node.rightNode, scope)
    }
    return Constant.binaryOps[node.opSymbol as Exclude<Types.BinaryOp, '&&' | '||' | '??'>](
      leftValue as never,
      Eval.evalNode(node.rightNode, scope) as never
    )
  }

  /**
   * Resolve an identifier value.
   * @description Returns literal or scope property value.
   * @param identName - Identifier name to resolve
   * @param scope - Data scope for lookups
   * @returns Resolved identifier value
   */
  private static evalIdent(identName: string, scope: Types.DataRecord): unknown {
    if (Object.hasOwn(Constant.identLiterals, identName)) {
      return Constant.identLiterals[identName]
    }
    return Object.hasOwn(scope, identName) ? scope[identName] : undefined
  }

  /**
   * Evaluate an expression node tree.
   * @description Walks the node tree by direct recursion.
   * @param node - Expression node to evaluate
   * @param scope - Data scope for lookups
   * @returns Evaluated value of the node
   */
  private static evalNode(node: Types.ExprNode, scope: Types.DataRecord): unknown {
    if (node.type === 'ident') {
      return Eval.evalIdent(node.identName, scope)
    }
    if (node.type === 'member') {
      return Helper.readOwn(Eval.evalNode(node.objectNode, scope), node.propertyName)
    }
    if (node.type === 'literal') {
      return node.literalValue
    }
    if (node.type === 'unary') {
      return Eval.evalUnary(node.opSymbol, Eval.evalNode(node.argNode, scope))
    }
    if (node.type === 'ternary') {
      return Eval.evalNode(node.testNode, scope)
        ? Eval.evalNode(node.thenNode, scope)
        : Eval.evalNode(node.elseNode, scope)
    }
    return Eval.evalBinary(node, scope)
  }

  /**
   * Apply a unary operator.
   * @description Computes negation, numeric, or boolean result.
   * @param op - Unary operator symbol
   * @param argValue - Evaluated operand value
   * @returns Result of the unary operation
   */
  private static evalUnary(op: Types.UnaryOp, argValue: unknown): unknown {
    switch (op) {
      case '!':
        return !argValue
      case '+':
        return Number(argValue)
      case '-':
        return -Number(argValue)
    }
  }
}
