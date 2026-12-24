const SINGLE_JSON_CODE_FENCE = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/iu;

/**
 * Unwraps a single outer Markdown JSON code fence (` ```json ... ``` `) when
 * the entire trimmed response is wrapped in one fenced block. Responses with
 * surrounding prose or nested fences are returned trimmed as-is so callers
 * reject malformed or injected output.
 */
export const stripJsonCodeFence = (raw: string): string => {
  const trimmed = raw.trim();
  const match = SINGLE_JSON_CODE_FENCE.exec(trimmed);
  if (!match) return trimmed;
  const inner = match[1]?.trim() ?? '';
  if (!inner || inner.includes('```')) return trimmed;
  return inner;
};
