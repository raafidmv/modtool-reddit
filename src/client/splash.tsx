import './index.css';

import { StrictMode, useState } from 'react';
import { requestExpandedMode } from '@devvit/web/client';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';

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

export const Splash = () => {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAnalyze = async (nativeEvent: UIEvent) => {
    const postId = extractPostId(url);
    if (!postId) {
      setError('Paste a valid Reddit post URL (e.g. reddit.com/r/.../comments/abc123/...)');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await trpc.analysis.setTarget.mutate({ postId });
      // Open expanded view (game.html) which will run the analysis
      requestExpandedMode(nativeEvent as unknown as MouseEvent, 'game');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set target post');
      setLoading(false);
    }
  };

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
        Mod Analysis Tool
      </h1>
      <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 24px', textAlign: 'center', maxWidth: 240, lineHeight: 1.5 }}>
        Paste any Reddit post URL below to analyze its comments
      </p>

      {/* URL input form */}
      <form onSubmit={(e) => e.preventDefault()} style={{ width: '100%', maxWidth: 360 }}>
        <div style={{
          background: '#0f172a',
          border: `1px solid ${error ? '#ef4444' : '#1e293b'}`,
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
            value={url}
            onChange={(e) => { setUrl(e.target.value); setError(''); }}
            placeholder="https://www.reddit.com/r/.../comments/abc123/..."
            disabled={loading}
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

        {error && (
          <div style={{ fontSize: 11, color: '#ef4444', marginBottom: 10, textAlign: 'center' }}>
            ⚠️ {error}
          </div>
        )}

        <button
          type="button"
          onClick={(e) => { void handleAnalyze(e.nativeEvent); }}
          disabled={loading || !url.trim()}
          style={{
            width: '100%',
            background: loading || !url.trim()
              ? '#1e293b'
              : 'linear-gradient(135deg, #ea580c, #f97316)',
            color: loading || !url.trim() ? '#475569' : '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '11px 0',
            fontSize: 13,
            fontWeight: 700,
            cursor: loading || !url.trim() ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s',
            boxShadow: loading || !url.trim() ? 'none' : '0 4px 14px rgba(249,115,22,0.35)',
          }}
        >
          {loading ? '⏳ Starting analysis…' : '🔍 Analyze Post'}
        </button>
      </form>


      {/* Or open without URL */}
      <div style={{ marginTop: 20, fontSize: 11, color: '#334155', textAlign: 'center' }}>
        <span>No URL? </span>
        <button
          style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', fontSize: 11, textDecoration: 'underline' }}
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          Open dashboard anyway
        </button>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
