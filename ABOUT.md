# 🛡️ Threadis — Mod Analysis Tool

A native, real-time contextual NLP assistant and sentiment analyzer for Reddit moderators, built on the Devvit platform.

---

## 💡 What Inspired Us

Reddit moderators are the unsung heroes of the internet, managing thriving online communities of millions of users entirely as unpaid volunteers. Despite their massive contributions, the moderation tools available to them are often decades behind modern software standards. Most subreddits rely heavily on AutoModerator, which operates on rigid, regex-based keyword filters that bad actors can easily bypass by simply misspelling a word. Furthermore, AutoModerator is entirely blind to reply depth, voter sentiment, and context, leaving moderators unaware when heated arguments break out. We were inspired to build a native, real-time semantic control center that runs directly inside the Reddit feed to run advanced natural language processing, aggregate contributor statistics, and detect heated arguments before they escalate into subreddit-wide disputes.

---

## 🛠️ How We Built It

We designed and built Threadis to run entirely within Reddit's native Devvit developer platform, utilizing a fully-typed architecture consisting of a React 19 client console communicating with a Hono, tRPC, and Redis server-side core NLP engine.

When a post is loaded, our server-side engine processes comments through five distinct, zero-dependency natural language processing stages. The engine first sanitizes comment bodies by stripping out markdown, HTML, hyperlinks, user handles, and subreddit names to isolate the core semantic text. Next, it filters tokens against a custom dictionary of over 200 generic and Reddit-specific stop words using highly efficient hash sets. It then runs a zero-dependency TypeScript implementation of the classical Porter Stemmer Algorithm to collapse morphological variations like *customizing* and *customized* down to their single base stem *custom*. Rather than counting raw occurrences, we evaluate community focus by weighting terms according to the upvotes of the comments they appeared in. This upvote-weighted score ($W_t$) is formulated as:
$$W_t = \sum_{c \in C_t} \max(0, \text{Score}(c))$$
where $C_t$ is the set of comments containing term $t$, and $\text{Score}(c)$ is the comment's upvote count.

To detect active arguments before they derail a thread, we built a recursive hierarchical mapping engine. Every comment is evaluated against its `parentId` and recursively walked to compute its exact nesting depth. We evaluate the overall toxicity ($T$) of all comments in the thread by scanning against a dictionary of flagged keywords, defined as:
$$T = \min\left(100, \text{round}\left(\frac{\text{Toxic Words}}{\text{Total Words}} \times 100\right)\right)$$
We then calculate a comprehensive flame war risk score using a multi-factor risk heuristic:
$$\text{Flame War Risk} = \min\left(100, \text{round}\left(0.3 \times D + 0.3 \times A + 0.4 \times T + \text{Bonuses}\right)\right)$$
where $D$ represents the depth factor reaching max at reply depth 4, $A$ represents the activity factor reaching max at 7+ replies in the sub-tree, and $T$ represents the toxicity factor. A 25-point bonus is awarded if exactly two unique authors are exchanging multiple replies, and a 15-point bonus is applied if the average score of all replies is negative.

Finally, we built the Mod Command Center UI using React 19. The interface displays beautiful dark-mode word analysis charts, a user flag matrix with an interactive auto-flag threshold slider, and administrative actions that allow moderators to delete toxic comments, mass-remove all comments by a user, or recursively delete an entire flame war thread with a single click.

---

## 🧠 What We Learned

Developing a complex natural language processing application within a sandboxed ecosystem taught us several crucial engineering lessons. We learned how to solve complex hierarchical graph navigation problems by building recursive traversal algorithms to map nested comment structures in linear time. We also learned how to optimize resource-intensive calculations to fit within strict sandboxed execution limits by writing highly efficient, garbage-collector-friendly TypeScript code with zero external dependencies. Lastly, we gained deep knowledge of modern web security standards by aligning our application logic with strict platform rules regarding browser-trusted user gestures.

---

## 🚧 Challenges We Faced & How We Overcame Them

During development, we encountered a major challenge with Devvit's strict security barriers. Our form submissions for URL analyses would constantly throw untrusted event warnings when attempting to open the expanded dashboard view. We discovered that Reddit's sandbox strictly blocks programmatic click gestures inside form submit events, which we overcame by refactoring the form to handle submissions via a standard button click, passing the genuine browser-native event (`e.nativeEvent`) directly to the SDK.

Another significant challenge arose when we noticed a blind spot in Reddit's Comment Listing API, which originally returned only 49 top-level comments on a post containing 133 comments. We discovered that the API only yields top-level comments by default, keeping descendant replies nested in memory. We successfully resolved this by building a highly optimized recursive flattener that walks down the replies tree synchronously in linear memory time with zero additional network overhead. This successfully extracted 100% of nested comments instantly while keeping our execution speed extremely fast.

---

## 🏆 Conclusion

Threadis proves what is possible when native development meets modern natural language processing. By bringing contextual sentiment, mathematical weighting, and recursive tree analysis directly inside the moderator feed, Threadis turns passive moderation into an elegant, proactive experience. It acts as a real-time super-suit for Reddit's most important caretakers, helping them keep their communities civil and safe.
