/**
 * Shared types for the Reddit Mod Analysis Tool.
 * Used by both server (analysis engine) and client (dashboard UI).
 */

export type WordStat = {
  /** The stemmed base form of the word */
  stem: string;
  /** An example readable form (the most common original form seen) */
  word: string;
  /** Raw occurrence count across all comments */
  count: number;
  /** Sum of upvotes from comments this word appeared in (floored at 0) */
  upvoteWeight: number;
};

export type CommentData = {
  id: string;
  body: string;
  /** Reddit score (upvotes - downvotes) */
  score: number;
  author: string;
  parentId: string;
};

export type UserStat = {
  username: string;
  commentCount: number;
  totalWordCount: number;
  /** Top 10 words by frequency for this user */
  topWords: WordStat[];
  /** NSFW risk score 0–100 */
  nsfwScore: number;
  /** Raw comments so mods can review + remove */
  comments: CommentData[];
};

export type NsfwLevel = 'safe' | 'low' | 'moderate' | 'high';

export type FlameWarInfo = {
  rootCommentId: string;
  rootAuthor: string;
  rootBody: string;
  maxDepth: number;
  commentCount: number;
  uniqueAuthors: number;
  averageScore: number;
  nsfwScore: number;
  riskScore: number;
  participants: string[];
  descendantCommentIds: string[];
};

export type AnalysisResult = {
  postId: string;
  postTitle: string;
  totalComments: number;
  uniqueUsers: number;
  /** Top 30 words by raw frequency, post-wide */
  globalTopWords: WordStat[];
  /** Top 30 words by upvote-weighted score, post-wide */
  upvoteTopWords: WordStat[];
  /** Overall post NSFW risk score 0–100 */
  nsfwScore: number;
  nsfwLevel: NsfwLevel;
  /** Per-user analysis, sorted by NSFW score desc */
  users: UserStat[];
  /** Flagged flame wars in progress */
  flameWars: FlameWarInfo[];
  analyzedAt: string;
};

export type RemoveCommentInput = {
  commentId: string;
  reason?: string;
};

export type RemoveCommentResult = {
  success: boolean;
  commentId: string;
};
