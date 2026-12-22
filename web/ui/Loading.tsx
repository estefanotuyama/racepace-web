/** Something is on its way. It shows itself only when that takes long enough to notice. */
export function Loading({ what }: { what: string }) {
  return (
    <p className="loading" role="status">
      {what}
      <span className="loading-bar" aria-hidden="true" />
    </p>
  )
}
