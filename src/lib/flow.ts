// How the score unfolded: running score, lead, and runs of unanswered scores.
import type { Half, Match, MatchEvent, TeamId } from './types'
import { isScore } from './stats'

export interface FlowScore {
  e: MatchEvent
  team: TeamId
  /** Minutes from the start of the match, with the 2nd half drawn straight after the 1st. */
  min: number
  a: number
  b: number
}

export interface Flow {
  scores: FlowScore[]
  /** Where the 2nd half starts and the chart ends, in the same minutes. */
  halfAt: number
  end: number
  biggestLead: { team: TeamId; by: number } | null
  /** Most points in a row without reply. */
  bestRun: { team: TeamId; points: number; scores: number } | null
  leadChanges: number
  /** Points for each team in each 10 minutes of each half. */
  spells: { half: Half; label: string; a: number; b: number }[]
}

const worth = (e: MatchEvent) => (e.action === 'Goal' ? 3 : 1)

export function matchFlow(match: Match): Flow {
  // Minutes into the half: from the throw-in if it was marked, else from the first tag.
  const start = (h: Half) => match.throwIn?.[h] ?? Math.min(...match.events.filter(e => e.half === h).map(e => e.t), Infinity)
  const into = (e: MatchEvent) => Math.max(0, (e.t - start(e.half)) / 60)
  const length = (h: Half) => Math.max(30, Math.ceil(Math.max(0, ...match.events.filter(e => e.half === h).map(into)) / 5) * 5)
  const halfAt = length(1)
  const second = match.events.some(e => e.half === 2)

  const sorted = match.events.filter(e => isScore(e) && e.team).sort((x, y) => x.half - y.half || x.t - y.t)
  const scores: FlowScore[] = []
  let a = 0, b = 0, leadChanges = 0
  let leader = null as TeamId | null
  let biggestLead = null as Flow['biggestLead'], bestRun = null as Flow['bestRun']
  let run = null as Flow['bestRun']
  for (const e of sorted) {
    const team = e.team as TeamId, pts = worth(e)
    if (team === 'A') a += pts
    else b += pts
    scores.push({ e, team, min: into(e) + (e.half === 2 ? halfAt : 0), a, b })
    run = run?.team === team ? { team, points: run.points + pts, scores: run.scores + 1 } : { team, points: pts, scores: 1 }
    if (!bestRun || run.points > bestRun.points) bestRun = run
    const by = Math.abs(a - b), ahead: TeamId | null = a > b ? 'A' : b > a ? 'B' : null
    if (ahead) {
      if (leader && leader !== ahead) leadChanges++
      leader = ahead
      if (!biggestLead || by > biggestLead.by) biggestLead = { team: ahead, by }
    }
  }

  const spells: Flow['spells'] = []
  for (const h of (second ? [1, 2] : [1]) as Half[]) {
    for (let from = 0; from < length(h); from += 10) {
      const last = from + 10 >= length(h)
      const mine = sorted.filter(e => e.half === h && into(e) >= from && (last || into(e) < from + 10))
      const sum = (t: TeamId) => mine.filter(e => e.team === t).reduce((n, e) => n + worth(e), 0)
      spells.push({ half: h, label: last ? `${from} min to the end` : `${from} to ${from + 10} min`, a: sum('A'), b: sum('B') })
    }
  }
  return { scores, halfAt, end: second ? halfAt + length(2) : halfAt, biggestLead, bestRun, leadChanges, spells }
}
