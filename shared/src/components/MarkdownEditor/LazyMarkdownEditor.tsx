import type { ComponentProps } from 'react'
import { lazyComponent } from '@shared/util/lazyComponent'
import type MarkdownEditorType from './MarkdownEditor'
import * as Styled from './LazyMarkdownEditor.styled'

/** MarkdownEditor, with code that loads when one shows. Until then the text, or the placeholder. */
export const LazyMarkdownEditor = lazyComponent<ComponentProps<typeof MarkdownEditorType>>(
  () => import('./MarkdownEditor').then((m) => m.default),
  ({ value, placeholder, minHeight }) => (
    <Styled.Loading style={{ minHeight }} className={value ? undefined : 'empty'}>
      {value || placeholder}
    </Styled.Loading>
  ),
)
