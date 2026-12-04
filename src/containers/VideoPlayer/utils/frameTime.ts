/**
 * The time to seek to for a (0-based) frame. Seeks go a quarter of a frame in, not to the
 * frame's first instant: with B-frames a frame's timestamp can land just after frame / fps,
 * and the browser then shows the frame before it (the last frame could not be reached).
 */
export const frameToTime = (frame: number, frameRate: number) => (frame + 0.25) / frameRate
