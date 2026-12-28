import { $convertToMarkdownString, $generateNodesFromMarkdownString } from '@lexical/markdown'
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isLineBreakNode,
  $isParagraphNode,
  $isTextNode,
  type ElementNode,
  type LexicalNode,
  type ParagraphNode,
} from 'lexical'
import { MARKDOWN_TRANSFORMERS } from './transformers'
import { blockText, normalizeLegacyMarkdown, toBlocks } from './blocks'

export { normalizeLegacyMarkdown }

// same test lexical uses, empty paragraphs are not written to markdown
const $isEmptyParagraph = (node: LexicalNode) => {
  if (!$isParagraphNode(node)) return false
  const first = node.getFirstChild()
  return (
    first === null ||
    (node.getChildrenSize() === 1 && $isTextNode(first) && /^\s{0,3}$/.test(first.getTextContent()))
  )
}

/**
 * Lexical writes every block one blank line apart and drops empty paragraphs, so the markdown
 * blocks are matched back to the editor blocks to apply the paragraph model: lines next to each
 * other are joined with a hard break, an empty line between them makes a paragraph break.
 */
const $toMarkdownParagraphs = (markdown: string, container: ElementNode) => {
  const blocks = toBlocks(markdown)
  const editorBlocks: { isParagraph: boolean; hasGapBefore: boolean }[] = []
  let gap = false
  for (const child of container.getChildren()) {
    if ($isEmptyParagraph(child)) {
      gap = true
      continue
    }
    editorBlocks.push({ isParagraph: $isParagraphNode(child), hasGapBefore: gap })
    gap = false
  }
  // should not happen, fall back to plain markdown blocks
  const isMatched = editorBlocks.length === blocks.length

  return blocks
    .map((block, i) => {
      const text = blockText(block)
      if (i === 0) return text
      const isNewLine = isMatched
        ? !editorBlocks[i].hasGapBefore &&
          editorBlocks[i].isParagraph &&
          editorBlocks[i - 1].isParagraph
        : false
      return (isNewLine ? '\\\n' : '\n\n') + text
    })
    .join('')
    .trim()
}

const $splitOnLineBreaks = (paragraph: ParagraphNode): ParagraphNode[] => {
  const paragraphs = [paragraph]
  let current = paragraph
  for (const child of paragraph.getChildren()) {
    if ($isLineBreakNode(child)) {
      current = $createParagraphNode().setFormat(paragraph.getFormatType())
      paragraphs.push(current)
      child.remove()
    } else if (current !== paragraph) {
      current.append(child)
    }
  }
  return paragraphs
}

// Imported markdown blocks -> editor blocks (see paragraph model above)
export const $toEditorBlocks = (nodes: LexicalNode[]): LexicalNode[] => {
  const result: LexicalNode[] = []
  nodes.forEach((node, i) => {
    if (!$isParagraphNode(node)) {
      result.push(node)
      return
    }
    if (i > 0 && $isParagraphNode(nodes[i - 1])) result.push($createParagraphNode())
    result.push(...$splitOnLineBreaks(node))
  })
  return result
}

export const $markdownToNodes = (markdown: string) =>
  // shouldMergeAdjacentLines: a soft line break renders as a space, so show it as one
  $toEditorBlocks(
    $generateNodesFromMarkdownString(
      normalizeLegacyMarkdown(markdown || ''),
      MARKDOWN_TRANSFORMERS,
      false,
      true,
    ),
  )

export const $setMarkdown = (markdown: string) => {
  const root = $getRoot()
  const nodes = $markdownToNodes(markdown)
  root.clear()
  root.append(...(nodes.length ? nodes : [$createParagraphNode()]))
  if ($getSelection() !== null) root.selectStart()
}

export const $getMarkdown = (node: ElementNode = $getRoot()) =>
  $toMarkdownParagraphs($convertToMarkdownString(MARKDOWN_TRANSFORMERS, node, false), node)

export const $isEditorEmpty = () => {
  const root = $getRoot()
  const children = root.getChildren()
  if (children.length === 0) return true
  if (children.length > 1) return false
  const first = children[0]
  return $isParagraphNode(first) && first.getTextContentSize() === 0
}
