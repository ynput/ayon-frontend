// A version's built-in attributes describe what was published, so they stay read-only wherever
// the version is edited (#1504); its custom attributes and every other entity's stay editable.
// The description is a note about the version, not publish data, so it stays editable too
export const isEntityAttribLocked = (
  entityType: string | undefined,
  attrib: { name?: string; builtin?: boolean | null } | undefined,
) => entityType === 'version' && !!attrib?.builtin && attrib.name !== 'description'
