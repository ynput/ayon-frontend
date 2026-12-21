// The markdown text of a description cell, loaded with the first markdown cell (see TextWidget).
import Markdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MENTION_REF_TYPES } from '@shared/components/MarkdownEditor/types'
import ActivityReference from '@shared/containers/Feed/components/ActivityReference/ActivityReference'
import { StyledLink } from './TextWidget.styled'
import { useRehypeRaw } from './useRehypeRaw'

// `[label](type:id)` mentions written by the markdown editor
const parseMentionHref = (href?: string) => {
  const match = href?.match(/^@?([a-z]+):(.+)$/)
  if (!match || !(MENTION_REF_TYPES as readonly string[]).includes(match[1])) return null
  return { type: match[1], id: decodeURIComponent(match[2]) }
}

export const TextWidgetMarkdown = ({ text }: { text: string }) => {
  const rehypeRaw = useRehypeRaw(true)

  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={rehypeRaw ? [rehypeRaw] : []}
      // keep mention urls (`user:id`), which the default transform drops as unsafe
      urlTransform={(url) => (parseMentionHref(url) ? url : defaultUrlTransform(url))}
      components={{
        p: ({ children }) => <span>{children}</span>,
        a: ({ href, children }) => {
          const mention = parseMentionHref(href)
          if (mention) {
            const label = String(children ?? '').replace(/^@+/, '')
            return (
              <ActivityReference
                type={mention.type}
                id={mention.id.replaceAll('.', '-').replaceAll(' ', '-')}
                variant="surface"
                data-mention-value={`${mention.type}:${mention.id}`}
                data-mention-label={label}
              >
                {label}
              </ActivityReference>
            )
          }
          return (
            <StyledLink
              href={href || '#'}
              onMouseDown={(e) => e.stopPropagation()}
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
            </StyledLink>
          )
        },
      }}
    >
      {text}
    </Markdown>
  )
}
