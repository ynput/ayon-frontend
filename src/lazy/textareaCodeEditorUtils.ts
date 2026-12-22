import { getLoadedPrism } from '@shared/components/MarkdownEditor/code/loadPrism'

// @uiw/react-textarea-code-editor's `./utils` highlights with rehype (parse5) and every refractor
// language: about 250 KB gzip. The production build gives the editor this module instead
// (vite.config.ts): the same functions, highlighting with the app's prism and its languages
// (MarkdownEditor/code/prism.ts), which CodeEditor loads before the editor. The editor's
// `rehypePlugins` prop is not supported (nothing passes it). The dev server uses the original.

const ENCODE: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }
const DECODE: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"' }

// as the original: code fences are encoded twice
export const htmlEncode = (html: string) =>
  html
    .replace(/```(tsx?|jsx?|html|xml)(.*)\s+([\s\S]*?)(\s.+)?```/g, (str) =>
      str.replace(/[<&"]/g, (c) => ENCODE[c]),
    )
    .replace(/[<&"]/g, (c) => ENCODE[c])

export const stopPropagation = (event: Event) => {
  event.stopPropagation()
  event.preventDefault()
}

// the editor calls it with `<pre aria-hidden=true><code class="language-x" >…</code><br /></pre>`
const PREVIEW =
  /^<pre aria-hidden=true><code (?:class="language-([^"]*)")? >([\s\S]*)<\/code><br \/><\/pre>$/

export const processHtml = (html: string) => {
  const match = html.match(PREVIEW)
  if (!match) return html
  const [, language, encoded] = match
  const code = encoded.replace(/&(lt|gt|amp|quot);/g, (entity) => DECODE[entity])
  const highlighted = language ? getLoadedPrism()?.highlightCode(code, language) : null
  const languageClass = language ? ` class="language-${language}"` : ''
  return `<pre aria-hidden="true"><code${languageClass}>${highlighted ?? encoded}</code><br></pre>`
}
