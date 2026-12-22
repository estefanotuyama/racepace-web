type Props = { chosen: readonly string[]; nameOf: (driver: string) => string }

/** Takes the place of the compared drivers while one of them is still to be chosen. */
export function ChooseNote({ chosen: [left], nameOf }: Props) {
  return (
    <b role="status">
      {left
        ? `Press a driver in the list to compare with ${nameOf(left)}`
        : 'Press two drivers in the list to compare them'}
    </b>
  )
}
