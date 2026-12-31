type Point = { x: number; y: number }
type Rect = { left: number; top: number; right: number; bottom: number }

/** Whether a pointer that went from one point to another gets to the rectangle if it goes straight on. */
export const isHeadingFor = (from: Point, to: Point, rect: Rect): boolean => {
  // the part of the line, in steps of from-to after `to`, that is inside the rectangle on both axes
  let enter = 0
  let leave = Infinity
  for (const [start, step, min, max] of [
    [to.x, to.x - from.x, rect.left, rect.right],
    [to.y, to.y - from.y, rect.top, rect.bottom],
  ]) {
    if (step === 0) {
      if (start < min || start > max) return false
      continue
    }
    const a = (min - start) / step
    const b = (max - start) / step
    enter = Math.max(enter, Math.min(a, b))
    leave = Math.min(leave, Math.max(a, b))
  }
  return leave !== Infinity && enter <= leave
}
