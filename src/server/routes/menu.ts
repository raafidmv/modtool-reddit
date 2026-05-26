import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import { createPost } from '../core/post';
import { seedTestData } from '../core/seed';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createPost();
    // Always keep the latest app post ID stored
    await redis.set('threadis:appPostId', post.id);

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create post',
      },
      400
    );
  }
});

/**
 * Moderator menu action: "🔍 Analyze Post"
 *
 * Flow:
 * 1. Mod clicks "Analyze Post" on any Reddit post
 * 2. We save that post's ID in Redis (keyed to this mod user)
 * 3. We navigate the mod to the Threadis dashboard post
 * 4. The dashboard reads the saved post ID and runs analysis
 */
menu.post('/analyze-post', async (c) => {
  try {
    const targetPostId = context.postId;
    const username = context.userId ?? 'unknown';

    if (!targetPostId) {
      return c.json<UiResponse>({ showToast: 'Could not detect post ID' }, 400);
    }

    // Save which post this mod wants to analyze
    await redis.set(`threadis:pending:${username}`, targetPostId);

    // Look up the Threadis dashboard post to navigate to
    const appPostId = await redis.get('threadis:appPostId');

    if (!appPostId) {
      // No dashboard post yet — create one now
      const newPost = await createPost();
      await redis.set('threadis:appPostId', newPost.id);
      return c.json<UiResponse>(
        { navigateTo: `https://reddit.com/comments/${newPost.id}` },
        200
      );
    }

    return c.json<UiResponse>(
      { navigateTo: `https://reddit.com/comments/${appPostId}` },
      200
    );
  } catch (error) {
    console.error(`Error opening analysis: ${error}`);
    return c.json<UiResponse>(
      { showToast: 'Failed to open analysis panel' },
      400
    );
  }
});

/**
 * Moderator subreddit action: "🌱 Seed Test Data"
 * Creates a sample post with realistic comments for testing the analysis tool.
 * After creating, queues the new post for analysis and navigates to the dashboard.
 */
menu.post('/seed-test-data', async (c) => {
  try {
    const { postId } = await seedTestData();
    const userId = context.userId ?? 'unknown';

    // Queue the new test post for analysis when the mod opens the dashboard
    await redis.set(`threadis:pending:${userId}`, postId);

    // Navigate to the dashboard post (or the test post itself if no dashboard yet)
    const appPostId = await redis.get('threadis:appPostId');
    return c.json<UiResponse>(
      { navigateTo: `https://reddit.com/comments/${appPostId ?? postId}` },
      200
    );
  } catch (error) {
    console.error(`Error seeding test data: ${error}`);
    return c.json<UiResponse>(
      { showToast: `Seed failed: ${error instanceof Error ? error.message : String(error)}` },
      400
    );
  }
});
