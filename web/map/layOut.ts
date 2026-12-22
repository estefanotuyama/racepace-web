import type { Replay } from '@racepace/core/session'

type Track = Replay['track']
export type Point = readonly [number, number]

/** Turns places on the track into places on the drawing, the way up the track is usually drawn. */
export function layOut(track: Track, width: number, height: number, padding: number) {
  const angle = ((track.rotationDeg ?? 0) * Math.PI) / 180
  const turn = ([x, y]: Point): Point => [
    x * Math.cos(angle) - y * Math.sin(angle),
    // Up is positive on the track and negative on a screen.
    -(x * Math.sin(angle) + y * Math.cos(angle)),
  ]
  const turned = track.line.map(([x, y]) => turn([x, y]))
  const [xs, ys] = [turned.map(([x]) => x), turned.map(([, y]) => y)]
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
  const scale = Math.min(
    (width - 2 * padding) / (right - left),
    (height - 2 * padding) / (bottom - top),
  )
  const place = ([x, y]: Point): Point => [
    (x - (left + right) / 2) * scale + width / 2,
    (y - (top + bottom) / 2) * scale + height / 2,
  ]
  const line = turned.map(place)

  /** Where a car is, given how far it has raced and how far left of the line it is. */
  function pointAt(progressM: number, leftM: number): Point {
    const spacing = track.lengthM / line.length
    const along = (((progressM % track.lengthM) + track.lengthM) % track.lengthM) / spacing
    const at = Math.floor(along)
    const from = line[at % line.length] ?? [0, 0]
    const to = line[(at + 1) % line.length] ?? from
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
    const length = Math.hypot(dx, dy) || 1
    const share = along - at
    const aside = leftM * scale
    return [
      from[0] + dx * share + (dy / length) * aside,
      from[1] + dy * share - (dx / length) * aside,
    ]
  }

  /** Beside each corner, on the side with the most room between the track and the labels before. */
  function labelsAt(corners: Track['corners'], distance: number): Point[] {
    const placed: Point[] = []
    const room = (p: Point) =>
      Math.min(...[...line, ...placed].map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))
    for (const { xM, yM } of corners) {
      const [x, y] = place(turn([xM, yM]))
      const candidates = Array.from({ length: 24 }, (_, i): Point => {
        const direction = (i / 24) * 2 * Math.PI
        return [x + distance * Math.cos(direction), y + distance * Math.sin(direction)]
      })
      placed.push(candidates.reduce((best, p) => (room(p) > room(best) ? p : best)))
    }
    return placed
  }

  return { line, pointAt, labelsAt }
}
