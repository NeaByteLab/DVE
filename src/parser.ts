import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Eval from '@app/eval.ts'

/**
 * Template parser building an AST.
 * @description Scans template tags into a node tree.
 */
export default class Parser {
  /**
   * Parse template text into nodes.
   * @description Scans tags, text, and nested blocks.
   * @param templateText - Raw template source
   * @param maxTemplateSize - Maximum allowed size
   * @returns Parsed top-level template nodes
   * @throws RangeError when template is too large
   * @throws SyntaxError when a block is unclosed
   */
  static parse(
    templateText: string,
    maxTemplateSize = Constant.defaultMaxTemplateSize
  ): Types.AstNode[] {
    if (templateText.length > maxTemplateSize) {
      throw new RangeError(
        `Template size ${templateText.length} exceeds maximum of ${maxTemplateSize} characters`
      )
    }
    const rootNodes: Types.AstNode[] = []
    const frameStack: Types.DveStackFrame[] = []
    const tagRegex = new RegExp(Constant.templateTagRegex.source, 'g')
    let scanIndex = 0
    let trimNextText = false
    let tagMatch: RegExpExecArray | null
    while ((tagMatch = tagRegex.exec(templateText)) !== null) {
      const rawTag = tagMatch[0] ?? ''
      if (tagMatch.index > scanIndex) {
        Parser.pushText(
          frameStack,
          rootNodes,
          templateText.slice(scanIndex, tagMatch.index),
          trimNextText,
          Parser.isTrimLeft(rawTag)
        )
      }
      scanIndex = tagMatch.index + rawTag.length
      trimNextText = Parser.isTrimRight(rawTag)
      if (rawTag.startsWith('{{!--')) {
        continue
      }
      if (rawTag.startsWith('{{{')) {
        const content = Parser.unwrap(rawTag, 3)
        if (content) {
          Parser.append(frameStack, rootNodes, {
            type: 'var',
            dataPath: content,
            rawFlag: true,
            preparedExpr: Eval.prepare(content)
          })
        }
        continue
      }
      const content = Parser.unwrap(rawTag, 2)
      if (content) {
        Parser.consumeTag(frameStack, rootNodes, content)
      }
    }
    if (scanIndex < templateText.length) {
      Parser.pushText(frameStack, rootNodes, templateText.slice(scanIndex), trimNextText, false)
    }
    if (frameStack.length > 0) {
      throw new SyntaxError(
        `Unclosed {{#${frameStack[frameStack.length - 1]?.frameKind}}} block in DVE template`
      )
    }
    return rootNodes
  }

  /**
   * Append a node to the current target.
   * @description Adds node to active frame or root.
   * @param frameStack - Open frame stack
   * @param rootNodes - Root node list
   * @param node - Node to append
   */
  private static append(
    frameStack: Types.DveStackFrame[],
    rootNodes: Types.AstNode[],
    node: Types.AstNode
  ): void {
    Parser.targetNodes(frameStack, rootNodes).push(node)
  }

  /**
   * Close the top open frame.
   * @description Validates kind before popping frame.
   * @param frameStack - Open frame stack
   * @param kind - Expected frame kind
   * @throws SyntaxError when kind mismatches
   */
  private static closeFrame(frameStack: Types.DveStackFrame[], kind: Types.AstFrameKind): void {
    const frame = frameStack[frameStack.length - 1]
    if (!frame || frame.frameKind !== kind) {
      throw new SyntaxError(`Unexpected {{/${kind}}} without matching opening block`)
    }
    frameStack.pop()
  }

  /**
   * Interpret a tag content directive.
   * @description Dispatches includes, blocks, and vars.
   * @param frameStack - Open frame stack
   * @param rootNodes - Root node list
   * @param content - Trimmed tag content
   * @throws SyntaxError for invalid directives
   */
  private static consumeTag(
    frameStack: Types.DveStackFrame[],
    rootNodes: Types.AstNode[],
    content: string
  ): void {
    if (content.startsWith('>')) {
      const templatePath = content.slice(1).trim()
      if (templatePath) {
        Parser.append(frameStack, rootNodes, { type: 'include', templatePath })
      }
      return
    }
    if (content.startsWith('<')) {
      const templatePath = content.slice(1).trim()
      if (!templatePath) {
        throw new SyntaxError('Missing layout path for {{<}} (extend) in DVE template')
      }
      const node: Types.AstExtendNode = { type: 'extend', templatePath, childNodes: [] }
      Parser.append(frameStack, rootNodes, node)
      Parser.pushFrame(frameStack, { frameKind: 'extend', frameNode: node, elseActive: false })
      return
    }
    if (content === '#if' || content.startsWith('#if ')) {
      const test = content.slice(3).trim()
      if (!test) {
        throw new SyntaxError('Missing condition for {{#if}} in DVE template')
      }
      const node: Types.AstIfNode = {
        type: 'if',
        ifBranches: [{ testExpr: test, preparedExpr: Eval.prepare(test), childNodes: [] }],
        elseBranch: []
      }
      Parser.append(frameStack, rootNodes, node)
      Parser.pushFrame(frameStack, { frameKind: 'if', frameNode: node, elseActive: false })
      return
    }
    if (content === '#each' || content.startsWith('#each ')) {
      const clause = content.slice(5).trim()
      if (!clause) {
        throw new SyntaxError('Missing iterable for {{#each}} in DVE template')
      }
      const asMatch = clause.match(/^(.+)\s+as\s+([a-zA-Z_$][a-zA-Z0-9_$]*)$/)
      const path = (asMatch?.[1] ?? clause).trim()
      if (!path) {
        throw new SyntaxError('Missing iterable for {{#each}} in DVE template')
      }
      const node: Types.AstEachNode = {
        type: 'each',
        dataPath: path,
        itemAlias: (asMatch?.[2] ?? 'item').trim(),
        preparedExpr: Eval.prepare(path),
        childNodes: [],
        elseBranch: []
      }
      Parser.append(frameStack, rootNodes, node)
      Parser.pushFrame(frameStack, { frameKind: 'each', frameNode: node, elseActive: false })
      return
    }
    if (content === '#block' || content.startsWith('#block ')) {
      Parser.openNamed(frameStack, rootNodes, 'block', content.slice(6).trim())
      return
    }
    if (content === '#slot' || content.startsWith('#slot ')) {
      Parser.openNamed(frameStack, rootNodes, 'slot', content.slice(5).trim())
      return
    }
    if (content === 'else' || content === 'else if' || content.startsWith('else if ')) {
      Parser.handleElse(frameStack, content)
      return
    }
    if (content === '/if' || content === '/each' || content === '/block' || content === '/slot') {
      Parser.closeFrame(frameStack, content.slice(1) as Types.AstFrameKind)
      return
    }
    if (content === '/') {
      Parser.closeFrame(frameStack, 'extend')
      return
    }
    if (content.startsWith('#') || content.startsWith('/')) {
      throw new SyntaxError(`Unknown directive {{${content}}} in DVE template`)
    }
    Parser.append(frameStack, rootNodes, {
      type: 'var',
      dataPath: content,
      rawFlag: false,
      preparedExpr: Eval.prepare(content)
    })
  }

  /**
   * Handle an else or else-if tag.
   * @description Toggles or adds a branch to frame.
   * @param frameStack - Open frame stack
   * @param content - Trimmed tag content
   * @throws SyntaxError when else is misplaced
   */
  private static handleElse(frameStack: Types.DveStackFrame[], content: string): void {
    const frame = frameStack[frameStack.length - 1]
    if (!frame) {
      throw new SyntaxError('Unexpected {{else}} without matching block')
    }
    if (frame.frameNode.type === 'each') {
      if (content !== 'else') {
        throw new SyntaxError('Unexpected {{else if}} inside {{#each}} block')
      }
      frame.elseActive = true
      return
    }
    if (frame.frameNode.type !== 'if') {
      throw new SyntaxError('Unexpected {{else}} without matching {{#if}} block')
    }
    if (content === 'else') {
      frame.elseActive = true
      return
    }
    if (frame.elseActive) {
      throw new SyntaxError('Unexpected {{else if}} after {{else}} in DVE template')
    }
    const test = content.slice(8).trim()
    if (!test) {
      throw new SyntaxError('Missing condition for {{else if}} in DVE template')
    }
    frame.frameNode.ifBranches.push({
      testExpr: test,
      preparedExpr: Eval.prepare(test),
      childNodes: []
    })
  }

  /**
   * Test a tag for left trim marker.
   * @description Detects a leading tilde marker.
   * @param rawTag - Full raw tag text
   * @returns True when left trim requested
   */
  private static isTrimLeft(rawTag: string): boolean {
    return /^\{\{\{?~/.test(rawTag)
  }

  /**
   * Test a tag for right trim marker.
   * @description Detects a trailing tilde marker.
   * @param rawTag - Full raw tag text
   * @returns True when right trim requested
   */
  private static isTrimRight(rawTag: string): boolean {
    return /~\}?\}\}$/.test(rawTag)
  }

  /**
   * Open a named block or slot frame.
   * @description Appends node and pushes a frame.
   * @param frameStack - Open frame stack
   * @param rootNodes - Root node list
   * @param kind - Named directive kind
   * @param name - Block or slot name
   * @throws SyntaxError when name is missing
   */
  private static openNamed(
    frameStack: Types.DveStackFrame[],
    rootNodes: Types.AstNode[],
    kind: 'block' | 'slot',
    name: string
  ): void {
    if (!name) {
      throw new SyntaxError(`Missing name for {{#${kind}}} in DVE template`)
    }
    const node: Types.AstBlockNode | Types.AstSlotNode = {
      type: kind,
      nodeName: name,
      childNodes: []
    }
    Parser.append(frameStack, rootNodes, node)
    Parser.pushFrame(frameStack, { frameKind: kind, frameNode: node, elseActive: false })
  }

  /**
   * Push a frame onto the stack.
   * @description Guards against excessive nesting depth.
   * @param frameStack - Open frame stack
   * @param frame - Frame to push
   * @throws SyntaxError when depth limit is exceeded
   */
  private static pushFrame(frameStack: Types.DveStackFrame[], frame: Types.DveStackFrame): void {
    if (frameStack.length >= Constant.maxBlockDepth) {
      throw new SyntaxError(
        `DVE block nesting exceeded ${Constant.maxBlockDepth} levels`
      )
    }
    frameStack.push(frame)
  }

  /**
   * Push text with optional trimming.
   * @description Trims edges and skips empty text.
   * @param frameStack - Open frame stack
   * @param rootNodes - Root node list
   * @param text - Raw text slice
   * @param trimLeading - Trim leading whitespace
   * @param trimTrailing - Trim trailing whitespace
   */
  private static pushText(
    frameStack: Types.DveStackFrame[],
    rootNodes: Types.AstNode[],
    text: string,
    trimLeading: boolean,
    trimTrailing: boolean
  ): void {
    let value = text
    if (trimLeading) {
      value = value.trimStart()
    }
    if (trimTrailing) {
      value = value.trimEnd()
    }
    if (value) {
      Parser.append(frameStack, rootNodes, { type: 'text', textValue: value })
    }
  }

  /**
   * Resolve the current append target.
   * @description Chooses branch, else, or root list.
   * @param frameStack - Open frame stack
   * @param rootNodes - Root node list
   * @returns Node list to append into
   */
  private static targetNodes(
    frameStack: Types.DveStackFrame[],
    rootNodes: Types.AstNode[]
  ): Types.AstNode[] {
    const frame = frameStack[frameStack.length - 1]
    if (!frame) {
      return rootNodes
    }
    if (frame.frameNode.type === 'if') {
      return frame.elseActive
        ? frame.frameNode.elseBranch
        : frame.frameNode.ifBranches[frame.frameNode.ifBranches.length - 1]!.childNodes
    }
    if (frame.frameNode.type === 'each') {
      return frame.elseActive ? frame.frameNode.elseBranch : frame.frameNode.childNodes
    }
    return frame.frameNode.childNodes
  }

  /**
   * Strip fences and trim markers.
   * @description Removes delimiters and tilde markers.
   * @param rawTag - Full raw tag text
   * @param fence - Delimiter length to strip
   * @returns Trimmed inner tag content
   */
  private static unwrap(rawTag: string, fence: number): string {
    let inner = rawTag.slice(fence, -fence)
    if (inner.startsWith('~')) {
      inner = inner.slice(1)
    }
    if (inner.endsWith('~')) {
      inner = inner.slice(0, -1)
    }
    return inner.trim()
  }
}
