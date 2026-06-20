import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Eval from '@app/eval.ts'
import Helper from '@app/helper.ts'
import Parser from '@app/parser.ts'

/**
 * DVE template renderer.
 * @description Renders and validates AST against data.
 */
export default class View {
  /**
   * Render AST into output stream.
   * @description Yields rendered chunks for the nodes.
   * @param ast - Abstract syntax tree nodes
   * @param data - Root data scope
   * @param limits - Render limit settings
   * @returns Generator yielding rendered chunks
   */
  static *render(
    ast: readonly Types.AstNode[],
    data: Types.DataRecord,
    limits: Types.RenderLimits
  ): Types.RenderStream {
    const budget: Types.RenderBudget = { iterationCount: 0, outputLength: 0 }
    yield* View.renderNodes(ast, {
      scopeData: data,
      renderDepth: 0,
      renderBudget: budget,
      slotMap: null
    }, limits)
  }

  /**
   * Validate AST nodes statically.
   * @description Collects expression and include problems.
   * @param ast - Abstract syntax tree nodes
   * @param limits - Render limit settings
   * @returns List of validation problem messages
   */
  static validate(ast: readonly Types.AstNode[], limits: Types.RenderLimits): string[] {
    const problems: string[] = []
    View.checkNodes(ast, 0, problems, limits)
    return problems
  }

  /**
   * Validate a single expression.
   * @description Records parse error message on failure.
   * @param expression - Expression source to validate
   * @param problems - Problem message collector
   */
  private static checkExpression(expression: string, problems: string[]): void {
    try {
      Eval.validateExpression(expression)
    } catch (expressionError) {
      problems.push(Helper.toError(expressionError).message)
    }
  }

  /**
   * Validate an extend node.
   * @description Checks blocks match layout slot names.
   * @param node - Extend node to check
   * @param depth - Current include depth
   * @param problems - Problem message collector
   * @param limits - Render limit settings
   */
  private static checkExtend(
    node: Types.AstExtendNode,
    depth: number,
    problems: string[],
    limits: Types.RenderLimits
  ): void {
    const layoutAst = View.safeResolve(node.templatePath, depth, problems, limits)
    const available = View.collectSlotNames(layoutAst, depth, new Set<string>(), limits)
    for (const child of node.childNodes) {
      if (child.type === 'block' && !available.has(child.nodeName)) {
        problems.push(
          `Block "${child.nodeName}" has no matching slot in layout "${node.templatePath}"`
        )
      }
    }
    View.checkNodes(node.childNodes, depth, problems, limits)
    View.checkNodes(layoutAst, depth + 1, problems, limits)
  }

  /**
   * Validate a list of nodes.
   * @description Recursively checks each node for problems.
   * @param nodes - Nodes to validate
   * @param depth - Current include depth
   * @param problems - Problem message collector
   * @param limits - Render limit settings
   */
  private static checkNodes(
    nodes: readonly Types.AstNode[],
    depth: number,
    problems: string[],
    limits: Types.RenderLimits
  ): void {
    if (depth >= Constant.maxIncludeDepth) {
      return
    }
    for (const node of nodes) {
      switch (node.type) {
        case 'var':
          View.checkExpression(node.dataPath, problems)
          break
        case 'extend':
          View.checkExtend(node, depth, problems, limits)
          break
        case 'include':
          View.checkNodes(
            View.safeResolve(node.templatePath, depth, problems, limits),
            depth + 1,
            problems,
            limits
          )
          break
        case 'if':
          for (const branch of node.ifBranches) {
            View.checkExpression(branch.testExpr, problems)
            View.checkNodes(branch.childNodes, depth, problems, limits)
          }
          View.checkNodes(node.elseBranch, depth, problems, limits)
          break
        case 'each':
          View.checkExpression(node.dataPath, problems)
          View.checkNodes(node.childNodes, depth, problems, limits)
          View.checkNodes(node.elseBranch, depth, problems, limits)
          break
        case 'slot':
        case 'block':
          View.checkNodes(node.childNodes, depth, problems, limits)
          break
        default:
          break
      }
    }
  }

  /**
   * Collect slot names from AST.
   * @description Gathers slot names across nested layouts.
   * @param ast - Abstract syntax tree nodes
   * @param depth - Current include depth
   * @param seenPaths - Visited layout path set
   * @param limits - Render limit settings
   * @returns Set of discovered slot names
   */
  private static collectSlotNames(
    ast: readonly Types.AstNode[],
    depth: number,
    seenPaths: Types.SlotNameSet,
    limits: Types.RenderLimits
  ): Types.SlotNameSet {
    const names: Types.SlotNameSet = new Set()
    const visit = (nodes: readonly Types.AstNode[], currentDepth: number): void => {
      for (const node of nodes) {
        switch (node.type) {
          case 'slot':
            names.add(node.nodeName)
            visit(node.childNodes, currentDepth)
            break
          case 'block':
            visit(node.childNodes, currentDepth)
            break
          case 'each':
            visit(node.childNodes, currentDepth)
            visit(node.elseBranch, currentDepth)
            break
          case 'if':
            for (const branch of node.ifBranches) {
              visit(branch.childNodes, currentDepth)
            }
            visit(node.elseBranch, currentDepth)
            break
          case 'extend':
            visit(node.childNodes, currentDepth)
            if (!seenPaths.has(node.templatePath) && currentDepth < Constant.maxIncludeDepth) {
              seenPaths.add(node.templatePath)
              const nestedAst = View.resolveAst(node.templatePath, currentDepth, 'extend', limits)
              for (
                const nestedName of View.collectSlotNames(
                  nestedAst,
                  currentDepth + 1,
                  seenPaths,
                  limits
                )
              ) {
                names.add(nestedName)
              }
            }
            break
          default:
            break
        }
      }
    }
    visit(ast, depth + 1)
    return names
  }

  /**
   * Remove a filled slot entry.
   * @description Returns slot map without named slot.
   * @param slots - Current slot map or null
   * @param name - Slot name to remove
   * @returns Reduced slot map or null
   */
  private static consumeSlot(slots: Types.SlotMap | null, name: string): Types.SlotMap | null {
    if (!slots || !slots.has(name)) {
      return slots
    }
    const remaining: Types.SlotDraftMap = new Map()
    for (const [slotName, nodes] of slots) {
      if (slotName !== name) {
        remaining.set(slotName, nodes)
      }
    }
    return remaining.size === 0 ? null : remaining
  }

  /**
   * Measure and budget a chunk.
   * @description Tracks output length against the limit.
   * @param budget - Render budget counters
   * @param chunk - Output chunk to measure
   * @param maxOutputSize - Maximum output length allowed
   * @returns The unchanged output chunk
   * @throws RangeError when output exceeds maximum size
   */
  private static measure(
    budget: Types.RenderBudget,
    chunk: string,
    maxOutputSize: number
  ): string {
    budget.outputLength += chunk.length
    if (budget.outputLength > maxOutputSize) {
      throw new RangeError(`Template render exceeded ${maxOutputSize} output characters`)
    }
    return chunk
  }

  /**
   * Render an each loop node.
   * @description Iterates array yielding child node output.
   * @param node - Each node to render
   * @param context - Current render context
   * @param limits - Render limit settings
   * @returns Generator yielding rendered chunks
   * @throws RangeError when iteration limits exceeded
   */
  private static *renderEach(
    node: Types.AstEachNode,
    context: Types.RenderContext,
    limits: Types.RenderLimits
  ): Types.RenderStream {
    const lookupValue = Eval.evaluate(node.dataPath, context.scopeData)
    if (!Array.isArray(lookupValue) || lookupValue.length === 0) {
      yield* View.renderNodes(node.elseBranch, context, limits)
      return
    }
    if (lookupValue.length > limits.maxIterations) {
      throw new RangeError(
        `Template #each exceeded ${limits.maxIterations} iterations (got ${lookupValue.length})`
      )
    }
    const length = lookupValue.length
    context.renderBudget.iterationCount += length
    if (context.renderBudget.iterationCount > limits.maxRenderIterations) {
      throw new RangeError(
        `Template render exceeded ${limits.maxRenderIterations} total iterations`
      )
    }
    for (let index = 0; index < length; index++) {
      const scopeData: Types.DataRecord = {
        ...context.scopeData,
        [node.itemAlias]: lookupValue[index],
        '@index': index,
        '@first': index === 0,
        '@last': index === length - 1,
        '@length': length
      }
      yield* View.renderNodes(node.childNodes, { ...context, scopeData: scopeData }, limits)
    }
  }

  /**
   * Render an extend layout node.
   * @description Fills layout slots from block children.
   * @param node - Extend node to render
   * @param context - Current render context
   * @param limits - Render limit settings
   * @returns Generator yielding rendered chunks
   * @throws ReferenceError when block has no slot
   */
  private static *renderExtend(
    node: Types.AstExtendNode,
    context: Types.RenderContext,
    limits: Types.RenderLimits
  ): Types.RenderStream {
    const layoutAst = View.resolveAst(node.templatePath, context.renderDepth, 'extend', limits)
    const available = View.collectSlotNames(
      layoutAst,
      context.renderDepth,
      new Set<string>(),
      limits
    )
    const slots: Types.SlotDraftMap = new Map()
    if (context.slotMap) {
      for (const [name, nodes] of context.slotMap) {
        slots.set(name, nodes)
      }
    }
    for (const child of node.childNodes) {
      if (child.type === 'block') {
        if (!available.has(child.nodeName)) {
          throw new ReferenceError(
            `Block "${child.nodeName}" has no matching slot in layout "${node.templatePath}"`
          )
        }
        slots.set(child.nodeName, child.childNodes)
      }
    }
    yield* View.renderNodes(layoutAst, {
      ...context,
      renderDepth: context.renderDepth + 1,
      slotMap: slots
    }, limits)
  }

  /**
   * Render an included template.
   * @description Resolves and renders the included AST.
   * @param templatePath - Include path to resolve
   * @param context - Current render context
   * @param limits - Render limit settings
   * @returns Generator yielding rendered chunks
   */
  private static *renderInclude(
    templatePath: string,
    context: Types.RenderContext,
    limits: Types.RenderLimits
  ): Types.RenderStream {
    const includeAst = View.resolveAst(templatePath, context.renderDepth, 'include', limits)
    yield* View.renderNodes(
      includeAst,
      { ...context, renderDepth: context.renderDepth + 1, slotMap: null },
      limits
    )
  }

  /**
   * Render a single AST node.
   * @description Dispatches node by its type.
   * @param node - Node to render
   * @param context - Current render context
   * @param limits - Render limit settings
   * @returns Generator yielding rendered chunks
   */
  private static *renderNode(
    node: Types.AstNode,
    context: Types.RenderContext,
    limits: Types.RenderLimits
  ): Types.RenderStream {
    if (node.type === 'text') {
      yield View.measure(context.renderBudget, node.textValue, limits.maxOutputSize)
      return
    }
    if (node.type === 'var') {
      const lookupValue = Eval.evaluate(node.dataPath, context.scopeData)
      const stringValue = lookupValue === null || lookupValue === undefined
        ? ''
        : String(lookupValue)
      yield View.measure(
        context.renderBudget,
        node.rawFlag ? stringValue : Helper.escape(stringValue),
        limits.maxOutputSize
      )
      return
    }
    if (node.type === 'include') {
      yield* View.renderInclude(node.templatePath, context, limits)
      return
    }
    if (node.type === 'if') {
      for (const branch of node.ifBranches) {
        if (Eval.evaluate(branch.testExpr, context.scopeData)) {
          yield* View.renderNodes(branch.childNodes, context, limits)
          return
        }
      }
      yield* View.renderNodes(node.elseBranch, context, limits)
      return
    }
    if (node.type === 'each') {
      yield* View.renderEach(node, context, limits)
      return
    }
    if (node.type === 'extend') {
      yield* View.renderExtend(node, context, limits)
      return
    }
    if (node.type === 'slot') {
      const filled = context.slotMap?.get(node.nodeName)
      if (filled === undefined) {
        yield* View.renderNodes(node.childNodes, context, limits)
        return
      }
      yield* View.renderNodes(
        filled,
        { ...context, slotMap: View.consumeSlot(context.slotMap, node.nodeName) },
        limits
      )
      return
    }
    if (node.type === 'block') {
      yield* View.renderNodes(node.childNodes, context, limits)
    }
  }

  /**
   * Render a list of nodes.
   * @description Yields output for each child node.
   * @param ast - Nodes to render
   * @param context - Current render context
   * @param limits - Render limit settings
   * @returns Generator yielding rendered chunks
   */
  private static *renderNodes(
    ast: readonly Types.AstNode[],
    context: Types.RenderContext,
    limits: Types.RenderLimits
  ): Types.RenderStream {
    for (const node of ast) {
      yield* View.renderNode(node, context, limits)
    }
  }

  /**
   * Resolve a template path to AST.
   * @description Parses resolved include or extend source.
   * @param templatePath - Template path to resolve
   * @param depth - Current include depth
   * @param label - Resolver label for errors
   * @param limits - Render limit settings
   * @returns Parsed abstract syntax tree nodes
   * @throws RangeError when include depth exceeded
   * @throws ReferenceError when no resolver configured
   */
  private static resolveAst(
    templatePath: string,
    depth: number,
    label: string,
    limits: Types.RenderLimits
  ): readonly Types.AstNode[] {
    if (depth >= Constant.maxIncludeDepth) {
      throw new RangeError(
        `Template ${label} depth exceeded ${Constant.maxIncludeDepth} for "${templatePath}"`
      )
    }
    if (!limits.resolveInclude) {
      throw new ReferenceError(`No include resolver configured to resolve "${templatePath}"`)
    }
    return Parser.parse(limits.resolveInclude(templatePath), limits.maxTemplateSize)
  }

  /**
   * Resolve a template path safely.
   * @description Records resolve errors and returns empty.
   * @param templatePath - Template path to resolve
   * @param depth - Current include depth
   * @param problems - Problem message collector
   * @param limits - Render limit settings
   * @returns Parsed nodes or empty array
   */
  private static safeResolve(
    templatePath: string,
    depth: number,
    problems: string[],
    limits: Types.RenderLimits
  ): readonly Types.AstNode[] {
    try {
      return View.resolveAst(templatePath, depth, 'extend', limits)
    } catch (resolveError) {
      problems.push(Helper.toError(resolveError).message)
      return []
    }
  }
}
