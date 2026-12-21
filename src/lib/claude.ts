// Optional: Claude reads calls the built-in reader could not work out.
// Runs in the browser with the user's own Anthropic API key, kept only in this browser.
import Anthropic from '@anthropic-ai/sdk'
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema'
import type { Action, Match, MatchEvent, TeamId } from './types'
import { ACTIONS, LIMITED, PUCK_RESULTS, SHOTS, SOURCES } from './types'
import type { Taught } from './parse'
import { tracked } from './parse'

const KEY = 'hurling-stats-tagger.claude.v1'

export interface ClaudeSettings { apiKey: string; on: boolean }

export function loadClaude(): ClaudeSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (s && typeof s.apiKey === 'string') return { apiKey: s.apiKey, on: !!s.on }
  } catch { /* ignore */ }
  return { apiKey: '', on: false }
}
export function saveClaude(s: ClaudeSettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* ignore */ }
}

export const CLAUDE_FLAG = "Claude's best guess. Check it."

/** Flags the built-in reader adds when it could not fully read a call. */
export function needsReading(e: MatchEvent): boolean {
  if (!e.said || e.origin !== 'voice') return false
  return e.flags.some(f => /Name heard|Number heard|No player|Could not work out|Two players|isn't on the team sheet/.test(f))
}

const SCHEMA = {
  type: 'object',
  properties: {
    team: { type: ['string', 'null'], enum: ['A', 'B', null], description: 'Team letter, or null if it cannot be told' },
    num: { type: ['integer', 'null'], description: 'Jersey number from the team sheet, or null' },
    action: { type: ['string', 'null'], enum: [...ACTIONS, null] },
    detail: { type: 'string', enum: [...SOURCES, ...PUCK_RESULTS, ''], description: 'For shots: where from. For puckouts: Won or Lost. Otherwise empty.' },
    confident: { type: 'boolean', description: 'True only if the call clearly means this' },
  },
  required: ['team', 'num', 'action', 'detail', 'confident'],
  additionalProperties: false,
} as const

const SYSTEM = `You read short spoken calls logged by a hurling stats tagger while watching a match video. The words come from a speech recogniser that often mishears, especially Irish names (Gearóid can come out as "Garrett", Tadhg as "tiger", Cian as "keen", Ó hAilpín as "halpin") and call words ("pint" for point, "hawk" for hook, "pocket" for puckout).
A call is normally: a player (surname, first name or jersey number) or a team name, then what happened, sometimes with where a shot came from (free, 65, sideline, penalty) or a puckout result (won, lost).
Work out what the tagger most likely said, using the team sheets. Pick only players and actions that are listed. If a team is tracked at team level only, give the team with num null and only the actions listed for it. If you cannot tell, use null rather than guessing, and set confident to false unless the meaning is clear.`

function sheet(match: Match): string {
  return (['A', 'B'] as TeamId[]).map(t => {
    const tm = match.teams[t]
    const full = tracked(match, t)
    const players = full ? tm.players.filter(p => p.name.trim()).map(p => `${p.num} ${p.name}`).join('; ') : ''
    return `Team ${t}: ${tm.name} (${tm.short}). ${full ? `Tracked in full. Players: ${players || 'numbers only'}.` : `Team level only. Actions allowed: ${LIMITED.join(', ')}.`}`
  }).join('\n')
}

export interface ClaudeRead { team: TeamId | null; num: number | null; action: Action | null; detail: string; confident: boolean }

/** Asks Claude what a misheard call meant. Returns null if it could not help. */
export async function readCall(apiKey: string, match: Match, said: string, taught: Taught[], alts: string[] = []): Promise<ClaudeRead | null> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  const words = taught.length ? `\nWords this tagger has taught the app: ${taught.map(t => `"${t.heard}" means "${t.meant}"`).join('; ')}.` : ''
  const others = alts.length ? `\nIts other guesses, best first: ${alts.map(a => `"${a}"`).join(', ')}.` : ''
  const msg = await client.beta.messages.parse({
    model: 'claude-opus-5-6',
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: jsonSchemaOutputFormat(SCHEMA) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `${sheet(match)}${words}\n\nThe recogniser heard: "${said}"${others}` }],
  })
  // Refused, or an answer that never fitted the format: leave the call for the person to check.
  if (msg.stop_reason === 'refusal' || (msg.stop_reason as string) === 'schema_enforcement_failed') return null
  const r = msg.parsed_output as ClaudeRead | null
  if (!r) return null
  // Keep only answers that fit the match.
  const team = r.team === 'A' || r.team === 'B' ? r.team : null
  let num = typeof r.num === 'number' ? r.num : null
  if (team && (!tracked(match, team) || !match.teams[team].players.some(p => p.num === num))) num = null
  const allowed = team && !tracked(match, team) ? LIMITED : ACTIONS
  const action = r.action && allowed.includes(r.action) ? r.action : null
  const detail = action && SHOTS.includes(action) ? ((SOURCES as readonly string[]).includes(r.detail) ? r.detail : 'Play') : action === 'Puckout' ? ((PUCK_RESULTS as readonly string[]).includes(r.detail) ? r.detail : 'Won') : ''
  if (!action && num === null) return null
  return { team, num, action, detail, confident: !!r.confident && !!action }
}

/** A short message for an error from the API. */
export function claudeError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'Claude: the API key was not accepted. Check it in Setup.'
  if (e instanceof Anthropic.PermissionDeniedError) return 'Claude: this API key is not allowed to use that model.'
  if (e instanceof Anthropic.RateLimitError) return 'Claude: too many requests just now. It will try the next call.'
  if (e instanceof Anthropic.APIConnectionError) return 'Claude: no internet connection.'
  if (e instanceof Anthropic.APIError) return `Claude: problem reading the call (${e.status ?? 'error'}).`
  return 'Claude: problem reading the call.'
}
