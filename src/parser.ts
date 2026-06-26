import type * as Types from '@app/types.ts'
import Constant from '@app/constant.ts'
import Eval from '@app/eval.ts'

/**
 * DVE template parser.
 * @description Builds AST nodes from template text.
 */
export default class Parser {
  /**
   * Parse template into AST nodes.
   * @description Scans tags and text into node tree.
   * @param templateText - Template source to parse
   * @param maxTemplateSize - Maximum allowed template length
   * @returns Parsed abstract syntax tree nodes
   * @throws RangeError when template exceeds maximum size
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
   * Append node to current target.
   * @description Pushes node into active frame nodes.
   * @param frameStack - Active parser frame stack
   * @param rootNodes - Root node collection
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
   * Close the current open frame.
   * @description Pops frame when kind matches expectation.
   * @param frameStack - Active parser frame stack
   * @param kind - Expected frame kind to close
   * @throws SyntaxError on mismatched closing tag
   */
  private static closeFrame(frameStack: Types.DveStackFrame[], kind: Types.AstFrameKind): void {
    const frame = frameStack[frameStack.length - 1]
    if (!frame || frame.frameKind !== kind) {
      throw new SyntaxError(`Unexpected {{/${kind}}} without matching opening block`)
    }
    frameStack.pop()
  }

  /**
   * Process a directive tag body.
   * @description Dispatches tag content to node builders.
   * @param frameStack - Active parser frame stack
   * @param rootNodes - Root node collection
   * @param content - Trimmed tag inner content
   * @throws SyntaxError on unknown or malformed directive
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
   * Handle an else directive.
   * @description Activates else branch or adds condition.
   * @param frameStack - Active parser frame stack
   * @param content - Trimmed else tag content
   * @throws SyntaxError on misplaced else directive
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
   * Detect left trim marker.
   * @description Reports whether tag trims preceding text.
   * @param rawTag - Raw matched tag text
   * @returns True when tag trims left whitespace
   */
  private static isTrimLeft(rawTag: string): boolean {
    return /^\{\{\{?~/.test(rawTag)
  }

  /**
   * Detect right trim marker.
   * @description Reports whether tag trims following text.
   * @param rawTag - Raw matched tag text
   * @returns True when tag trims right whitespace
   */
  private static isTrimRight(rawTag: string): boolean {
    return /~\}?\}\}$/.test(rawTag)
  }

  /**
   * Open a named block frame.
   * @description Creates block or slot node frame.
   * @param frameStack - Active parser frame stack
   * @param rootNodes - Root node collection
   * @param kind - Named frame kind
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
   * Push a frame onto stack.
   * @description Guards nesting depth before pushing frame.
   * @param frameStack - Active parser frame stack
   * @param frame - Frame to push
   * @throws SyntaxError when block nesting exceeded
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
   * Push a text node.
   * @description Trims then appends non-empty text node.
   * @param frameStack - Active parser frame stack
   * @param rootNodes - Root node collection
   * @param text - Raw text segment
   * @param trimLeading - Trim leading whitespace flag
   * @param trimTrailing - Trim trailing whitespace flag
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
   * Resolve the append target nodes.
   * @description Returns node array for active frame.
   * @param frameStack - Active parser frame stack
   * @param rootNodes - Root node collection
   * @returns Node array to append into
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
   * Unwrap tag delimiters and markers.
   * @description Strips fences and trim markers from tag.
   * @param rawTag - Raw matched tag text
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
