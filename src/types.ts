/**
 * Single conditional branch of an if node.
 * @description Holds raw test, prepared form, and children.
 */
export interface AstIfBranch {
  /** Raw condition expression text */
  readonly testExpr: string
  /** Precompiled condition expression */
  readonly preparedExpr: PreparedExpr
  /** Nodes rendered when branch matches */
  childNodes: AstNode[]
}

/**
 * Result of compiling a template.
 * @description Wraps the parsed abstract syntax tree.
 */
export interface CompileResult {
  /** Parsed top-level template nodes */
  readonly astNodes: readonly AstNode[]
}

/**
 * Parser stack frame for open blocks.
 * @description Tracks kind, node, and else state.
 */
export interface DveStackFrame {
  /** True when else branch is active */
  elseActive: boolean
  /** Directive kind of this frame */
  readonly frameKind: AstFrameKind
  /** Open node owning this frame */
  readonly frameNode: AstFrameNode
}

/**
 * Engine construction options.
 * @description Configures resolvers, callbacks, and limits.
 */
export interface EngineOptions {
  /** Resolver for include and extend paths */
  readonly resolveInclude?: ResolveInclude
  /** Lifecycle event callback */
  readonly onEmit?: EventEmit
  /** Streaming chunk callback */
  readonly onChunk?: ChunkCallback
  /** Maximum entries per each loop */
  readonly maxIterations?: number
  /** Maximum total loop iterations */
  readonly maxRenderIterations?: number
  /** Maximum output size in characters */
  readonly maxOutputSize?: number
  /** Maximum template size in characters */
  readonly maxTemplateSize?: number
}

/**
 * Operator entry on the parse stack.
 * @description Records kind, symbol, and precedence.
 */
export interface ParseOp {
  /** Operator category classification */
  readonly opKind: 'unary' | 'binary' | 'paren' | 'ternary'
  /** Operator symbol text */
  readonly opValue: string
  /** Precedence level for binding */
  readonly opLevel: number
}

/**
 * Mutable render accounting counters.
 * @description Tracks iterations and output length.
 */
export interface RenderBudget {
  /** Total loop iterations consumed */
  iterationCount: number
  /** Total output characters produced */
  outputLength: number
}

/**
 * Per-render immutable context state.
 * @description Carries scope, depth, budget, and slots.
 */
export interface RenderContext {
  /** Current variable scope data */
  readonly scopeData: DataRecord
  /** Current include or extend depth */
  readonly renderDepth: number
  /** Shared render accounting counters */
  readonly renderBudget: RenderBudget
  /** Active slot fill map */
  readonly slotMap: SlotMap | null
}

/**
 * Resolved render limit configuration.
 * @description Concrete limits with resolver reference.
 */
export interface RenderLimits {
  /** Maximum entries per each loop */
  readonly maxIterations: number
  /** Maximum total loop iterations */
  readonly maxRenderIterations: number
  /** Maximum output size in characters */
  readonly maxOutputSize: number
  /** Maximum template size in characters */
  readonly maxTemplateSize: number
  /** Resolver for include and extend paths */
  readonly resolveInclude: ResolveInclude | undefined
}

/** Additive arithmetic sign symbol */
export type ArithmeticSign = '+' | '-'

/** Block variant of AstNode union */
export type AstBlockNode = Extract<AstNode, { type: 'block' }>

/** Each variant of AstNode union */
export type AstEachNode = Extract<AstNode, { type: 'each' }>

/** Extend variant of AstNode union */
export type AstExtendNode = Extract<AstNode, { type: 'extend' }>

/** Directive kinds that open a frame */
export type AstFrameKind = 'if' | 'each' | 'block' | 'slot' | 'extend'

/** Node kinds that open a stack frame */
export type AstFrameNode = Extract<
  AstNode,
  { type: 'if' } | { type: 'each' } | { type: 'block' } | { type: 'slot' } | { type: 'extend' }
>

/** If variant of AstNode union */
export type AstIfNode = Extract<AstNode, { type: 'if' }>

/**
 * Template abstract syntax tree node.
 * @description Discriminated union of all node kinds.
 */
export type AstNode =
  | (TaggedVariant<'type', 'each', { dataPath: string; itemAlias: string }> & {
    preparedExpr: PreparedExpr
    childNodes: AstNode[]
    elseBranch: AstNode[]
  })
  | (TaggedVariant<'type', 'if'> & {
    ifBranches: AstIfBranch[]
    elseBranch: AstNode[]
  })
  | (TaggedVariant<'type', 'block', { nodeName: string }> & { childNodes: AstNode[] })
  | (TaggedVariant<'type', 'slot', { nodeName: string }> & { childNodes: AstNode[] })
  | (TaggedVariant<'type', 'extend', { templatePath: string }> & { childNodes: AstNode[] })
  | TaggedVariant<'type', 'include', { templatePath: string }>
  | TaggedVariant<'type', 'text', { textValue: string }>
  | (TaggedVariant<'type', 'var', { dataPath: string; rawFlag: boolean }> & {
    preparedExpr: PreparedExpr
  })

/** Slot variant of AstNode union */
export type AstSlotNode = Extract<AstNode, { type: 'slot' }>

/**
 * Binary operator handler function.
 * @description Combines left and right operand values.
 * @param leftValue - Left operand value
 * @param rightValue - Right operand value
 * @returns Result of the binary operation
 */
export type BinaryHandler = (leftValue: never, rightValue: never) => unknown

/** Supported binary operator symbols */
export type BinaryOp =
  | '!='
  | '!=='
  | '%'
  | '&&'
  | '*'
  | '/'
  | '<'
  | '<='
  | '=='
  | '==='
  | '>'
  | '>='
  | '??'
  | '||'
  | ArithmeticSign

/** Map of eager binary operators to handlers */
export type BinaryOpMap = Readonly<Record<Exclude<BinaryOp, '&&' | '||' | '??'>, BinaryHandler>>

/**
 * Streaming output chunk callback.
 * @description Receives each emitted chunk with name.
 * @param chunk - Rendered output fragment
 * @param name - Template name for the chunk
 */
export type ChunkCallback = (chunk: string, name: string) => void

/** Arbitrary keyed template data object */
export type DataRecord = Record<string, unknown>

/**
 * Engine lifecycle event payload.
 * @description Discriminated union of emitted events.
 */
export type DveEvent =
  | { readonly eventKind: 'view:compiled'; readonly eventName: string; readonly durationMs: number }
  | {
    readonly eventKind: 'view:validated'
    readonly eventName: string
    readonly durationMs: number
  }
  | { readonly eventKind: 'view:rendered'; readonly eventName: string; readonly durationMs: number }
  | { readonly eventKind: 'view:error'; readonly eventName: string; readonly eventError: Error }

/**
 * Engine event emitter callback.
 * @description Receives each lifecycle event payload.
 * @param event - Lifecycle event to handle
 */
export type EventEmit = (event: DveEvent) => void

/** Binary variant of ExprNode union */
export type ExprBinaryNode = Extract<ExprNode, { type: 'binary' }>

/**
 * Parsed expression syntax tree node.
 * @description Discriminated union of expression forms.
 */
export type ExprNode =
  | TaggedVariant<'type', 'binary', { opSymbol: BinaryOp; leftNode: ExprNode; rightNode: ExprNode }>
  | TaggedVariant<'type', 'ident', { identName: string }>
  | TaggedVariant<'type', 'literal', { literalValue: string | number }>
  | TaggedVariant<'type', 'member', { objectNode: ExprNode; propertyName: string }>
  | TaggedVariant<
    'type',
    'ternary',
    { testNode: ExprNode; thenNode: ExprNode; elseNode: ExprNode }
  >
  | TaggedVariant<'type', 'unary', { opSymbol: UnaryOp; argNode: ExprNode }>

/**
 * Lexed expression token.
 * @description Discriminated union of token categories.
 */
export type ExprToken =
  | TaggedVariant<'kind', 'ident', { tokenValue: string }>
  | TaggedVariant<'kind', 'number', { tokenValue: number }>
  | TaggedVariant<'kind', 'op', { tokenValue: TokenOp }>
  | TaggedVariant<'kind', 'string', { tokenValue: string }>

/** Map of identifier names to literals */
export type IdentLiteralMap = Readonly<Record<string, unknown>>

/**
 * Precompiled expression form.
 * @description Discriminated union of prepared shapes.
 */
export type PreparedExpr =
  | TaggedVariant<'kind', 'empty'>
  | TaggedVariant<'kind', 'path', { pathSegs: readonly string[] }>
  | TaggedVariant<'kind', 'node', { exprNode: ExprNode }>

/**
 * Render output sink function.
 * @description Receives each rendered output chunk.
 * @param chunk - Rendered output fragment
 */
export type RenderSink = (chunk: string) => void

/**
 * Include path resolver function.
 * @description Maps a template path to source text.
 * @param templatePath - Path to resolve
 * @returns Template source text for path
 */
export type ResolveInclude = (templatePath: string) => string

/** Scanned value paired with next index */
export type ScanResult = readonly [string, number]

/** Mutable map of slot names to nodes */
export type SlotDraftMap = Map<string, readonly AstNode[]>

/** Read-only map of slot names to nodes */
export type SlotMap = ReadonlyMap<string, readonly AstNode[]>

/** Set of encountered slot names */
export type SlotNameSet = Set<string>

/** Record of string keys to string values */
export type StringRecord = Record<string, string>

/** Structural non-operator token symbols */
export type StructuralOp = '(' | ')' | '.' | ':' | '?' | '?.'

/**
 * Tagged discriminated union helper.
 * @description Builds a variant with tag and shape.
 * @template Tag - Discriminant property name
 * @template K - Discriminant literal value
 * @template Shape - Additional readonly properties
 */
export type TaggedVariant<Tag extends string, K extends string, Shape = unknown> =
  & {
    readonly [P in Tag]: K
  }
  & Readonly<Shape>

/** Any tokenizable operator symbol */
export type TokenOp = BinaryOp | StructuralOp | UnaryOp

/** Supported unary operator symbols */
export type UnaryOp = '!' | ArithmeticSign
