/**
 * Curated list of NSFW/harassment/explicit keywords used for risk scoring.
 * These are stemmed to their base forms so they match after lemmatization.
 * Intentionally not exhaustive — mods can extend this in future versions.
 */
export const NSFW_WORDS = new Set<string>([
  // Slurs and hate speech (stems)
  'slur', 'nigger', 'nigga', 'faggot', 'fag', 'dyke', 'kike', 'spic',
  'chink', 'gook', 'wetback', 'tranny', 'retard', 'cunt', 'bitch',
  // Explicit sexual content (stems)
  'fuck', 'fuckin', 'fucking', 'fucker', 'sex', 'porn', 'nude', 'naked',
  'boob', 'tit', 'ass', 'butt', 'dick', 'cock', 'pussy', 'vagina', 'penis',
  'breast', 'nipple', 'horny', 'masturbat', 'orgasm', 'cum', 'creampie',
  'blowjob', 'handjob', 'anal', 'dildo', 'vibrator',
  // Violence & threats
  'kill', 'murder', 'rape', 'stab', 'shoot', 'bomb', 'terrorist', 'terror',
  'suicide', 'hang', 'attack', 'harm', 'hurt', 'destroy', 'threat', 'threaten',
  'die', 'dead', 'death',
  // Drug references
  'weed', 'cocaine', 'heroin', 'meth', 'ecstasy', 'mdma', 'lsd', 'shroom',
  'overdose', 'drug', 'dealer', 'smuggl',
  // General explicit
  'shit', 'bastard', 'whore', 'slut', 'hoe', 'pimp', 'pedo', 'pedophil',
]);
