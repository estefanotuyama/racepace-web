import type { Lap } from '@racepace/core/session'

const LETTERS: Record<NonNullable<Lap['tyre']>, string> = {
  hypersoft: 'HS',
  ultrasoft: 'US',
  supersoft: 'SS',
  soft: 'S',
  medium: 'M',
  hard: 'H',
  superhard: 'SH',
  intermediate: 'I',
  wet: 'W',
}

export function Tyre({ tyre }: { tyre: Lap['tyre'] }) {
  if (!tyre) return <span className="tyre" role="img" aria-label="Unknown tyre" />
  return (
    <span className="tyre" data-tyre={tyre} role="img" aria-label={`${tyre} tyre`}>
      {LETTERS[tyre]}
    </span>
  )
}
