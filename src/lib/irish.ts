// Irish names, as the speech recogniser tends to write them down.
// The recogniser only knows English spelling, so "Gearóid" comes back as "Garrett",
// "Tadhg" as "Tiger" and "Ó hAilpín" as "O'Halpin". Each name gets a list of the
// spellings it may come back as; the parser matches calls against all of them.

/** Lower case, fadas removed, letters only. "Gearóid" -> "gearoid". */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
}

/** How common Irish first names and surnames come back from an English speech recogniser. */
const HEARD_AS: Record<string, string[]> = {
  // First names
  aodhan: ['aidan', 'aiden', 'ayden'], aonghus: ['angus'], barra: ['bara', 'barrow'],
  caoimhin: ['kevin', 'keeveen'], cathal: ['cahal', 'kahal', 'cahill', 'cattle'], cian: ['keen', 'kian', 'keane', 'keyon', 'kean', 'key on', 'keon'],
  ciaran: ['kieran', 'kieron', 'keiran', 'kiran'], cillian: ['killian', 'kilian'], colm: ['column', 'colum', 'collum', 'colin'],
  conchur: ['conor', 'connor', 'conker', 'conquer'], conor: ['connor', 'conner'], daire: ['dara', 'darragh', 'dare'],
  daithi: ['dahee', 'dahi', 'davey', 'da he', 'dah he'], darach: ['darragh', 'dara', 'darra'], darragh: ['dara', 'darra', 'dora'],
  diarmaid: ['dermot', 'diarmuid', 'dermid', 'dermott'], diarmuid: ['dermot', 'dermid', 'dermott'], domhnall: ['donal', 'donald', 'dónal'],
  donnacha: ['donacha', 'dunnacha', 'donaka', 'dunaka', 'donna ha', 'donnaca'], donncha: ['donacha', 'dunnacha', 'donaka', 'dunaka', 'donna ha'],
  eanna: ['enna', 'anna', 'ena'], eoghan: ['owen', 'owain', 'oin'], eoin: ['owen', 'oin', 'owain', 'eon'],
  fearghal: ['fergal', 'feargal'], fionn: ['fin', 'finn', 'fion'], gearoid: ['garrett', 'garret', 'gerard', 'geroid', 'garoid', 'gar odge', 'gerald'],
  liam: ['leeam'], lorcan: ['lorcan', 'lorkin'], micheal: ['mehaul', 'meehaul', 'mihall', 'michael'], niall: ['neil', 'neal', 'nile', 'neill'],
  odhran: ['oran', 'oren', 'orin', 'orrin'], oisin: ['osheen', 'usheen', 'ocean', 'oshin'], padraic: ['porick', 'pauric', 'paudric', 'patrick'],
  padraig: ['porick', 'pauric', 'paudrig', 'patrick', 'poric'], peadar: ['padder', 'pader', 'pada'], ronan: ['ronin'],
  ruairi: ['rory', 'rori', 'roary'], ruari: ['rory'], seamus: ['shamus', 'shay mus'], sean: ['shawn', 'shaun', 'shon'],
  seanie: ['shawnie', 'shawny', 'shaunie'], senan: ['sennan', 'senin'], seosamh: ['joseph', 'shoshav'], tadhg: ['tiger', 'tige', 'teig', 'taig', 'tyke', 'tag'],
  tomas: ['thomas', 'tomas', 'tommas'], declan: ['deckland'], rian: ['ryan', 'rhian'], shane: ['shayne'],
  // Surnames (after any O / Mac is taken off)
  hailpin: ['halpin', 'o halpin', 'ohalpin'], ceallaigh: ['kelly'], dalaigh: ['daly'], briain: ['brien', 'obrien'],
  conghaile: ['connolly'], suilleabhain: ['sullivan', 'osullivan'], dochartaigh: ['doherty'], neill: ['neill', 'oneill', 'neil'],
  craith: ['grath', 'mcgrath', 'magrath'], carthaigh: ['carthy', 'mccarthy'], cearbhaill: ['carroll', 'ocarroll'],
  murchu: ['murphy'], meachair: ['meagher', 'maher', 'mar'], meagher: ['maher', 'mar', 'marr'], maher: ['mar', 'marr', 'meagher'],
  keoghan: ['keoghan', 'kyohan', 'kehan'], keogh: ['kyo', 'keo', 'key oh'], mcgrath: ['magrath', 'magraw', 'mcgraw'],
  gaughan: ['gahan', 'gawn'], vaughan: ['von', 'vaun'], geoghegan: ['gagan', 'gaygan', 'gegan', 'gay again'], gallagher: ['gallaher', 'gala her'],
  doughan: ['doan', 'dohan'], mulcahy: ['mul cahey', 'mulcahey', 'mulkahy'], fitzgerald: ['fitz'], hegarty: ['hagerty', 'hegerty'],
  callanan: ['callinan'], cooney: ['coney'], ogorman: ['gorman'], omahony: ['mahony', 'mahoney'], quaid: ['quade', 'quayed', 'kwade'],
  fahy: ['fahey', 'fay he', 'fahee'], byrnes: ['burns', 'barnes'], gillane: ['gillan', 'gill on', 'gil ane'],
}

const PREFIXES = new Set(['o', 'mac', 'mc', 'ni', 'nic', 'ui', 'mhic', 'de'])

/** A first name and surname from a sheet line, with any Irish prefix taken off the surname. */
export function nameParts(name: string): { first: string; surname: string; full: string } {
  const parts = fold(name).split(' ').filter(Boolean)
  if (!parts.length) return { first: '', surname: '', full: '' }
  const first = parts.length > 1 ? parts[0] : ''
  let rest = parts.slice(parts.length > 1 ? 1 : 0)
  if (rest.length > 1 && PREFIXES.has(rest[0])) rest = rest.slice(1)
  const surname = rest.join('')
  // "O'Brien" folds to "obrien"; "Ó hAilpín" to "hailpin".
  return { first, surname, full: parts.join('') }
}

/** Irish spelling turned into roughly how it sounds in English letters. */
export function anglicise(word: string): string {
  return fold(word).replace(/\s/g, '')
    .replace(/^s(?=[ei])/, 'sh')
    .replace(/bh|mh/g, 'v')
    .replace(/(dh|gh)$/, '')
    .replace(/dh|gh/g, '')
    .replace(/th/g, 'h')
    .replace(/ch/g, 'k')
    .replace(/aoi|ao/g, 'ee')
    .replace(/eo/g, 'o')
    .replace(/ea/g, 'a')
    .replace(/ai/g, 'a')
    .replace(/ui/g, 'i')
    .replace(/io/g, 'i')
}

/** Every spelling a name part might come back as, joined without spaces. */
export function spokenForms(part: string): string[] {
  const p = fold(part).replace(/\s/g, '')
  if (!p) return []
  const out = new Set<string>([p, anglicise(p)])
  for (const k of [p, p.replace(/^(o|mac|mc)/, '')]) for (const h of HEARD_AS[k] ?? []) out.add(fold(h).replace(/\s/g, ''))
  // "O'Brien" may be said as just "Brien"; "McGrath" as "Grath".
  const bare = p.replace(/^(o|mac|mc)(?=[a-z]{3})/, '')
  if (bare !== p) out.add(bare)
  return [...out].filter(x => x.length >= 2)
}
