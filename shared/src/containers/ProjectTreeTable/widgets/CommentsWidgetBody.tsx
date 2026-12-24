// The markdown of a comment in a table cell, loaded with the first comment shown (see CommentsWidget).
import { memo, ReactNode } from 'react'
import styled from 'styled-components'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Icon } from '@ynput/ayon-react-components'
import { normalizeLegacyMarkdown } from '@shared/components/MarkdownEditor/markdown/blocks'
import { DoneCheckbox } from '@shared/components/DoneCheckbox/DoneCheckbox'
import { allowedRefTypes } from '@shared/containers/Feed/components/ActivityComment/allowedRefTypes'
import { getEntityTypeIcon } from '@shared/util'

const Mention = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  vertical-align: bottom;
  color: var(--md-sys-color-primary);
  background-color: var(--md-sys-color-surface-container-high);
  border-radius: var(--border-radius-m);
  padding: 0 4px 0 2px;

  .icon {
    font-size: 14px;
    color: var(--md-sys-color-primary);
  }
`

const mentionIcon = (type: string) =>
  type === 'user' ? 'alternate_email' : type === 'team' ? 'group' : getEntityTypeIcon(type, 'link')

const markdownComponents = {
  hr: () => null,
  img: () => null,
  input: ({ checked }: { checked?: boolean }) => (
    <DoneCheckbox
      checked={!!checked}
      isReadOnly
      style={{ fontSize: 16, verticalAlign: 'text-bottom', display: 'inline-block' }}
    />
  ),
  a: ({ href, children }: { href?: string; children?: ReactNode }) => {
    const [type, id] = href?.split(':') ?? []
    if (type && id && allowedRefTypes.includes(type)) {
      const label = String(children ?? '').replace('@', '')
      return (
        <Mention>
          <Icon icon={mentionIcon(type)} />
          {label}
        </Mention>
      )
    }
    return <span>{children}</span>
  },
}

// Comments from the legacy editor use `&nbsp;` spacer paragraphs and literal <br>;
// react-markdown drops raw HTML, so turn breaks into CommonMark hard breaks.
const normalizeBreaks = (body: string) =>
  normalizeLegacyMarkdown(body).replace(/<br\s*\/?>/gi, '  \n')

export const CommentBody = memo(function CommentBody({ body }: { body: string }) {
  return (
    <div className="body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => url}
        components={markdownComponents}
      >
        {normalizeBreaks(body)}
      </ReactMarkdown>
    </div>
  )
})
