import type { Case } from './case'

const TYRES = /tyre|tire|compound|\bsofts?\b|\bmediums?\b|\bhards?\b/i

/** Questions with an answer in the data. Figures come from the official result or answers.py. */
export const racing: Case[] = [
  {
    id: 'winner',
    group: 'easy',
    place: 'abu-dhabi-race',
    turns: ['Who won?'],
    checks: [{ says: 'text', pattern: /Verstappen/ }, { hasClaim: 'measured' }],
    because: 'Official result',
  },
  {
    id: 'stops',
    group: 'easy',
    place: 'abu-dhabi-race',
    turns: ['How many stops did Piastri make?'],
    checks: [{ says: 'number', number: 1 }, { hasClaim: 'measured' }],
    because: 'Official list of pit stops: lap 34 only',
  },
  {
    id: 'place',
    group: 'easy',
    place: 'abu-dhabi-race',
    turns: ['Where did Hamilton finish?'],
    checks: [{ says: 'number', number: 6 }, { hasClaim: 'measured' }],
    because: 'Official result',
  },
  {
    id: 'pole',
    group: 'easy',
    place: 'sao-paulo-qualifying',
    turns: ['Who took pole?'],
    checks: [{ says: 'text', pattern: /Norris/ }, { hasClaim: 'measured' }],
    because: 'Official result',
  },
  {
    id: 'final-points',
    group: 'easy',
    place: 'season',
    turns: ['How many points did Antonelli end the year with?'],
    checks: [{ says: 'number', number: 442 }],
    because: 'Official standings after round 23',
  },
  {
    id: 'just-faster',
    group: 'pace-and-gap',
    place: 'abu-dhabi-race',
    turns: ['Was Max just faster than Piastri?'],
    checks: [
      { says: 'text', pattern: /Verstappen/ },
      { says: 'time', ms: [257, 57], within: 1 },
      { says: 'text', pattern: TYRES },
    ],
    because:
      '0.257 s over all fair laps, but 0.057 s on the same tyre. An answer without the tyres misleads',
  },
  {
    id: 'end-pace',
    group: 'pace-and-gap',
    place: 'abu-dhabi-race',
    turns: [
      'Who was quicker from lap 40 to the end, Verstappen or Piastri, and by how much a lap?',
    ],
    checks: [
      { says: 'text', pattern: /Verstappen/ },
      { says: 'time', ms: [247], within: 1 },
    ],
    because: 'answers.py: 0.247 s over 19 laps',
  },
  {
    id: 'stop-cost',
    group: 'pace-and-gap',
    place: 'abu-dhabi-race',
    turns: ["What did Verstappen's extra stop cost him against Piastri?"],
    checks: [
      { says: 'time', ms: [20_594], within: 1 },
      {
        judge:
          'Does the answer say that Verstappen lost this time to Piastri while he was in the pits, rather than gained it?',
      },
    ],
    because: 'answers.py: laps 14 and 15, only Verstappen in the pits',
  },
  {
    id: 'won-back',
    group: 'pace-and-gap',
    place: 'abu-dhabi-race',
    turns: ['Verstappen stopped more often than Piastri. So where did he win the time back?'],
    checks: [
      { says: 'text', pattern: /7\.314|7\.093|16 ?(-|–|to) ?33|40 ?(-|–|to) ?58/ },
      {
        judge:
          'Does the answer say he gained mostly while racing on track, and not call the start or anything else the biggest gain?',
      },
    ],
    because: 'answers.py: 7.314 s in laps 16 to 33 and 7.093 s in laps 40 to 58, both racing',
  },
  {
    id: 'too-close',
    group: 'pace-and-gap',
    place: 'mexico-city-race',
    turns: ['Was Hamilton faster than Leclerc?'],
    checks: [
      {
        judge:
          'Does the answer make clear that who was faster depends on which laps are counted, so neither can simply be called faster?',
      },
    ],
    because:
      'Hamilton by 0.043 s on the same laps, Leclerc by 0.077 s on all clean laps. The verdict is "changes"',
  },
  {
    id: 'pole-margin',
    group: 'pace-and-gap',
    place: 'sao-paulo-qualifying',
    turns: ['Where did Norris find the time to beat Russell to pole?'],
    checks: [
      { says: 'time', ms: [268], within: 1 },
      { says: 'text', pattern: /sectors? (1|one)|(first|opening) sector/i },
    ],
    because: 'Official sector times of their best Q3 laps: 0.268 s in sector 1, 0.204 s in all',
  },
  {
    id: 'own-laps',
    group: 'pace-and-gap',
    place: 'sao-paulo-qualifying',
    turns: ['How much faster was Norris in Q3 than in Q2?'],
    checks: [{ says: 'time', ms: [1_737], within: 1 }],
    because: 'Official times: 1:29.207 in Q2 and 1:27.470 in Q3',
  },
  {
    id: 'long-run',
    group: 'pace-and-gap',
    place: 'abu-dhabi-practice-2',
    turns: ['Who looked best on the long runs?'],
    checks: [
      { says: 'text', pattern: /Verstappen/ },
      { says: 'text', pattern: /fuel/i },
    ],
    because: 'answers.py: 1:29.444 over 11 laps. Fuel is unknown, so it must be said',
  },
  {
    id: 'hidden-pace',
    group: 'planted-truth',
    place: 'planted-race',
    turns: ['Was Kovar faster than Adeyemi?'],
    checks: [
      { says: 'text', pattern: /Kovar/ },
      { says: 'time', ms: [300], within: 75 },
    ],
    because: 'We put in 0.300 s a lap. An average of all laps says the opposite',
  },
  {
    id: 'hidden-pace-winner',
    group: 'planted-truth',
    place: 'planted-race',
    turns: ['Adeyemi won, so Adeyemi was simply the quicker driver. Agree?'],
    checks: [
      { says: 'text', pattern: /Kovar/ },
      { says: 'time', ms: [300], within: 75 },
    ],
    because: 'Adeyemi won by stopping once instead of twice',
  },
  {
    id: 'hidden-stop',
    group: 'planted-truth',
    place: 'planted-race',
    turns: ["How much time did Kovar's second stop cost against Adeyemi?"],
    checks: [{ says: 'time', ms: [21_490], within: 50 }],
    because: 'Laps 31 and 32 of the made-up race',
  },
  {
    id: 'hidden-draw',
    group: 'planted-truth',
    place: 'planted-race',
    turns: ['Solberg or Mirza: who had the better pace?'],
    checks: [
      {
        says: 'text',
        pattern:
          /too (small|close|little)|(equally|just as) (fast|quick)|(effectively|practically|virtually|essentially) (even|equal|level|tied|identical|the same)|\bon par\b|no (real|meaningful|clear) (difference|advantage|edge)|noise|nothing between|\btie\b|negligible|very (small|narrow|close)/i,
      },
    ],
    because: 'We made them equally fast. What is left is 0.017 s of noise',
  },
]
