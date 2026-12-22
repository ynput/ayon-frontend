// primereact's DataTable and TreeTable import a paginator, column filters (dropdowns, inputs,
// buttons) and column header tooltips that AYON's tables don't use. The production build points
// those imports here (redirectImports in vite.config.ts), so they stay out of the bundle. To use one
// of those features, remove its redirect first.
const unused = (name: string) => {
  const Unused = () => {
    console.error(`primereact ${name} is left out of the build (redirectImports in vite.config.ts)`)
    return null
  }
  Unused.displayName = `Unused${name}`
  return Unused
}

export const Paginator = unused('Paginator')
export const Dropdown = unused('Dropdown')
export const Tooltip = unused('Tooltip')
export const Button = unused('Button')
export const InputText = unused('InputText')
