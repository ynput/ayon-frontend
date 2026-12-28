// Prism with the languages we offer, shared by the editor (lexical code highlighting) and the
// comment renderer so code looks the same in both. Prism must load before its language components.
// It is a large download: load it with `loadPrism()` / `usePrism()` (loadPrism.ts), not statically.
// The language list and token classes, which need no Prism, are in languages.ts.
import Prism from 'prismjs'
import 'prismjs/components/prism-clike'
import 'prismjs/components/prism-c'
import 'prismjs/components/prism-cpp'
import 'prismjs/components/prism-csharp'
import 'prismjs/components/prism-markup'
import 'prismjs/components/prism-css'
import 'prismjs/components/prism-javascript'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-yaml'
import 'prismjs/components/prism-toml'
import 'prismjs/components/prism-ini'
import 'prismjs/components/prism-lua'
import 'prismjs/components/prism-glsl'
import 'prismjs/components/prism-hlsl'
import 'prismjs/components/prism-sql'
import 'prismjs/components/prism-go'
import 'prismjs/components/prism-rust'
import 'prismjs/components/prism-java'
import 'prismjs/components/prism-diff'
import 'prismjs/components/prism-markdown'
import 'prismjs/components/prism-powershell'

export { Prism }

// the grammar for a language or alias (py, sh, yml...), undefined when prism doesn't know it
export const getPrismGrammar = (language?: string | null) => {
  if (!language) return undefined
  const grammar = Prism.languages[language.toLowerCase()]
  return typeof grammar === 'object' ? grammar : undefined
}

// highlighted html (prism escapes the code), or null when the language isn't supported
export const highlightCode = (code: string, language?: string | null): string | null => {
  const grammar = getPrismGrammar(language)
  if (!grammar || !language) return null
  return Prism.highlight(code, grammar, language.toLowerCase())
}
