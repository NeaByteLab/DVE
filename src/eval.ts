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
    const trimmedExpression = expression.trim()
    if (!trimmedExpression) {
      return undefined
    }
    if (
      !Object.hasOwn(Constant.identLiterals, trimmedExpression) &&
      Constant.simplePathRegex.test(trimmedExpression)
    ) {
      return Helper.lookup(scope, trimmedExpression)
    }
    const exprParser = new Expression(Tokenizer.tokenize(trimmedExpression))
    const astNode = exprParser.parse()
    exprParser.assertEnd()
    return Eval.evalNode(astNode, scope)
  }

  /**
   * Validate an expression syntactically.
   * @description Parses expression without evaluating any value.
   * @param expression - Expression source to validate
   * @throws SyntaxError on invalid expression syntax
   */
  static validateExpression(expression: string): void {
    const trimmedExpression = expression.trim()
    if (!trimmedExpression) {
      return
    }
    if (
      !Object.hasOwn(Constant.identLiterals, trimmedExpression) &&
      Constant.simplePathRegex.test(trimmedExpression)
    ) {
      return
    }
    const exprParser = new Expression(Tokenizer.tokenize(trimmedExpression))
    exprParser.parse()
    exprParser.assertEnd()
  }

  /**
   * Apply a binary operator.
   * @description Runs the operator handler on operands.
   * @param node - Binary expression node
   * @param left - Evaluated left operand
   * @param right - Evaluated right operand
   * @returns Result of the binary operation
   */
  private static evalBinary(
    node: Types.ExprBinaryNode,
    left: unknown,
    right: unknown
  ): unknown {
    return Constant.binaryOps[node.opSymbol as Exclude<Types.BinaryOp, '&&' | '||' | '??'>](
      left as never,
      right as never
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
   * @description Walks the node tree using an explicit stack.
   * @param rootNode - Root expression node
   * @param scope - Data scope for lookups
   * @returns Evaluated value of root node
   */
  private static evalNode(rootNode: Types.ExprNode, scope: Types.DataRecord): unknown {
    const results: Types.EvalResultMap = new Map()
    const stack: Types.EvalFrame[] = [{ evalNode: rootNode, evalStage: 0 }]
    while (stack.length > 0) {
      const frame = stack[stack.length - 1]!
      const node = frame.evalNode
      if (node.type === 'literal') {
        results.set(node, node.literalValue)
        stack.pop()
        continue
      }
      if (node.type === 'ident') {
        results.set(node, Eval.evalIdent(node.identName, scope))
        stack.pop()
        continue
      }
      if (node.type === 'member') {
        if (frame.evalStage === 0) {
          frame.evalStage = 1
          stack.push({ evalNode: node.objectNode, evalStage: 0 })
          continue
        }
        results.set(node, Helper.readOwn(results.get(node.objectNode), node.propertyName))
        stack.pop()
        continue
      }
      if (node.type === 'unary') {
        if (frame.evalStage === 0) {
          frame.evalStage = 1
          stack.push({ evalNode: node.argNode, evalStage: 0 })
          continue
        }
        results.set(node, Eval.evalUnary(node.opSymbol, results.get(node.argNode)))
        stack.pop()
        continue
      }
      if (node.type === 'binary') {
        Eval.stepBinary(frame, node, results, stack)
        continue
      }
      Eval.stepTernary(frame, node, results, stack)
    }
    return results.get(rootNode)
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

  /**
   * Step a binary node evaluation.
   * @description Handles operands and short-circuit logic stages.
   * @param frame - Current evaluation frame
   * @param node - Binary expression node
   * @param results - Map of node results
   * @param stack - Evaluation frame stack
   */
  private static stepBinary(
    frame: Types.EvalFrame,
    node: Types.ExprBinaryNode,
    results: Types.EvalResultMap,
    stack: Types.EvalFrame[]
  ): void {
    if (frame.evalStage === 0) {
      frame.evalStage = 1
      stack.push({ evalNode: node.leftNode, evalStage: 0 })
      return
    }
    const leftValue = results.get(node.leftNode)
    if (frame.evalStage === 1) {
      if (node.opSymbol === '&&' && !leftValue) {
        results.set(node, leftValue)
        stack.pop()
        return
      }
      if (node.opSymbol === '||' && leftValue) {
        results.set(node, leftValue)
        stack.pop()
        return
      }
      if (node.opSymbol === '??' && leftValue !== null && leftValue !== undefined) {
        results.set(node, leftValue)
        stack.pop()
        return
      }
      frame.evalStage = 2
      stack.push({ evalNode: node.rightNode, evalStage: 0 })
      return
    }
    const rightValue = results.get(node.rightNode)
    if (node.opSymbol === '&&' || node.opSymbol === '||') {
      results.set(node, rightValue)
    } else if (node.opSymbol === '??') {
      results.set(node, leftValue ?? rightValue)
    } else {
      results.set(node, Eval.evalBinary(node, leftValue, rightValue))
    }
    stack.pop()
  }

  /**
   * Step a ternary node evaluation.
   * @description Evaluates test then chosen branch stages.
   * @param frame - Current evaluation frame
   * @param node - Ternary expression node
   * @param results - Map of node results
   * @param stack - Evaluation frame stack
   */
  private static stepTernary(
    frame: Types.EvalFrame,
    node: Types.TernaryNode,
    results: Types.EvalResultMap,
    stack: Types.EvalFrame[]
  ): void {
    if (frame.evalStage === 0) {
      frame.evalStage = 1
      stack.push({ evalNode: node.testNode, evalStage: 0 })
      return
    }
    if (frame.evalStage === 1) {
      frame.evalStage = 2
      stack.push({
        evalNode: results.get(node.testNode) ? node.thenNode : node.elseNode,
        evalStage: 0
      })
      return
    }
    const chosen = results.get(node.testNode) ? node.thenNode : node.elseNode
    results.set(node, results.get(chosen))
    stack.pop()
  }
}
