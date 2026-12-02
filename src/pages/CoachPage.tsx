import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface CoachMessage {
  id: number;
  role: 'user' | 'assistant' | string;
  content: string;
  createdAt: string;
}

export const CoachPage: React.FC = () => {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const loadMessages = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ messages: CoachMessage[] }>('/api/coach/messages');
      setMessages(res.messages);
    } catch (err: any) {
      setError(err?.message || 'Failed to load coach conversation.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    setInput('');
    setError(null);
    setSending(true);

    const optimisticUserMsg: CoachMessage = {
      id: Date.now(),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await apiFetch<{ message: CoachMessage }>('/api/coach/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      setError(err?.message || 'AI Coach request failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="obsidian-panel flex flex-col h-[calc(100vh-11rem)] min-h-[520px] rounded-xl overflow-hidden">
      {/* Unified Header — zero user-facing mode toggles */}
      <div className="p-5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <h2 className="font-display text-xl font-bold tracking-wide text-[var(--text-primary)]">
          AI Coach
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Guidance grounded in your recorded sessions, rank progression, and recovery check-ins.
        </p>
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {loading ? (
          <p className="text-xs text-[var(--text-secondary)]">Loading coaching log...</p>
        ) : messages.length === 0 ? (
          <div className="void-inset rounded-xl p-5 text-sm text-[var(--text-primary)] space-y-2">
            <p className="font-display font-semibold tracking-wide text-[var(--text-primary)]">
              Ready for your briefing.
            </p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Ask about pacing today’s 7-slot mission, adjusting exercises for soreness, or
              planning your path toward the next star.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'fortress-surface border-[var(--accent-primary)]/45 text-[var(--text-primary)]'
                    : 'void-inset text-[var(--text-primary)]'
                }`}
              >
                {m.content}
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div
          className="mx-5 mb-2 rounded-xl border px-4 py-2.5 text-xs"
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            borderColor: 'var(--status-danger-border)',
            color: 'var(--status-danger)',
          }}
        >
          {error}
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={handleSend}
        className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex gap-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask your coach about today's training or recovery..."
          className="void-inset flex-1 rounded-lg px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none min-h-[44px]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-50 transition-all min-h-[44px]"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
};
