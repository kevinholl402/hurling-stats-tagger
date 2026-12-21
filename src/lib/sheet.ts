/** Reads a pasted team sheet: one per line, or a match report list like "1. N Quaid (Effin); 2. S Finn, 3. D Morrissey". */
export function parseSheet(text: string): { players: { num: number; name: string }[]; numbered: boolean } {
  const tidy = (s: string) => s.replace(/\([^)]*\)?/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.,:;–-]+|[\s.,:;–-]+$/g, '')
  // Start a new line before each number that follows a separator, so run-on lists split up.
  const lines = text.replace(/([;,\t])\s*(?=#?\d{1,2}[\s.:)\-–])/g, '\n').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const players: { num: number; name: string }[] = []
  for (const line of lines) {
    const m = line.match(/^#?(\d{1,2})[\s.,:)\-–]+(.+)$/)
    const name = m && tidy(m[2])
    if (m && name) players.push({ num: Number(m[1]), name })
  }
  if (players.length) return { players, numbered: true }
  // No numbers at all: number them in the order given.
  const names = text.split(/[\r\n;,]+/).map(tidy).filter(n => /^\p{L}[\p{L}'’. -]+$/u.test(n) && n.split(' ').length <= 5)
  return { players: names.map((name, i) => ({ num: i + 1, name })), numbered: false }
}
