import { type Clock, useClock } from '../playback'

type Props = { clock: Clock; speeds: readonly number[] }

export function PlayButtons({ clock, speeds }: Props) {
  const isPlaying = useClock(clock, (c) => c.isPlaying())
  const speed = useClock(clock, (c) => c.speed())
  const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length] ?? speed
  return (
    <>
      <button
        type="button"
        className="button button-play"
        aria-label={isPlaying ? 'Pause' : 'Play'}
        onClick={() => (isPlaying ? clock.pause() : clock.play())}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
          <path d={isPlaying ? 'M3 2h3v10H3zM8 2h3v10H8z' : 'M3 1.5v11l9-5.5z'} />
        </svg>
      </button>
      <button
        type="button"
        className="button button-speed"
        aria-label={`Speed ${speed} times. Change to ${next}`}
        onClick={() => clock.setSpeed(next)}
      >
        {speed}×
      </button>
    </>
  )
}
