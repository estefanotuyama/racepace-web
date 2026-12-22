/** Fills the second of two teammates, because they share a colour. */
export function Stripes({ id, colour }: { id: string; colour: string }) {
  return (
    <pattern
      id={id}
      width="7"
      height="7"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect width="7" height="7" fill="var(--surface)" />
      <rect width="4" height="7" fill={colour} />
    </pattern>
  )
}
