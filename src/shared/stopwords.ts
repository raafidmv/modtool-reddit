/**
 * English stop words + Reddit-specific noise tokens.
 * Used to filter out meaningless words before word frequency analysis.
 */
export const STOP_WORDS = new Set<string>([
  // Articles & determiners
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his',
  'her', 'its', 'our', 'their', 'which', 'what', 'who', 'whom', 'whose',
  // Prepositions
  'in', 'on', 'at', 'by', 'for', 'with', 'about', 'against', 'between',
  'into', 'through', 'during', 'before', 'after', 'above', 'below', 'to',
  'from', 'up', 'down', 'of', 'off', 'over', 'under', 'again', 'further',
  'then', 'once', 'out', 'around', 'per',
  // Conjunctions
  'and', 'or', 'but', 'so', 'yet', 'both', 'either', 'neither', 'nor',
  'not', 'only', 'whether', 'if', 'although', 'though', 'while', 'because',
  'since', 'until', 'when', 'where', 'as', 'than',
  // Pronouns
  'i', 'me', 'we', 'us', 'you', 'he', 'him', 'she', 'it', 'they', 'them',
  'myself', 'yourself', 'himself', 'herself', 'itself', 'ourselves',
  'yourselves', 'themselves',
  // Verbs (common auxiliaries)
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
  'had', 'having', 'do', 'does', 'did', 'doing', 'will', 'would', 'shall',
  'should', 'may', 'might', 'must', 'can', 'could', 'ought', 'need', 'dare',
  // Common adverbs & function words
  'no', 'nor', 'not', 'also', 'just', 'more', 'most', 'other', 'some',
  'such', 'own', 'same', 'too', 'very', 'few', 'much', 'many', 'any',
  'each', 'every', 'all', 'both', 'half', 'either', 'here', 'there',
  'now', 'how', 'why', 'when', 'where', 'who', 'thus', 'hence', 'else',
  'however', 'therefore', 'nevertheless', 'already', 'still', 'even',
  'never', 'always', 'often', 'usually', 'sometimes', 'maybe', 'perhaps',
  'well', 'really', 'actually', 'literally', 'basically', 'specifically',
  // Reddit-specific noise
  'deleted', 'removed', 'edit', 'edited', 'update', 'updated', 'op',
  'lol', 'lmao', 'lmfao', 'wtf', 'omg', 'afaik', 'imo', 'imho', 'tbh',
  'afaict', 'tldr', 'ngl', 'irl', 'irl', 'nah', 'yeah', 'yep', 'yup',
  'nope', 'ok', 'okay', 'ah', 'oh', 'uh', 'uhh', 'hmm', 'hm',
  // Short noise
  'hi', 'hey', 'hello', 'bye', 'yes', 'no', 'please', 'thank', 'thanks',
  'welcome', 'sorry', 'lol', 'haha', 'hehe', 'wow',
  // Numbers as words
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'hundred', 'thousand', 'million',
]);
