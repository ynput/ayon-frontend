// parse attribs JSON string to object
export const parseJSONField = (allAttrib: string | null | undefined): Record<string, any> => {
  if (!allAttrib) return {}
  try {
    const parsed: unknown = JSON.parse(allAttrib)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, any>)
      : {}
  } catch {
    return {}
  }
}
// backwards compatibility for old API
export const parseAllAttribs = parseJSONField
