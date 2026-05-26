# 🛠️ Built With — Threadis Mod Analysis Tool

The comprehensive technology stack, frameworks, platforms, APIs, and algorithms used to build **Threadis**:

---

### 💻 Core Languages & Formatting
*   **TypeScript (v6.0)**: Used 100% across the codebase, ensuring strict compile-time type safety, automated route mapping, and end-to-end type sharing.
*   **CSS3 (Vanilla CSS)**: Standard custom styling with high-performance CSS variables to power a gorgeous, bespoke dark-mode interface, glassmorphism card layouts, spin transitions, and customized scrollbar states.
*   **LaTeX**: Used in documentation and equations to formulate our mathematical upvote weighting algorithms and multi-factor flame-war risk equations.

---

### 🎨 Frontend Framework & Bundling
*   **React 19**: Powered by declarative UI rendering, leveraging advanced hooks (`useCallback`, `useEffect`, `useState`) and high-performance virtual DOM diffing.
*   **Vite 8**: Used as the primary asset bundler, optimizing client builds down to **~370ms** and offering ultra-fast Hot Module Replacement (HMR) during developer playtesting.

---

### 🚀 Backend & Type-Safe Communication
*   **Hono Router (v4.12)**: Used to host lightweight, low-footprint server routes inside Reddit's sandboxed server-side environment.
*   **tRPC (v11)**: Configured with `superjson` transformers to provide completely unified, end-to-end type safety between the server's NLP analysis procedures and the React moderator dashboard with **zero API endpoint boilerplate**.

---

### 🛡️ Platform & Reddit SDKs
*   **Reddit Devvit Platform**: The native developer platform hosting Threadis directly inside Reddit’s secure sandboxed webviews (inline Cards and expanded fullscreen dashboard modes).
*   **Reddit Client API**: The official high-level Devvit wrapper used to fetch post metadata (`getPostById`), retrieve deep comment listings (`getComments`), and execute real-time mod actions (`remove`).

---

### 💾 In-Memory Database & Caching
*   **Devvit Redis API**: Used for ultra-fast, in-memory caching. Key integrations include:
    *   `threadis:pending:{userId}`: Dynamically mapping active moderator targeting requests between post menus and the main app dashboard.
    *   `threadis:appPostId`: Tracking the active dashboard post ID to ensure seamless and fresh URL routing.

---

### 🧠 Natural Language Processing & Custom Algorithms
Because Devvit runs inside a strict, sandboxed environment, we designed and built **zero-dependency, high-efficiency custom implementations** for our entire NLP pipeline:
*   **Porter Stemmer Algorithm**: A pure, lightweight TypeScript implementation of the classical Porter Stemmer to run morphological lemmatization in linear time.
*   **O(1) Stop-Word Filter**: Powered by a custom `Set<string>` containing over 200 generic English prepositions, conjunctions, and Reddit-specific noise terms.
*   **NSFW/Toxicity Vocabulary Set**: A curated hash table of flagged and harassment-related terms used to evaluate per-user and thread-wide toxicity scores.
*   **Recursive Hierarchical Tree flattener**: A recursive parent-child tree mapping function that recursively traverses and flattens `replies.children` in linear memory time to capture 100% of nested replies.
