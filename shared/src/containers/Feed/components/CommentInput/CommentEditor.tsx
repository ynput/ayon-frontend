import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { $createListItemNode, $createListNode } from '@lexical/list'
import { $getRoot } from 'lexical'
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
  type MarkdownEditorProps,
} from '@shared/components/MarkdownEditor'

interface CommentEditorProps extends MarkdownEditorProps {
  /** an empty comment starts with a checklist item */
  startWithChecklist?: boolean
}

/** The editor of an open comment. Its own module, so the feed shows before the editor's code is there. */
export const CommentEditor = forwardRef<MarkdownEditorHandle, CommentEditorProps>(
  function CommentEditor({ startWithChecklist, ...props }, ref) {
    const editorRef = useRef<MarkdownEditorHandle>(null)
    useImperativeHandle(ref, () => editorRef.current as MarkdownEditorHandle)

    useEffect(() => {
      const handle = editorRef.current
      if (!startWithChecklist || !handle?.isEmpty()) return
      handle.getEditor().update(() => {
        const item = $createListItemNode(false)
        $getRoot().clear().append($createListNode('check').append(item))
        item.select()
      })
    }, [startWithChecklist])

    return <MarkdownEditor {...props} ref={editorRef} />
  },
)
