// The code block languages and the highlight token classes. No Prism here, so the editor can load
// it on demand (loadPrism.ts); prism.ts has the matching language components.

// languages in the code block language picker, the value is written as the fence info string
export const CODE_LANGUAGES: { value: string; label: string }[] = [
  { value: '', label: 'Plain text' },
  { value: 'bash', label: 'Bash' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'csharp', label: 'C#' },
  { value: 'css', label: 'CSS' },
  { value: 'diff', label: 'Diff' },
  { value: 'glsl', label: 'GLSL' },
  { value: 'go', label: 'Go' },
  { value: 'hlsl', label: 'HLSL' },
  { value: 'html', label: 'HTML' },
  { value: 'ini', label: 'INI' },
  { value: 'java', label: 'Java' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'json', label: 'JSON' },
  { value: 'lua', label: 'Lua' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'mel', label: 'MEL' },
  { value: 'powershell', label: 'PowerShell' },
  { value: 'python', label: 'Python' },
  { value: 'rust', label: 'Rust' },
  { value: 'sql', label: 'SQL' },
  { value: 'toml', label: 'TOML' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'vex', label: 'VEX' },
  { value: 'xml', label: 'XML' },
  { value: 'yaml', label: 'YAML' },
]

export const getCodeLanguageLabel = (language?: string | null) =>
  CODE_LANGUAGES.find((option) => option.value === (language || ''))?.label || language || ''

// prism token types, highlighted with `token <type>` classes in the editor like prism does
const TOKEN_TYPES = [
  'atrule',
  'attr',
  'attr-name',
  'attr-value',
  'boolean',
  'builtin',
  'cdata',
  'char',
  'class',
  'class-name',
  'comment',
  'constant',
  'deleted',
  'doctype',
  'entity',
  'function',
  'important',
  'inserted',
  'keyword',
  'namespace',
  'number',
  'operator',
  'prolog',
  'property',
  'punctuation',
  'regex',
  'selector',
  'string',
  'symbol',
  'tag',
  'url',
  'variable',
]

export const CODE_HIGHLIGHT_THEME: Record<string, string> = Object.fromEntries(
  TOKEN_TYPES.map((type) => [type, `token ${type}`]),
)
