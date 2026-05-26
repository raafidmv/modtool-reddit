/**
 * Core NLP analysis engine for the Reddit Mod Analysis Tool.
 *
 * Fetches all comments for a post and runs:
 * 1. Text cleaning & tokenization
 * 2. Stop-word removal
 * 3. Porter stemming (lemmatization)
 * 4. Raw word frequency counting
 * 5. Upvote-weighted scoring
 * 6. Per-user breakdown
 * 7. NSFW risk scoring
 */

import { reddit } from '@devvit/web/server';
import { stem } from '../../shared/stemmer';
import { STOP_WORDS } from '../../shared/stopwords';
import { NSFW_WORDS } from '../../shared/nsfwWords';
import type {
  AnalysisResult,
  CommentData,
  FlameWarInfo,
  NsfwLevel,
  UserStat,
  WordStat,
} from '../../shared/types';
import type { T1, T3 } from '@devvit/shared-types/tid.js';

// ---------------------------------------------------------------------------
// Text processing helpers
// ---------------------------------------------------------------------------

/** Strip URLs, markdown formatting, punctuation; lowercase; split into tokens */
function tokenize(text: string): string[] {
  return (
    text
      // Remove URLs
      .replace(/https?:\/\/\S+/gi, '')
      // Remove Reddit markdown (bold, italic, links, code blocks)
      .replace(/\*{1,3}|_{1,3}|~~|`{1,3}|\[.*?\]\(.*?\)/g, '')
      // Remove subreddit / user mentions
      .replace(/r\/\w+|u\/\w+/gi, '')
      // Keep only letters and apostrophes (for contractions)
      .replace(/[^a-zA-Z']+/g, ' ')
      // Remove lone apostrophes
      .replace(/'\s|\s'/g, ' ')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !/^\d+$/.test(t))
  );
}

/** Returns true if the stemmed token is a meaningful word to count */
function isUseful(token: string): boolean {
  return !STOP_WORDS.has(token) && token.length >= 3;
}

// ---------------------------------------------------------------------------
// Aggregation helpers
// ---------------------------------------------------------------------------

type WordAccum = {
  word: string; // most-seen original form
  count: number;
  upvoteWeight: number;
  origForms: Record<string, number>;
};

function accumulateWords(
  tokens: string[],
  commentScore: number,
  accum: Map<string, WordAccum>
): void {
  const scoreContrib = Math.max(0, commentScore); // ignore downvoted contributions
  const uniqueInComment = new Set<string>();

  for (const raw of tokens) {
    if (!isUseful(raw)) continue;
    const stemmed = stem(raw);
    if (!isUseful(stemmed)) continue;

    // Update count map
    const entry = accum.get(stemmed) ?? {
      word: raw,
      count: 0,
      upvoteWeight: 0,
      origForms: {},
    };
    entry.count++;
    entry.origForms[raw] = (entry.origForms[raw] ?? 0) + 1;

    // Upvote weight: add score once per unique stem per comment
    if (!uniqueInComment.has(stemmed)) {
      entry.upvoteWeight += scoreContrib;
      uniqueInComment.add(stemmed);
    }

    // Track most common original form for display
    const maxForm = Object.entries(entry.origForms).sort((a, b) => b[1] - a[1])[0];
    if (maxForm) entry.word = maxForm[0];

    accum.set(stemmed, entry);
  }
}

function accumToWordStats(accum: Map<string, WordAccum>, limit: number): WordStat[] {
  return [...accum.entries()]
    .map(([stemmed, e]) => ({
      stem: stemmed,
      word: e.word,
      count: e.count,
      upvoteWeight: e.upvoteWeight,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

function computeNsfwScore(accum: Map<string, WordAccum>): number {
  let nsfwCount = 0;
  let totalCount = 0;

  for (const [stemmed, entry] of accum.entries()) {
    totalCount += entry.count;
    if (NSFW_WORDS.has(stemmed) || NSFW_WORDS.has(entry.word)) {
      nsfwCount += entry.count;
    }
  }

  if (totalCount === 0) return 0;
  return Math.min(100, Math.round((nsfwCount / totalCount) * 100));
}

function getNsfwLevel(score: number): NsfwLevel {
  if (score < 5) return 'safe';
  if (score < 15) return 'low';
  if (score < 30) return 'moderate';
  return 'high';
}

// ---------------------------------------------------------------------------
// Main analysis function
// ---------------------------------------------------------------------------

export async function analyzePost(postId: string): Promise<AnalysisResult> {
  // Devvit requires T3-prefixed IDs for posts
  const t3PostId = (postId.startsWith('t3_') ? postId : `t3_${postId}`) as T3;

  // 1. Fetch post metadata
  const post = await reddit.getPostById(t3PostId);

  // 2. Fetch top-level comments
  const rootCommentsFetched = await reddit
    .getComments({
      postId: t3PostId,
      limit: 500,
      pageSize: 100,
    })
    .all();

  // Recursively flatten the comment tree in memory to include all replies
  const flattenedComments: typeof rootCommentsFetched = [];
  function traverse(comments: typeof rootCommentsFetched) {
    for (const c of comments) {
      flattenedComments.push(c);
      if (c.replies && c.replies.children && c.replies.children.length > 0) {
        traverse(c.replies.children);
      }
    }
  }
  traverse(rootCommentsFetched);

  // 3. Filter and normalise comments
  const allComments: CommentData[] = flattenedComments
    .filter(
      (c) =>
        c.authorName &&
        c.body &&
        c.body !== '[deleted]' &&
        c.body !== '[removed]'
    )
    .map((c) => ({
      id: c.id,
      body: c.body,
      score: c.score ?? 0,
      author: c.authorName,
      parentId: c.parentId,
    }));

  // 4. Global word accumulation
  const globalAccum = new Map<string, WordAccum>();

  // 5. Per-user accumulation
  const userAccums = new Map<string, Map<string, WordAccum>>();
  const userComments = new Map<string, CommentData[]>();

  for (const comment of allComments) {
    const tokens = tokenize(comment.body);

    // Global
    accumulateWords(tokens, comment.score, globalAccum);

    // Per-user
    const username = comment.author;
    if (!userAccums.has(username)) {
      userAccums.set(username, new Map());
      userComments.set(username, []);
    }
    accumulateWords(tokens, comment.score, userAccums.get(username)!);
    userComments.get(username)!.push(comment);
  }

  // 6. Build global stats
  const globalTopWords = accumToWordStats(globalAccum, 30);
  const upvoteTopWords = [...globalAccum.entries()]
    .map(([stemmed, e]) => ({
      stem: stemmed,
      word: e.word,
      count: e.count,
      upvoteWeight: e.upvoteWeight,
    }))
    .sort((a, b) => b.upvoteWeight - a.upvoteWeight)
    .slice(0, 30);

  const nsfwScore = computeNsfwScore(globalAccum);

  // 7. Build per-user stats
  const users: UserStat[] = [];

  for (const [username, accum] of userAccums.entries()) {
    const comments = userComments.get(username) ?? [];
    const totalWordCount = [...accum.values()].reduce((s, e) => s + e.count, 0);
    const userNsfwScore = computeNsfwScore(accum);

    users.push({
      username,
      commentCount: comments.length,
      totalWordCount,
      topWords: accumToWordStats(accum, 10),
      nsfwScore: userNsfwScore,
      comments,
    });
  }  // Sort users by NSFW score desc, then by comment count desc
  users.sort((a, b) => b.nsfwScore - a.nsfwScore || b.commentCount - a.commentCount);

  // 8. Detect Flame Wars (Nested reply arguments)
  const commentsMap = new Map<string, CommentData>();
  for (const c of allComments) {
    commentsMap.set(c.id, c);
  }

  const commentDepths = new Map<string, number>();
  function getDepth(commentId: string): number {
    if (commentDepths.has(commentId)) return commentDepths.get(commentId)!;
    const c = commentsMap.get(commentId);
    if (!c) return 0;

    if (c.parentId.startsWith('t3_')) {
      commentDepths.set(commentId, 0);
      return 0;
    }

    const parentIdStr = c.parentId.replace('t1_', '');
    const depth = getDepth(parentIdStr) + 1;
    commentDepths.set(commentId, depth);
    return depth;
  }

  // Pre-calculate all depths
  for (const c of allComments) {
    getDepth(c.id);
  }

  const rootComments = allComments.filter((c) => commentDepths.get(c.id) === 0);
  const descendantsByRoot = new Map<string, CommentData[]>();

  function getRootCommentId(commentId: string): string | null {
    const c = commentsMap.get(commentId);
    if (!c) return null;
    if (c.parentId.startsWith('t3_')) {
      return c.id;
    }
    const parentIdStr = c.parentId.replace('t1_', '');
    return getRootCommentId(parentIdStr);
  }

  for (const c of allComments) {
    const depth = commentDepths.get(c.id) ?? 0;
    if (depth > 0) {
      const rootId = getRootCommentId(c.id);
      if (rootId) {
        if (!descendantsByRoot.has(rootId)) {
          descendantsByRoot.set(rootId, []);
        }
        descendantsByRoot.get(rootId)!.push(c);
      }
    }
  }

  const flameWars: FlameWarInfo[] = [];

  for (const root of rootComments) {
    const descendants = descendantsByRoot.get(root.id) ?? [];
    if (descendants.length === 0) continue;

    const maxDepth = Math.max(...descendants.map((d) => commentDepths.get(d.id) ?? 0));
    const commentCount = descendants.length;
    const uniqueAuthorsSet = new Set(descendants.map((d) => d.author));
    const uniqueAuthors = uniqueAuthorsSet.size;
    const averageScore = descendants.reduce((acc, d) => acc + d.score, 0) / commentCount;

    let toxicWords = 0;
    let totalWords = 0;
    for (const d of descendants) {
      const tokens = tokenize(d.body);
      totalWords += tokens.length;
      for (const t of tokens) {
        const stemmed = stem(t);
        if (NSFW_WORDS.has(stemmed) || NSFW_WORDS.has(t)) {
          toxicWords++;
        }
      }
    }

    const rootTokens = tokenize(root.body);
    totalWords += rootTokens.length;
    for (const t of rootTokens) {
      const stemmed = stem(t);
      if (NSFW_WORDS.has(stemmed) || NSFW_WORDS.has(t)) {
        toxicWords++;
      }
    }

    const nsfwScore = totalWords === 0 ? 0 : Math.min(100, Math.round((toxicWords / totalWords) * 100));

    // Calculate risk
    const depthFactor = Math.min(100, maxDepth * 25);
    const activityFactor = Math.min(100, commentCount * 15);
    const toxicityFactor = Math.min(100, nsfwScore * 5);
    let riskScore = Math.round(0.3 * depthFactor + 0.3 * activityFactor + 0.4 * toxicityFactor);

    if (uniqueAuthors === 2 && commentCount >= 3) {
      riskScore += 25;
    }
    if (averageScore <= 0) {
      riskScore += 15;
    }

    riskScore = Math.min(100, riskScore);

    if (riskScore >= 40 || (commentCount >= 5 && maxDepth >= 3)) {
      flameWars.push({
        rootCommentId: root.id,
        rootAuthor: root.author,
        rootBody: root.body,
        maxDepth,
        commentCount,
        uniqueAuthors,
        averageScore: Math.round(averageScore * 10) / 10,
        nsfwScore,
        riskScore,
        participants: Array.from(uniqueAuthorsSet),
        descendantCommentIds: descendants.map((d) => d.id),
      });
    }
  }

  flameWars.sort((a, b) => b.riskScore - a.riskScore);

  return {
    postId,
    postTitle: post.title,
    totalComments: allComments.length,
    uniqueUsers: users.length,
    globalTopWords,
    upvoteTopWords,
    nsfwScore,
    nsfwLevel: getNsfwLevel(nsfwScore),
    users,
    flameWars,
    analyzedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Comment removal helper
// ---------------------------------------------------------------------------

export async function removeComment(commentId: string): Promise<void> {
  const t1Id = (commentId.startsWith('t1_') ? commentId : `t1_${commentId}`) as T1;
  await reddit.remove(t1Id, false);
}
