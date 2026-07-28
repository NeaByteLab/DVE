import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Eval from '@app/eval.ts'
import Helper from '@app/helper.ts'
import Parser from '@app/parser.ts'

/**
 * Template renderer and validator.
 * @description Walks the AST to render or validate.
 */
export default class View {
  /**
   * Render an AST to a sink.
   * @description Initializes budget then writes nodes.
   * @param ast - Parsed template nodes
   * @param data - Variable scope data
   * @param limits - Resolved render limits
   * @param sink - Output chunk receiver
   */
  static render(
    ast: readonly Types.AstNode[],
    data: Types.DataRecord,
    limits: Types.RenderLimits,
    sink: Types.RenderSink
  ): void {
    const budget: Types.RenderBudget = { iterationCount: 0, outputLength: 0 }
    View.writeNodes(
      ast,
      {
        scopeData: data,
        renderDepth: 0,
        renderBudget: budget,
        slotMap: null
      },
      limits,
      sink
    )
  }

  /**
   * Validate an AST for problems.
   * @description Collects expression and slot errors.
   * @param ast - Parsed template nodes
   * @param limits - Resolved render limits
   * @returns List of validation problem messages
   */
  static validate(ast: readonly Types.AstNode[], limits: Types.RenderLimits): string[] {
    const problems: string[] = []
    View.checkNodes(ast, 0, problems, limits)
    return problems
  }

  /**
   * Validate a single expression.
   * @description Records the message on failure.
   * @param expression - Expression source text
   * @param problems - Accumulated problem messages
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
   * @description Checks blocks against layout slots.
   * @param node - Extend node to validate
   * @param depth - Current resolution depth
   * @param problems - Accumulated problem messages
   * @param limits - Resolved render limits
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
   * Recursively validate node list.
   * @description Dispatches checks by node type.
   * @param nodes - Nodes to validate
   * @param depth - Current resolution depth
   * @param problems - Accumulated problem messages
   * @param limits - Resolved render limits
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
   * Collect available slot names.
   * @description Recurses through nested layout extends.
   * @param ast - Layout template nodes
   * @param depth - Current resolution depth
   * @param seenPaths - Visited layout paths
   * @param limits - Resolved render limits
   * @returns Set of available slot names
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
   * Remove a consumed slot entry.
   * @description Returns null when map becomes empty.
   * @param slots - Current slot fill map
   * @param name - Slot name to consume
   * @returns Remaining slot map or null
   */
  private static consumeSlot(slots: Types.SlotMap | null, name: string): Types.SlotMap | null {
    if (!slots || !slots.has(name)) {
      return slots
    }
    if (slots.size === 1) {
      return null
    }
    const remaining: Types.SlotDraftMap = new Map(slots)
    remaining.delete(name)
    return remaining
  }

  /**
   * Account for emitted output size.
   * @description Throws when output exceeds the limit.
   * @param budget - Shared render budget
   * @param chunk - Chunk about to be emitted
   * @param maxOutputSize - Maximum output characters
   * @returns The unchanged chunk
   * @throws RangeError when output limit is exceeded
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
   * Resolve a referenced template.
   * @description Parses resolver output into nodes.
   * @param templatePath - Path to resolve
   * @param depth - Current resolution depth
   * @param label - Directive label for errors
   * @param limits - Resolved render limits
   * @returns Parsed nodes for the template
   * @throws RangeError when depth limit is exceeded
   * @throws ReferenceError when no resolver is set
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
   * Resolve a template capturing errors.
   * @description Records failures and returns empty.
   * @param templatePath - Path to resolve
   * @param depth - Current resolution depth
   * @param problems - Accumulated problem messages
   * @param limits - Resolved render limits
   * @returns Parsed nodes or empty on failure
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

  /**
   * Render an each loop node.
   * @description Iterates array items or else branch.
   * @param node - Each node to render
   * @param context - Current render context
   * @param limits - Resolved render limits
   * @param sink - Output chunk receiver
   * @throws RangeError when iteration limits exceed
   */
  private static writeEach(
    node: Types.AstEachNode,
    context: Types.RenderContext,
    limits: Types.RenderLimits,
    sink: Types.RenderSink
  ): void {
    const lookupValue = Eval.run(node.preparedExpr, context.scopeData)
    if (!Array.isArray(lookupValue) || lookupValue.length === 0) {
      View.writeNodes(node.elseBranch, context, limits, sink)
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
    const itemAlias = node.itemAlias
    const childNodes = node.childNodes
    const lastIndex = length - 1
    const scopeData: Types.DataRecord = { ...context.scopeData, '@length': length }
    const childContext: Types.RenderContext = {
      scopeData,
      renderDepth: context.renderDepth,
      renderBudget: context.renderBudget,
      slotMap: context.slotMap
    }
    for (let index = 0; index < length; index++) {
      scopeData[itemAlias] = lookupValue[index]
      scopeData['@index'] = index
      scopeData['@first'] = index === 0
      scopeData['@last'] = index === lastIndex
      View.writeNodes(childNodes, childContext, limits, sink)
    }
  }

  /**
   * Render an extend layout node.
   * @description Fills layout slots with block content.
   * @param node - Extend node to render
   * @param context - Current render context
   * @param limits - Resolved render limits
   * @param sink - Output chunk receiver
   * @throws ReferenceError when block lacks a slot
   */
  private static writeExtend(
    node: Types.AstExtendNode,
    context: Types.RenderContext,
    limits: Types.RenderLimits,
    sink: Types.RenderSink
  ): void {
    const layoutAst = View.resolveAst(node.templatePath, context.renderDepth, 'extend', limits)
    const available = View.collectSlotNames(
      layoutAst,
      context.renderDepth,
      new Set<string>(),
      limits
    )
    const slots: Types.SlotDraftMap = context.slotMap ? new Map(context.slotMap) : new Map()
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
    View.writeNodes(
      layoutAst,
      {
        scopeData: context.scopeData,
        renderDepth: context.renderDepth + 1,
        renderBudget: context.renderBudget,
        slotMap: slots
      },
      limits,
      sink
    )
  }

  /**
   * Render an include node.
   * @description Resolves and renders included nodes.
   * @param templatePath - Included template path
   * @param context - Current render context
   * @param limits - Resolved render limits
   * @param sink - Output chunk receiver
   */
  private static writeInclude(
    templatePath: string,
    context: Types.RenderContext,
    limits: Types.RenderLimits,
    sink: Types.RenderSink
  ): void {
    const includeAst = View.resolveAst(templatePath, context.renderDepth, 'include', limits)
    View.writeNodes(
      includeAst,
      {
        scopeData: context.scopeData,
        renderDepth: context.renderDepth + 1,
        renderBudget: context.renderBudget,
        slotMap: null
      },
      limits,
      sink
    )
  }

  /**
   * Render a single node.
   * @description Dispatches output by node type.
   * @param node - Node to render
   * @param context - Current render context
   * @param limits - Resolved render limits
   * @param sink - Output chunk receiver
   */
  private static writeNode(
    node: Types.AstNode,
    context: Types.RenderContext,
    limits: Types.RenderLimits,
    sink: Types.RenderSink
  ): void {
    if (node.type === 'text') {
      sink(View.measure(context.renderBudget, node.textValue, limits.maxOutputSize))
      return
    }
    if (node.type === 'var') {
      const lookupValue = Eval.run(node.preparedExpr, context.scopeData)
      const stringValue = lookupValue === null || lookupValue === undefined
        ? ''
        : String(lookupValue)
      sink(View.measure(
        context.renderBudget,
        node.rawFlag ? stringValue : Helper.escape(stringValue),
        limits.maxOutputSize
      ))
      return
    }
    if (node.type === 'if') {
      for (const branch of node.ifBranches) {
        if (Eval.run(branch.preparedExpr, context.scopeData)) {
          View.writeNodes(branch.childNodes, context, limits, sink)
          return
        }
      }
      View.writeNodes(node.elseBranch, context, limits, sink)
      return
    }
    if (node.type === 'each') {
      View.writeEach(node, context, limits, sink)
      return
    }
    if (node.type === 'include') {
      View.writeInclude(node.templatePath, context, limits, sink)
      return
    }
    if (node.type === 'extend') {
      View.writeExtend(node, context, limits, sink)
      return
    }
    if (node.type === 'slot') {
      const filled = context.slotMap?.get(node.nodeName)
      if (filled === undefined) {
        View.writeNodes(node.childNodes, context, limits, sink)
        return
      }
      View.writeNodes(
        filled,
        {
          scopeData: context.scopeData,
          renderDepth: context.renderDepth,
          renderBudget: context.renderBudget,
          slotMap: View.consumeSlot(context.slotMap, node.nodeName)
        },
        limits,
        sink
      )
      return
    }
    if (node.type === 'block') {
      View.writeNodes(node.childNodes, context, limits, sink)
    }
  }

  /**
   * Render a list of nodes.
   * @description Writes each node in sequence.
   * @param ast - Nodes to render
   * @param context - Current render context
   * @param limits - Resolved render limits
   * @param sink - Output chunk receiver
   */
  private static writeNodes(
    ast: readonly Types.AstNode[],
    context: Types.RenderContext,
    limits: Types.RenderLimits,
    sink: Types.RenderSink
  ): void {
    for (const node of ast) {
      View.writeNode(node, context, limits, sink)
    }
  }
}
