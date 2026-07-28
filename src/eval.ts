import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Expression from '@app/expression.ts'
import Helper from '@app/helper.ts'
import Tokenizer from '@app/tokenizer.ts'

/**
 * Expression preparation and evaluation.
 * @description Compiles and runs template expressions.
 */
export default class Eval {
  /**
   * Prepare and evaluate an expression.
   * @description Compiles then runs against the scope.
   * @param expression - Expression source text
   * @param scope - Variable scope data
   * @returns Evaluated expression result
   */
  static evaluate(expression: string, scope: Types.DataRecord): unknown {
    return Eval.run(Eval.prepare(expression), scope)
  }

  /**
   * Precompile an expression string.
   * @description Detects empty, path, or node forms.
   * @param expression - Expression source text
   * @returns Prepared expression form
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
   * Evaluate a prepared expression.
   * @description Resolves empty, path, or node forms.
   * @param prepared - Prepared expression form
   * @param scope - Variable scope data
   * @returns Evaluated expression result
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
   * Validate an expression string.
   * @description Throws when the expression is invalid.
   * @param expression - Expression source text
   */
  static validateExpression(expression: string): void {
    Eval.prepare(expression)
  }

  /**
   * Evaluate a binary expression node.
   * @description Handles logical short-circuit operators.
   * @param node - Binary expression node
   * @param scope - Variable scope data
   * @returns Evaluated binary result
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
   * @description Prefers literals then scope lookup.
   * @param identName - Identifier name to resolve
   * @param scope - Variable scope data
   * @returns Resolved identifier value
   */
  private static evalIdent(identName: string, scope: Types.DataRecord): unknown {
    if (Object.hasOwn(Constant.identLiterals, identName)) {
      return Constant.identLiterals[identName]
    }
    return Object.hasOwn(scope, identName) ? scope[identName] : undefined
  }

  /**
   * Evaluate an expression node.
   * @description Dispatches on node type variant.
   * @param node - Expression node to evaluate
   * @param scope - Variable scope data
   * @returns Evaluated node result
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
   * Evaluate a unary expression.
   * @description Applies logical or numeric negation.
   * @param op - Unary operator symbol
   * @param argValue - Operand value
   * @returns Evaluated unary result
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
