import ReactMarkdown from 'react-markdown'
import rehypeExternalLinks from 'rehype-external-links'

// markdown tooltips (`data-tooltip-as="markdown"`), loaded with the first one shown
const TooltipMarkdown = ({ children }: { children: string }) => (
  <ReactMarkdown rehypePlugins={[[rehypeExternalLinks, { target: '_blank' }]]}>
    {children}
  </ReactMarkdown>
)

export default TooltipMarkdown
