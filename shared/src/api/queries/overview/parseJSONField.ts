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

// The attributes of an entity as the tables keep them: from the `attrib` JSON field (or the
// legacy `allAttrib` string), without empty values. `attrib(names: [...])` returns null for
// the requested names without a value, which `allAttrib` leaves out: code checks for a key
// (`name in attrib`, `Object.keys(attrib)`), so both give the same object.
export const parseAttrib = (value: unknown): Record<string, any> => {
  const parsed = typeof value === 'string' ? parseJSONField(value) : value
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const attrib: Record<string, any> = {}
  for (const [name, attribValue] of Object.entries(parsed)) {
    if (attribValue !== null && attribValue !== undefined) attrib[name] = attribValue
  }
  return attrib
}
