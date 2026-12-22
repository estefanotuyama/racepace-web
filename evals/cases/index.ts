import { behaviour } from './behaviour'
import type { Case } from './case'
import { racing } from './racing'

export { type Case, type Check, GROUPS, type Group, type Place } from './case'

export const cases: Case[] = [...racing, ...behaviour]
