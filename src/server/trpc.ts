import { initTRPC } from '@trpc/server';
import { transformer } from '../shared/transformer';
import { Context } from './context';
import { context, reddit, redis } from '@devvit/web/server';
import { countDecrement, countGet, countIncrement } from './core/count';
import { analyzePost, removeComment } from './core/analysis';
import { z } from 'zod';
import type { T1 } from '@devvit/shared-types/tid.js';

/**
 * Initialization of tRPC backend
 * Should be done only once per backend!
 */
const t = initTRPC.context<Context>().create({
  transformer,
});

/**
 * Export reusable router and procedure helpers
 * that can be used throughout the router
 */
export const router = t.router;
export const publicProcedure = t.procedure;

export const appRouter = t.router({
  init: t.router({
    get: publicProcedure.query(async () => {
      const [count, username] = await Promise.all([
        countGet(),
        reddit.getCurrentUsername(),
      ]);

      return {
        count,
        postId: context.postId,
        username,
      };
    }),
  }),
  counter: t.router({
    increment: publicProcedure
      .input(z.number().optional())
      .mutation(async ({ input }) => {
        const { postId } = context;
        return {
          count: await countIncrement(input),
          postId,
          type: 'increment',
        };
      }),
    decrement: publicProcedure
      .input(z.number().optional())
      .mutation(async ({ input }) => {
        const { postId } = context;
        return {
          count: await countDecrement(input),
          postId,
          type: 'decrement',
        };
      }),
    get: publicProcedure.query(async () => {
      return await countGet();
    }),
  }),
  analysis: t.router({
    /**
     * Set the target post to analyze (called from splash URL input).
     * Stores the post ID in Redis so analysis.run picks it up.
     */
    setTarget: publicProcedure
      .input(z.object({ postId: z.string().min(1) }))
      .mutation(async ({ input }) => {
        const userId = context.userId;
        if (!userId) throw new Error('Not logged in');
        await redis.set(`threadis:pending:${userId}`, input.postId);
        return { success: true };
      }),

    /**
     * Analyze a post: fetch all comments, run NLP,
     * compute word frequencies + upvote-weighted scores + NSFW risk.
     *
     * Resolution order for post ID:
     *   1. Redis key threadis:pending:{userId}  — set when mod clicked "Analyze Post" menu
     *   2. context.postId                        — the current custom post itself
     */
    run: publicProcedure
      .input(z.object({ postId: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const userId = context.userId;
        let targetPostId = input?.postId;

        // 1. If not passed directly, look up pending target in Redis
        if (!targetPostId && userId) {
          const redisKey = `threadis:pending:${userId}`;
          targetPostId = (await redis.get(redisKey)) ?? undefined;
          if (targetPostId) {
            await redis.del(redisKey);
          }
        }

        // 2. Fall back to context.postId if no target resolved yet
        let finalPostId = targetPostId ?? context.postId;

        // 3. Prevent analyzing the app post itself by default
        if (finalPostId) {
          const appPostId = await redis.get('threadis:appPostId');
          // If they are attempting to run analysis on the app's own post without passing it directly,
          // we treat it as no post selected so the client shows the input screen.
          if (finalPostId === appPostId && !input?.postId) {
            finalPostId = undefined;
          }
        }

        if (!finalPostId) {
          throw new Error('NO_POST_SPECIFIED');
        }

        return await analyzePost(finalPostId);
      }),

    /**
     * Remove a specific comment (mod action).
     * Requires moderator permissions on the subreddit.
     */
    removeComment: publicProcedure
      .input(
        z.object({
          commentId: z.string().min(1),
          reason: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await removeComment(input.commentId);
        return { success: true, commentId: input.commentId };
      }),

    /**
     * Remove all comments from a specific user on this post.
     */
    removeUserComments: publicProcedure
      .input(
        z.object({
          commentIds: z.array(z.string()),
          reason: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const results = await Promise.allSettled(
          input.commentIds.map((id) => {
            const t1Id = (id.startsWith('t1_') ? id : `t1_${id}`) as T1;
            return reddit.remove(t1Id, false);
          })
        );
        const removed = results.filter((r) => r.status === 'fulfilled').length;
        const failed = results.length - removed;
        return { removed, failed };
      }),
  }),
});

export type AppRouter = typeof appRouter;
