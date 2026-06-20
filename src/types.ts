/**
 * Single branch of an if node.
 * @description Holds condition expression and child nodes.
 */
export interface AstIfBranch {
  /** Condition expression source */
  readonly testExpr: string
  /** Nodes rendered when condition holds */
  childNodes: AstNode[]
}

/**
 * Result of compiling a template.
 * @description Holds parsed abstract syntax tree nodes.
 */
export interface CompileResult {
  /** Parsed abstract syntax tree nodes */
  readonly astNodes: readonly AstNode[]
}

/**
 * Render stack frame entry.
 * @description Tracks active frame node and kind.
 */
export interface DveStackFrame {
  /** Whether else branch is active */
  elseActive: boolean
  /** Kind of frame node */
  readonly frameKind: AstFrameKind
  /** Frame node being rendered */
  readonly frameNode: AstFrameNode
}

/**
 * Engine configuration options.
 * @description Callbacks and render limit settings.
 */
export interface EngineOptions {
  /** Include path resolver function */
  readonly resolveInclude?: ResolveInclude
  /** Lifecycle event emit callback */
  readonly onEmit?: EventEmit
  /** Output chunk callback */
  readonly onChunk?: ChunkCallback
  /** Maximum loop iterations allowed */
  readonly maxIterations?: number
  /** Maximum render iterations allowed */
  readonly maxRenderIterations?: number
  /** Maximum output size in bytes */
  readonly maxOutputSize?: number
  /** Maximum template size in bytes */
  readonly maxTemplateSize?: number
}

/**
 * Expression evaluation frame.
 * @description Tracks node and evaluation stage.
 */
export interface EvalFrame {
  /** Expression node being evaluated */
  readonly evalNode: ExprNode
  /** Current evaluation stage index */
  evalStage: number
}

/**
 * Parsed operator descriptor.
 * @description Holds operator kind, value, and level.
 */
export interface ParseOp {
  /** Operator category kind */
  readonly opKind: 'unary' | 'binary' | 'paren' | 'ternary'
  /** Operator symbol value */
  readonly opValue: string
  /** Operator precedence level */
  readonly opLevel: number
}

/**
 * Render budget counters.
 * @description Tracks iteration count and output length.
 */
export interface RenderBudget {
  /** Iterations consumed so far */
  iterationCount: number
  /** Output length produced so far */
  outputLength: number
}

/**
 * Render context for a scope.
 * @description Holds scope data, depth, budget, slots.
 */
export interface RenderContext {
  /** Data available in current scope */
  readonly scopeData: DataRecord
  /** Current nesting render depth */
  readonly renderDepth: number
  /** Shared render budget counters */
  readonly renderBudget: RenderBudget
  /** Slot content map or null */
  readonly slotMap: SlotMap | null
}

/**
 * Resolved render limit settings.
 * @description Effective limits and include resolver.
 */
export interface RenderLimits {
  /** Maximum loop iterations allowed */
  readonly maxIterations: number
  /** Maximum render iterations allowed */
  readonly maxRenderIterations: number
  /** Maximum output size in bytes */
  readonly maxOutputSize: number
  /** Maximum template size in bytes */
  readonly maxTemplateSize: number
  /** Include resolver or undefined */
  readonly resolveInclude: ResolveInclude | undefined
}

/** Arithmetic sign operator. */
export type ArithmeticSign = '+' | '-'

/** Block variant of an AST node. */
export type AstBlockNode = Extract<AstNode, { type: 'block' }>

/** Each variant of an AST node. */
export type AstEachNode = Extract<AstNode, { type: 'each' }>

/** Extend variant of an AST node. */
export type AstExtendNode = Extract<AstNode, { type: 'extend' }>

/** Stack frame node kind. */
export type AstFrameKind = 'if' | 'each' | 'block' | 'slot' | 'extend'

/** AST nodes that open a frame. */
export type AstFrameNode = Extract<
  AstNode,
  { type: 'if' } | { type: 'each' } | { type: 'block' } | { type: 'slot' } | { type: 'extend' }
>

/** If variant of an AST node. */
export type AstIfNode = Extract<AstNode, { type: 'if' }>

/**
 * Template abstract syntax tree node.
 * @description Tagged union for each template construct.
 */
export type AstNode =
  | (TaggedVariant<'type', 'each', { dataPath: string; itemAlias: string }> & {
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
  | TaggedVariant<'type', 'var', { dataPath: string; rawFlag: boolean }>

/** Slot variant of an AST node. */
export type AstSlotNode = Extract<AstNode, { type: 'slot' }>

/**
 * Binary operator handler function.
 * @description Computes result from two operand values.
 * @param leftValue - Left operand value
 * @param rightValue - Right operand value
 * @returns Result of the binary operation
 */
export type BinaryHandler = (leftValue: never, rightValue: never) => unknown

/** Supported binary operator symbol. */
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

/** Map of binary operators to handlers. */
export type BinaryOpMap = Readonly<Record<Exclude<BinaryOp, '&&' | '||' | '??'>, BinaryHandler>>

/**
 * Output chunk callback function.
 * @description Receives each rendered chunk with name.
 * @param chunk - Rendered output chunk text
 * @param name - Template name being rendered
 */
export type ChunkCallback = (chunk: string, name: string) => void

/** Generic string-keyed data record. */
export type DataRecord = Record<string, unknown>

/**
 * Engine lifecycle event.
 * @description Union of compile, validate, render, error.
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

/** Map of nodes to evaluated values. */
export type EvalResultMap = Map<ExprNode, unknown>

/**
 * Lifecycle event emit callback.
 * @description Receives each emitted engine event.
 * @param event - Engine lifecycle event payload
 */
export type EventEmit = (event: DveEvent) => void

/** Binary variant of an expression node. */
export type ExprBinaryNode = Extract<ExprNode, { type: 'binary' }>

/**
 * Parsed expression tree node.
 * @description Tagged union for each expression form.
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
 * @description Tagged union for each token kind.
 */
export type ExprToken =
  | TaggedVariant<'kind', 'ident', { tokenValue: string }>
  | TaggedVariant<'kind', 'number', { tokenValue: number }>
  | TaggedVariant<'kind', 'op', { tokenValue: TokenOp }>
  | TaggedVariant<'kind', 'string', { tokenValue: string }>

/** Map of identifier literal values. */
export type IdentLiteralMap = Readonly<Record<string, unknown>>

/** Streamed render output generator. */
export type RenderStream = Generator<string>

/**
 * Resolve template include path.
 * @description Returns raw template text for path.
 * @param templatePath - Include path to resolve
 * @returns Raw template source text
 */
export type ResolveInclude = (templatePath: string) => string

/** Decoded value and next index. */
export type ScanResult = readonly [string, number]

/** Mutable slot name to nodes map. */
export type SlotDraftMap = Map<string, readonly AstNode[]>

/** Readonly slot name to nodes map. */
export type SlotMap = ReadonlyMap<string, readonly AstNode[]>

/** Set of slot names. */
export type SlotNameSet = Set<string>

/** Generic string-keyed string record. */
export type StringRecord = Record<string, string>

/** Structural punctuation operator. */
export type StructuralOp = '(' | ')' | '.' | ':' | '?' | '?.'

/**
 * Discriminated variant helper type.
 * @description Tags a shape with a literal key.
 * @template Tag - Discriminant property name
 * @template K - Literal discriminant value
 * @template Shape - Extra readonly properties
 */
export type TaggedVariant<Tag extends string, K extends string, Shape = unknown> =
  & {
    readonly [P in Tag]: K
  }
  & Readonly<Shape>

/** Ternary variant of an expression node. */
export type TernaryNode = Extract<ExprNode, { type: 'ternary' }>

/** Any tokenizer operator symbol. */
export type TokenOp = BinaryOp | StructuralOp | UnaryOp

/** Supported unary operator symbol. */
export type UnaryOp = '!' | ArithmeticSign
