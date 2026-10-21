import {
  $applyNodeReplacement,
  TextNode,
  type EditorConfig,
  type LexicalNode,
  type NodeKey,
  type SerializedTextNode,
  type Spread,
} from 'lexical'

export type SerializedActionNode = Spread<
  { actionType: string; actionValue: string },
  SerializedTextNode
>

/**
 * An action run when the text is submitted, e.g. change the status. Shown as a chip with the
 * label, and stored in markdown as `[label](type:value)`. The icon and colour of the chip come
 * from the editor's actions (ActionsPlugin). It is a token so it is selected and deleted whole.
 */
export class ActionNode extends TextNode {
  __actionType: string
  __actionValue: string

  static getType(): string {
    return 'action'
  }

  static clone(node: ActionNode): ActionNode {
    return new ActionNode(node.__actionType, node.__actionValue, node.__text, node.__key)
  }

  static importJSON(serializedNode: SerializedActionNode): ActionNode {
    return $createActionNode(
      serializedNode.actionType,
      serializedNode.actionValue,
      serializedNode.text,
    ).updateFromJSON(serializedNode)
  }

  constructor(actionType: string, actionValue: string, text: string, key?: NodeKey) {
    super(text, key)
    this.__actionType = actionType
    this.__actionValue = actionValue
  }

  exportJSON(): SerializedActionNode {
    return {
      ...super.exportJSON(),
      actionType: this.__actionType,
      actionValue: this.__actionValue,
    }
  }

  getActionType(): string {
    return this.getLatest().__actionType
  }

  getActionValue(): string {
    return this.getLatest().__actionValue
  }

  createDOM(config: EditorConfig): HTMLElement {
    const dom = super.createDOM(config)
    dom.classList.add('md-action', `md-action-${this.__actionType}`)
    dom.setAttribute('data-action-value', `${this.__actionType}:${this.__actionValue}`)
    dom.spellcheck = false
    return dom
  }

  isTextEntity(): true {
    return true
  }

  canInsertTextBefore(): boolean {
    return false
  }

  canInsertTextAfter(): boolean {
    return false
  }
}

export const $createActionNode = (type: string, value: string, label: string): ActionNode => {
  const node = new ActionNode(type, value, label)
  node.setMode('token').toggleDirectionless()
  return $applyNodeReplacement(node)
}

export const $isActionNode = (node: LexicalNode | null | undefined): node is ActionNode =>
  node instanceof ActionNode
