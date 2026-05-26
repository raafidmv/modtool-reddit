import './index.css';

import React, { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import type { AnalysisResult, FlameWarInfo, NsfwLevel, UserStat, WordStat } from '../shared/types';

// ---------------------------------------------------------------------------
// Utility helpers
// ---------------------------------------------------------------------------

/** Extract Reddit post ID from a full URL or bare ID */
function extractPostId(input: string): string | null {
  const trimmed = input.trim();

  // Already a bare ID like "1tnly4k" or "t3_1tnly4k"
  if (/^t3_[a-z0-9]+$/i.test(trimmed)) return trimmed.replace('t3_', '');
  if (/^[a-z0-9]{4,10}$/i.test(trimmed)) return trimmed;

  // Full URL: https://www.reddit.com/r/.../comments/1tnly4k/...
  const match = trimmed.match(/reddit\.com\/r\/[^/]+\/comments\/([a-z0-9]+)/i);
  if (match?.[1]) return match[1];

  return null;
}

function nsfwColor(level: NsfwLevel): string {
  return {
    safe: '#22c55e',
    low: '#eab308',
    moderate: '#f97316',
    high: '#ef4444',
  }[level];
}

function nsfwBg(level: NsfwLevel): string {
  return {
    safe: 'rgba(34,197,94,0.15)',
    low: 'rgba(234,179,8,0.15)',
    moderate: 'rgba(249,115,22,0.15)',
    high: 'rgba(239,68,68,0.15)',
  }[level];
}

function nsfwLabel(level: NsfwLevel): string {
  return { safe: '✅ Safe', low: '🟡 Low Risk', moderate: '🟠 Moderate Risk', high: '🔴 High Risk — Tag NSFW' }[level];
}

function relTime(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function maxCount(words: WordStat[]): number {
  return words[0]?.count ?? 1;
}

function maxWeight(words: WordStat[]): number {
  return words[0]?.upvoteWeight ?? 1;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

type WordBarProps = {
  word: WordStat;
  max: number;
  value: number;
  color: string;
  label: string;
};

const WordBar = ({ word, max, value, color, label }: WordBarProps) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
    <div style={{ width: 90, fontSize: 13, color: '#e2e8f0', fontWeight: 500, textAlign: 'right', flexShrink: 0, fontFamily: 'monospace' }}>
      {word.word}
    </div>
    <div style={{ flex: 1, background: '#1e293b', borderRadius: 4, height: 20, overflow: 'hidden', position: 'relative' }}>
      <div
        style={{
          width: `${Math.max(2, (value / max) * 100)}%`,
          background: color,
          height: '100%',
          borderRadius: 4,
          transition: 'width 0.6s ease',
          opacity: 0.85,
        }}
      />
      <span style={{
        position: 'absolute', left: 6, top: '50%', transform: 'translateY(-50%)',
        fontSize: 11, color: '#f1f5f9', fontWeight: 600,
      }}>
        {label}
      </span>
    </div>
  </div>
);

type WordPanelProps = {
  title: string;
  subtitle: string;
  words: WordStat[];
  mode: 'count' | 'weight';
  color: string;
};

const WordPanel = ({ title, subtitle, words, mode, color }: WordPanelProps) => {
  const max = mode === 'count' ? maxCount(words) : maxWeight(words);
  return (
    <div style={{
      flex: 1, background: '#0f172a', borderRadius: 12, padding: '16px 20px',
      border: '1px solid #1e293b', minWidth: 0,
    }}>
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9' }}>{title}</div>
        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{subtitle}</div>
      </div>
      {words.slice(0, 15).map((w) => (
        <WordBar
          key={w.stem}
          word={w}
          max={max}
          value={mode === 'count' ? w.count : w.upvoteWeight}
          color={color}
          label={mode === 'count' ? `×${w.count}` : `⬆ ${w.upvoteWeight.toLocaleString()}`}
        />
      ))}
      {words.length === 0 && (
        <div style={{ color: '#475569', fontSize: 13, textAlign: 'center', padding: '20px 0' }}>
          No words found
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// User row component
// ---------------------------------------------------------------------------

type UserRowProps = {
  user: UserStat;
  threshold: number;
  onRemoveAll: (user: UserStat) => void;
  onRemoveComment: (commentId: string, username: string) => void;
  removingIds: Set<string>;
};

const UserRow = ({ user, threshold, onRemoveAll, onRemoveComment, removingIds }: UserRowProps) => {
  const [expanded, setExpanded] = useState(false);
  const riskColor = user.nsfwScore >= threshold ? '#ef4444' : user.nsfwScore >= 15 ? '#f97316' : user.nsfwScore >= 5 ? '#eab308' : '#22c55e';
  const flagged = user.nsfwScore >= threshold;

  return (
    <div style={{
      background: flagged ? 'rgba(239,68,68,0.06)' : '#0f172a',
      border: `1px solid ${flagged ? '#7f1d1d' : '#1e293b'}`,
      borderRadius: 10,
      marginBottom: 8,
      overflow: 'hidden',
      transition: 'border-color 0.2s',
    }}>
      {/* Row header */}
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', cursor: 'pointer' }}
        onClick={() => setExpanded((e) => !e)}
      >
        {/* Username */}
        <div style={{ width: 130, fontSize: 13, fontWeight: 600, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }}>
          u/{user.username}
        </div>
        {/* Comment count */}
        <div style={{ width: 60, fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>
          {user.commentCount} cmt{user.commentCount !== 1 ? 's' : ''}
        </div>
        {/* Top word */}
        <div style={{ flex: 1, fontSize: 12, color: '#7dd3fc', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {user.topWords[0]?.word ?? '—'}
        </div>
        {/* NSFW bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <div style={{
            width: 60, height: 8, background: '#1e293b', borderRadius: 4, overflow: 'hidden',
          }}>
            <div style={{ width: `${user.nsfwScore}%`, height: '100%', background: riskColor, borderRadius: 4 }} />
          </div>
          <span style={{ fontSize: 11, color: riskColor, fontWeight: 700, width: 32, textAlign: 'right' }}>
            {user.nsfwScore}%
          </span>
        </div>
        {/* Remove all button */}
        {flagged && (
          <button
            style={{
              background: '#7f1d1d', color: '#fca5a5', border: '1px solid #ef4444',
              borderRadius: 6, padding: '3px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer',
              flexShrink: 0,
            }}
            onClick={(e) => { e.stopPropagation(); onRemoveAll(user); }}
          >
            Remove All
          </button>
        )}
        {/* Expand chevron */}
        <span style={{ color: '#475569', fontSize: 12, flexShrink: 0 }}>{expanded ? '▲' : '▼'}</span>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ padding: '0 14px 14px', borderTop: '1px solid #1e293b' }}>
          {/* Top words for user */}
          <div style={{ marginTop: 10, marginBottom: 8 }}>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Top Words
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {user.topWords.map((w) => (
                <span key={w.stem} style={{
                  background: '#1e293b', color: '#7dd3fc', borderRadius: 4,
                  padding: '2px 8px', fontSize: 12, fontFamily: 'monospace',
                }}>
                  {w.word} <span style={{ color: '#475569' }}>×{w.count}</span>
                </span>
              ))}
            </div>
          </div>
          {/* Comments list */}
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Comments ({user.comments.length})
            </div>
            <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {user.comments.map((c) => (
                <div key={c.id} style={{
                  background: '#1e293b', borderRadius: 6, padding: '8px 10px',
                  display: 'flex', gap: 10, alignItems: 'flex-start',
                }}>
                  <div style={{ flex: 1, fontSize: 12, color: '#cbd5e1', lineHeight: 1.5, wordBreak: 'break-word' }}>
                    {c.body.length > 200 ? c.body.slice(0, 200) + '…' : c.body}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                    <span style={{ fontSize: 11, color: c.score >= 0 ? '#22c55e' : '#ef4444' }}>
                      ⬆ {c.score}
                    </span>
                    <button
                      disabled={removingIds.has(c.id)}
                      style={{
                        background: removingIds.has(c.id) ? '#374151' : '#7f1d1d',
                        color: removingIds.has(c.id) ? '#6b7280' : '#fca5a5',
                        border: `1px solid ${removingIds.has(c.id) ? '#4b5563' : '#ef4444'}`,
                        borderRadius: 4, padding: '2px 8px', fontSize: 10,
                        cursor: removingIds.has(c.id) ? 'not-allowed' : 'pointer', fontWeight: 600,
                      }}
                      onClick={() => onRemoveComment(c.id, user.username)}
                    >
                      {removingIds.has(c.id) ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

type FlameWarRowProps = {
  war: FlameWarInfo;
  onRemoveThread: (war: FlameWarInfo) => void;
  removingIds: Set<string>;
};

const FlameWarRow = ({ war, onRemoveThread, removingIds }: FlameWarRowProps) => {
  const [expanded, setExpanded] = useState(false);
  const isRemoving = removingIds.has(war.rootCommentId) || war.descendantCommentIds.some((id) => removingIds.has(id));
  const riskColor = war.riskScore >= 75 ? '#ef4444' : war.riskScore >= 50 ? '#f97316' : '#eab308';
  
  return (
    <div style={{
      background: 'rgba(239,68,68,0.02)',
      border: `1px solid ${war.riskScore >= 75 ? '#7f1d1d' : '#1e293b'}`,
      borderRadius: 10,
      marginBottom: 8,
      overflow: 'hidden',
    }}>
      <div 
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', cursor: 'pointer' }}
        onClick={() => setExpanded(!expanded)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: 120, flexShrink: 0 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: riskColor }}>🔥 {war.riskScore}% Risk</span>
        </div>
        <div style={{ flex: 1, fontSize: 12, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          <strong>u/{war.rootAuthor}</strong>: "{war.rootBody}"
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 11, color: '#94a3b8', flexShrink: 0 }}>
          <span>💬 {war.commentCount} repl{war.commentCount !== 1 ? 'ies' : 'y'}</span>
          <span>⛓️ depth {war.maxDepth}</span>
          <span>👥 {war.uniqueAuthors} authors</span>
        </div>
        <button
          disabled={isRemoving}
          style={{
            background: isRemoving ? '#374151' : '#7f1d1d',
            color: isRemoving ? '#6b7280' : '#fca5a5',
            border: `1px solid ${isRemoving ? '#4b5563' : '#ef4444'}`,
            borderRadius: 6, padding: '3px 10px', fontSize: 11, fontWeight: 700,
            cursor: isRemoving ? 'not-allowed' : 'pointer', flexShrink: 0,
          }}
          onClick={(e) => { e.stopPropagation(); onRemoveThread(war); }}
        >
          {isRemoving ? 'Removing…' : 'Remove Thread'}
        </button>
        <span style={{ color: '#475569', fontSize: 12, flexShrink: 0 }}>{expanded ? '▲' : '▼'}</span>
      </div>

      {expanded && (
        <div style={{ padding: '12px 14px', borderTop: '1px solid #1e293b', background: '#0b0f19' }}>
          <div style={{ display: 'flex', gap: 16, marginBottom: 10, fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <div>Average Score: <span style={{ color: war.averageScore <= 0 ? '#ef4444' : '#22c55e', fontWeight: 700 }}>{war.averageScore}</span></div>
            <div>Toxicity: <span style={{ color: riskColor, fontWeight: 700 }}>{war.nsfwScore}% words flagged</span></div>
            <div>Participants: <span style={{ color: '#7dd3fc', fontWeight: 700 }}>{war.participants.map(p => `u/${p}`).join(', ')}</span></div>
          </div>
          <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.5, borderLeft: '2px solid #ef4444', paddingLeft: 10 }}>
            " {war.rootBody} "
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main App
// ---------------------------------------------------------------------------

type View = 'input' | 'loading' | 'error' | 'dashboard';
type Tab = 'words' | 'users' | 'flameWars';

export const App = () => {
  const [view, setView] = useState<View>('loading');
  const [error, setError] = useState<string>('');
  const [data, setData] = useState<AnalysisResult | null>(null);
  const [tab, setTab] = useState<Tab>('words');
  const [threshold, setThreshold] = useState(20);
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);

  // New URL input state
  const [urlInput, setUrlInput] = useState('');
  const [inputError, setInputError] = useState('');
  const [activePostId, setActivePostId] = useState<string | undefined>(undefined);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const runAnalysis = useCallback((postId?: string) => {
    setView('loading');
    setData(null);
    setRemovedIds(new Set());
    setInputError('');

    const targetId = postId ?? activePostId;
    void trpc.analysis.run.query(targetId ? { postId: targetId } : undefined)
      .then((result) => {
        setData(result);
        setActivePostId(result.postId);
        setView('dashboard');
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        if (msg.includes('NO_POST_SPECIFIED')) {
          setView('input');
        } else {
          setError(msg);
          setView('error');
        }
      });
  }, [activePostId]);

  useEffect(() => {
    void trpc.analysis.run.query()
      .then((result) => {
        setData(result);
        setActivePostId(result.postId);
        setView('dashboard');
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        if (msg.includes('NO_POST_SPECIFIED')) {
          setView('input');
        } else {
          setError(msg);
          setView('error');
        }
      });
  }, []);

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extractedId = extractPostId(urlInput);
    if (!extractedId) {
      setInputError('Paste a valid Reddit post URL or 6-character post ID');
      return;
    }
    setActivePostId(extractedId);
    runAnalysis(extractedId);
  };

  const handleRemoveComment = useCallback(async (commentId: string, username: string) => {
    if (removingIds.has(commentId) || removedIds.has(commentId)) return;
    setRemovingIds((s) => new Set([...s, commentId]));
    try {
      await trpc.analysis.removeComment.mutate({ commentId });
      setRemovedIds((s) => new Set([...s, commentId]));
      showToast(`Removed comment by u/${username}`);
    } catch {
      showToast('Failed to remove comment');
    } finally {
      setRemovingIds((s) => { const n = new Set(s); n.delete(commentId); return n; });
    }
  }, [removingIds, removedIds, showToast]);

  const handleRemoveAll = useCallback(async (user: UserStat) => {
    const ids = user.comments.map((c) => c.id).filter((id) => !removedIds.has(id));
    if (ids.length === 0) { showToast('No comments left to remove'); return; }
    setRemovingIds((s) => new Set([...s, ...ids]));
    try {
      const result = await trpc.analysis.removeUserComments.mutate({ commentIds: ids });
      setRemovedIds((s) => new Set([...s, ...ids]));
      showToast(`Removed ${result.removed} comment(s) by u/${user.username}${result.failed > 0 ? ` (${result.failed} failed)` : ''}`);
    } catch {
      showToast('Failed to remove comments');
    } finally {
      setRemovingIds((s) => { const n = new Set(s); ids.forEach((id) => n.delete(id)); return n; });
    }
  }, [removedIds, showToast]);

  const handleRemoveThread = useCallback(async (war: FlameWarInfo) => {
    const ids = [war.rootCommentId, ...war.descendantCommentIds].filter((id) => !removedIds.has(id));
    if (ids.length === 0) { showToast('Thread comments already removed'); return; }
    setRemovingIds((s) => new Set([...s, ...ids]));
    try {
      const result = await trpc.analysis.removeUserComments.mutate({ commentIds: ids });
      setRemovedIds((s) => new Set([...s, ...ids]));
      showToast(`Removed flame-war thread: deleted ${result.removed} comments${result.failed > 0 ? ` (${result.failed} failed)` : ''}`);
    } catch {
      showToast('Failed to remove thread comments');
    } finally {
      setRemovingIds((s) => { const n = new Set(s); ids.forEach((id) => n.delete(id)); return n; });
    }
  }, [removedIds, showToast]);

  // ---------- Input ----------
  if (view === 'input') {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #020617 0%, #0f172a 60%, #1a0a2e 100%)',
        fontFamily: "'Inter', -apple-system, sans-serif",
        padding: '24px 20px',
        boxSizing: 'border-box',
      }}>
        {/* Shield icon */}
        <div style={{
          fontSize: 40,
          background: 'rgba(249,115,22,0.12)',
          borderRadius: '50%',
          width: 76,
          height: 76,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          border: '2px solid rgba(249,115,22,0.3)',
          marginBottom: 16,
        }}>
          🛡️
        </div>

        <h1 style={{ fontSize: 18, fontWeight: 800, color: '#f1f5f9', margin: '0 0 6px', letterSpacing: '-0.02em' }}>
          Threadis Mod Analysis
        </h1>
        <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 24px', textAlign: 'center', maxWidth: 260, lineHeight: 1.5 }}>
          Paste any Reddit post URL below to run real-time NLP and upvote-weighted word analysis.
        </p>

        {/* URL input form */}
        <form onSubmit={handleUrlSubmit} style={{ width: '100%', maxWidth: 360 }}>
          <div style={{
            background: '#0f172a',
            border: `1px solid ${inputError ? '#ef4444' : '#1e293b'}`,
            borderRadius: 10,
            padding: '10px 14px',
            marginBottom: 8,
            transition: 'border-color 0.2s',
          }}>
            <div style={{ fontSize: 10, color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Reddit Post URL or ID
            </div>
            <input
              type="text"
              value={urlInput}
              onChange={(e) => { setUrlInput(e.target.value); setInputError(''); }}
              placeholder="https://www.reddit.com/r/.../comments/abc123/..."
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#e2e8f0',
                fontSize: 12,
                fontFamily: 'monospace',
                padding: 0,
              }}
            />
          </div>

          {inputError && (
            <div style={{ fontSize: 11, color: '#ef4444', marginBottom: 10, textAlign: 'center' }}>
              ⚠️ {inputError}
            </div>
          )}

          <button
            type="submit"
            disabled={!urlInput.trim()}
            style={{
              width: '100%',
              background: !urlInput.trim()
                ? '#1e293b'
                : 'linear-gradient(135deg, #ea580c, #f97316)',
              color: !urlInput.trim() ? '#475569' : '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '11px 0',
              fontSize: 13,
              fontWeight: 700,
              cursor: !urlInput.trim() ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
              boxShadow: !urlInput.trim() ? 'none' : '0 4px 14px rgba(249,115,22,0.35)',
            }}
          >
            🔍 Analyze Post
          </button>
        </form>


        {/* Tip for mod menu */}
        <div style={{ marginTop: 24, fontSize: 11, color: '#475569', textAlign: 'center', maxWidth: 320, lineHeight: 1.6 }}>
          💡 Pro-Tip: You can also analyze any post directly by clicking the <strong>3-dot ⋯ menu</strong> on the post and selecting <strong>🔍 Analyze Post</strong>.
        </div>
      </div>
    );
  }

  // ---------- Loading ----------
  if (view === 'loading') {
    return (
      <div style={styles.centered}>
        <div style={styles.spinner} />
        <div style={{ color: '#64748b', fontSize: 14, marginTop: 16 }}>Fetching comments + running NLP…</div>
        <div style={{ color: '#334155', fontSize: 12, marginTop: 6 }}>This may take a few seconds for large posts</div>
      </div>
    );
  }

  // ---------- Error ----------
  if (view === 'error') {
    return (
      <div style={styles.centered}>
        <div style={{ fontSize: 36 }}>⚠️</div>
        <div style={{ color: '#ef4444', fontSize: 15, fontWeight: 700, marginTop: 12 }}>Analysis Failed</div>
        <div style={{ color: '#64748b', fontSize: 13, marginTop: 6, maxWidth: 320, textAlign: 'center', lineHeight: 1.6 }}>{error}</div>
        <div style={{ color: '#334155', fontSize: 12, marginTop: 10, maxWidth: 320, textAlign: 'center', lineHeight: 1.6 }}>
          💡 Tip: Go to any Reddit post → click the <strong style={{ color: '#f97316' }}>3-dot ⋯ menu</strong> → <strong style={{ color: '#f97316' }}>🔍 Analyze Post</strong>
        </div>
        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          <button style={styles.btn} onClick={() => runAnalysis()}>
            Retry
          </button>
          <button style={{ ...styles.btn, background: '#0f172a', borderColor: '#1e293b' }} onClick={() => setView('input')}>
            Paste a URL Instead
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const flaggedUsers = data.users.filter((u) => u.nsfwScore >= threshold);
  const displayedUsers = data.users.filter((u) => !u.comments.every((c) => removedIds.has(c.id)));

  // ---------- Dashboard ----------
  return (
    <div style={styles.root}>
      {/* Toast */}
      {toast && (
        <div style={styles.toast}>{toast}</div>
      )}

      {/* ── Header ── */}
      <div style={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 20, flexShrink: 0 }}>🛡️</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#f1f5f9', letterSpacing: '-0.02em' }}>
              Mod Analysis
            </div>
            <div style={{ fontSize: 11, color: '#475569', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {data.postTitle}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '0 16px' }}>
          <button
            title="Analyze a different post URL"
            style={{ background: '#075985', border: '1px solid #0369a1', color: '#e0f2fe', borderRadius: 6, padding: '4px 10px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
            onClick={() => setView('input')}
          >
            🔍 Change Post
          </button>
          <button
            title="Re-run analysis on this post"
            style={{ background: '#1e293b', border: '1px solid #334155', color: '#94a3b8', borderRadius: 6, padding: '4px 10px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
            onClick={() => runAnalysis(activePostId)}
          >
            🔄 Refresh
          </button>
        </div>

        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexShrink: 0 }}>
          <Stat label="Comments" value={data.totalComments} />
          <Stat label="Users" value={data.uniqueUsers} />
          <Stat label="Flame Wars" value={data.flameWars.length} danger={data.flameWars.length > 0} />
          <Stat label="Flagged" value={flaggedUsers.length} danger={flaggedUsers.length > 0} />
          {/* NSFW badge */}
          <div style={{
            background: nsfwBg(data.nsfwLevel),
            border: `1px solid ${nsfwColor(data.nsfwLevel)}`,
            borderRadius: 8, padding: '4px 10px',
          }}>
            <div style={{ fontSize: 10, color: '#64748b', textAlign: 'center' }}>NSFW Risk</div>
            <div style={{ fontSize: 13, fontWeight: 800, color: nsfwColor(data.nsfwLevel), textAlign: 'center' }}>
              {data.nsfwScore}%
            </div>
          </div>
        </div>
      </div>

      {/* NSFW warning banner */}
      {(data.nsfwLevel === 'moderate' || data.nsfwLevel === 'high') && (
        <div style={{
          background: nsfwBg(data.nsfwLevel),
          border: `1px solid ${nsfwColor(data.nsfwLevel)}`,
          borderRadius: 8, padding: '8px 16px',
          display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 12px 0',
        }}>
          <span style={{ fontSize: 18 }}>{data.nsfwLevel === 'high' ? '🔴' : '🟠'}</span>
          <div>
            <span style={{ fontSize: 13, fontWeight: 700, color: nsfwColor(data.nsfwLevel) }}>
              {nsfwLabel(data.nsfwLevel)}
            </span>
            <span style={{ fontSize: 12, color: '#94a3b8', marginLeft: 8 }}>
              Post-wide NSFW score: {data.nsfwScore}% — {flaggedUsers.length} user{flaggedUsers.length !== 1 ? 's' : ''} above threshold
            </span>
          </div>
        </div>
      )}

      {/* ── Tab bar ── */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 14 }}>
        {(['words', 'users', 'flameWars'] as Tab[]).map((t) => (
          <button key={t} style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }} onClick={() => setTab(t)}>
            {t === 'words' ? '📊 Word Analysis' : t === 'users' ? `👥 Users (${data.users.length})` : `🔥 Flame Wars (${data.flameWars.length})`}
          </button>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 11, color: '#64748b' }}>Auto-flag threshold:</span>
          <input
            type="range" min={5} max={100} value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            style={{ width: 80, accentColor: '#f97316' }}
          />
          <span style={{ fontSize: 12, color: '#f97316', fontWeight: 700, minWidth: 36 }}>{threshold}%</span>
        </div>
      </div>

      {/* ── Word Analysis Tab ── */}
      {tab === 'words' && (
        <div style={{ display: 'flex', gap: 12 }}>
          <WordPanel
            title="Top Words by Frequency"
            subtitle="How many times each word appeared across all comments"
            words={data.globalTopWords}
            mode="count"
            color="#3b82f6"
          />
          <WordPanel
            title="Top Words by Upvote Weight"
            subtitle="Words in high-upvote comments score higher"
            words={data.upvoteTopWords}
            mode="weight"
            color="#f97316"
          />
        </div>
      )}

      {/* ── Users Tab ── */}
      {tab === 'users' && (
        <div>
          <div style={{ fontSize: 11, color: '#475569', marginBottom: 8, display: 'flex', gap: 24 }}>
            <span style={{ color: '#ef4444' }}>🔴 Above {threshold}% threshold = flagged</span>
            <span>Click a row to expand comments</span>
            <span style={{ marginLeft: 'auto', color: '#64748b' }}>Analyzed {relTime(data.analyzedAt)}</span>
          </div>
          {/* Column headers */}
          <div style={{
            display: 'flex', gap: 12, padding: '6px 14px', fontSize: 10,
            color: '#475569', textTransform: 'uppercase', letterSpacing: '0.07em',
          }}>
            <div style={{ width: 130 }}>User</div>
            <div style={{ width: 60, textAlign: 'center' }}>Comments</div>
            <div style={{ flex: 1 }}>Top Word</div>
            <div style={{ width: 120, textAlign: 'right' }}>NSFW Score</div>
            <div style={{ width: 80 }} />
          </div>
          <div style={{ overflowY: 'auto', maxHeight: 'calc(100vh - 280px)' }}>
            {displayedUsers.length === 0 ? (
              <div style={{ color: '#475569', textAlign: 'center', padding: '40px 0', fontSize: 14 }}>
                No users found
              </div>
            ) : (
              displayedUsers.map((user) => (
                <UserRow
                  key={user.username}
                  user={user}
                  threshold={threshold}
                  onRemoveAll={handleRemoveAll}
                  onRemoveComment={handleRemoveComment}
                  removingIds={removingIds}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* ── Flame Wars Tab ── */}
      {tab === 'flameWars' && (
        <div>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 8, display: 'flex', gap: 24 }}>
            <span style={{ color: '#ef4444' }}>🔥 Highly nested discussions with negative scores or toxic keywords are flagged</span>
            <span>Removes the entire thread recursively in one click</span>
            <span style={{ marginLeft: 'auto', color: '#64748b' }}>Analyzed {relTime(data.analyzedAt)}</span>
          </div>

          <div style={{ overflowY: 'auto', maxHeight: 'calc(100vh - 280px)' }}>
            {data.flameWars.length === 0 ? (
              <div style={{ color: '#64748b', textAlign: 'center', padding: '40px 0', fontSize: 14 }}>
                🎉 No active flame wars detected! All threads are civil and productive.
              </div>
            ) : (
              data.flameWars
                .filter((war) => !removedIds.has(war.rootCommentId))
                .map((war) => (
                  <FlameWarRow
                    key={war.rootCommentId}
                    war={war}
                    onRemoveThread={handleRemoveThread}
                    removingIds={removingIds}
                  />
                ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tiny Stat chip
// ---------------------------------------------------------------------------
const Stat = ({ label, value, danger }: { label: string; value: number; danger?: boolean }) => (
  <div style={{ textAlign: 'center' }}>
    <div style={{ fontSize: 16, fontWeight: 800, color: danger && value > 0 ? '#ef4444' : '#f1f5f9' }}>
      {value.toLocaleString()}
    </div>
    <div style={{ fontSize: 10, color: '#475569' }}>{label}</div>
  </div>
);

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const styles: Record<string, React.CSSProperties> = {
  root: {
    minHeight: '100vh',
    background: '#020617',
    color: '#e2e8f0',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    padding: '14px 16px',
    boxSizing: 'border-box',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    padding: '10px 14px',
    background: '#0f172a',
    borderRadius: 10,
    border: '1px solid #1e293b',
  },
  tab: {
    background: '#0f172a',
    border: '1px solid #1e293b',
    color: '#64748b',
    borderRadius: 6,
    padding: '6px 14px',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  tabActive: {
    background: '#1e293b',
    color: '#f1f5f9',
    borderColor: '#334155',
  },
  centered: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    background: '#020617',
    color: '#e2e8f0',
    fontFamily: "'Inter', -apple-system, sans-serif",
  },
  spinner: {
    width: 36,
    height: 36,
    border: '3px solid #1e293b',
    borderTop: '3px solid #f97316',
    borderRadius: '50%',
    animation: 'spin 0.9s linear infinite',
  },
  btn: {
    background: '#1e293b',
    color: '#f1f5f9',
    border: '1px solid #334155',
    borderRadius: 8,
    padding: '8px 20px',
    fontSize: 13,
    cursor: 'pointer',
    fontWeight: 600,
  },
  toast: {
    position: 'fixed' as const,
    bottom: 20,
    left: '50%',
    transform: 'translateX(-50%)',
    background: '#1e293b',
    color: '#f1f5f9',
    padding: '10px 20px',
    borderRadius: 8,
    fontSize: 13,
    fontWeight: 600,
    border: '1px solid #334155',
    zIndex: 9999,
    boxShadow: '0 4px 20px rgba(0,0,0,0.6)',
    whiteSpace: 'nowrap',
  },
};

// ---------------------------------------------------------------------------
// Mount
// ---------------------------------------------------------------------------
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
