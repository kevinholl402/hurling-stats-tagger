export type TeamId = 'A' | 'B'
export type Half = 1 | 2

export interface Player {
  num: number
  name: string
}

export interface Team {
  name: string
  short: string
  color: string
  players: Player[]
}

export type Action =
  | 'Point' | 'Goal' | 'Wide' | 'Saved' | 'Short' | 'Post'
  | 'Puckout' | 'Turnover won' | 'Turnover lost' | 'Hook' | 'Block' | 'Tackle'
  | 'Free won' | 'Free conceded' | 'Save' | 'Yellow card' | 'Black card' | 'Red card'

export const SHOTS: Action[] = ['Point', 'Goal', 'Wide', 'Saved', 'Short', 'Post']
export const ACTIONS: Action[] = [
  ...SHOTS, 'Puckout', 'Turnover won', 'Turnover lost', 'Hook', 'Block', 'Tackle',
  'Free won', 'Free conceded', 'Save', 'Yellow card', 'Black card', 'Red card',
]
/** The limited set kept for a team that is only tracked at team level. */
export const LIMITED: Action[] = ['Point', 'Goal', 'Wide', 'Puckout']
export const SOURCES = ['Play', 'Free', '65', 'Sideline', 'Penalty'] as const
export const PUCK_RESULTS = ['Won', 'Lost'] as const

export interface MatchEvent {
  id: string
  half: Half
  /** Seconds into the video. */
  t: number
  team: TeamId | null
  /** Jersey number, or null for a team-level event. */
  num: number | null
  action: Action | null
  /** Shot source (Play, Free...) or puckout result (Won, Lost). */
  detail: string
  /** Metres from the left end line and the top sideline, as drawn. */
  x: number | null
  y: number | null
  said: string
  /** The mic's other guesses for a call that could not be read cleanly. */
  alts?: string[]
  origin: 'voice' | 'button' | 'manual'
  flags: string[]
}

export interface Match {
  id: string
  name: string
  date: string
  teams: Record<TeamId, Team>
  track: TeamId | 'both'
  /** True when team A attacks the right-hand goal in the 1st half. */
  aRightFirst: boolean
  videoName: string
  /** A YouTube link, kept with the match so it reopens without choosing a file. */
  videoUrl?: string
  /** Video time (seconds) of the throw-in for each half, so tags show the match clock. */
  throwIn?: Partial<Record<Half, number>>
  events: MatchEvent[]
}

export const PITCH_L = 145
export const PITCH_W = 90
