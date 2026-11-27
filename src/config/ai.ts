// Every AI model, size and limit in one place. Model IDs are Anthropic's API names.

export const AI = {
  models: {
    /** Builds a whole app from the founder's description. */
    build: "claude-sonnet-5-5",
    /** Clarifying questions, single-section edits and small fixes. */
    fast: "claude-haiku-5-5",
  },
  maxTokens: { clarify: 800, build: 8000, edit: 4000, repair: 2000 },
  /** Anonymous drafts (before sign-up): what one visitor may spend. */
  anon: {
    callsPerDraft: 15,
    /** Token bucket per IP: capacity and refill per hour. */
    perIp: { capacity: 30, perHour: 30 },
    /** Default daily ceiling on output+input tokens across ALL anonymous drafts (kill switch). */
    dailyTokenCap: 3_000_000,
  },
  /** The longest description or edit instruction a founder may send. */
  maxPromptChars: 2000,
} as const;
