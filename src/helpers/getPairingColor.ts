/** A selected task's own colour, shared by the task list and the files of that task. */
export const getPairingColor = (pairing: { taskId: string }[], taskId: string) => {
  const index = pairing.findIndex((pair) => pair.taskId === taskId)
  return index < 0 ? undefined : `var(--color-row-hl-${index + 1})`
}
