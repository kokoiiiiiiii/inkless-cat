import { readChatCompletionSSE } from './sse-parser';
import {
  type ChatCompletionRequest,
  type ChatCompletionResult,
  type ChatCompletionStreamRequest,
  type ChatMessage,
  type ProviderConfig,
  ProviderError,
  type RuntimeCredentials,
} from './types';

export type CompleteOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxResponseBytes?: number;
};

export type StreamCompleteOptions = CompleteOptions & {
  onDelta: (delta: string) => void;
  idleTimeoutMs?: number;
  firstByteTimeoutMs?: number;
  maxOutputCodeUnits?: number;
};

export type OpenAICompatibleClientOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  streamTimeoutMs?: number;
  streamIdleTimeoutMs?: number;
  streamFirstByteTimeoutMs?: number;
  maxResponseBytes?: number;
};

export type ChatCompletionAdapter = {
  complete: (
    config: ProviderConfig,
    credentials: RuntimeCredentials,
    messages: ChatMessage[],
    options?: CompleteOptions,
  ) => Promise<ChatCompletionResult>;
  streamComplete: (
    config: ProviderConfig,
    credentials: RuntimeCredentials,
    messages: ChatMessage[],
    options: StreamCompleteOptions,
  ) => Promise<ChatCompletionResult>;
};

export const MAX_AI_RESPONSE_BYTES = 4 * 1024 * 1024;

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_STREAM_TIMEOUT_MS = 180_000;
const DEFAULT_STREAM_IDLE_TIMEOUT_MS = 60_000;
const DEFAULT_STREAM_FIRST_BYTE_TIMEOUT_MS = 90_000;
const SENSITIVE_QUERY_NAMES =
  /^(?:api.?key|key|token|access.?token|authorization|secret|password|credential)$/iu;
const INVALID_API_KEY_CHARACTERS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const NON_PRINTABLE_ASCII_OR_SPACE = /[^\u0020-\u007E]/u;
const INVALID_TRIMMED_API_KEY_CHARACTERS = /[^\u0021-\u007E]/u;

const isLocalDevelopmentHost = (hostname: string) =>
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname === '[::1]' ||
  hostname === '::1' ||
  hostname.endsWith('.localhost');

export const isLocalProviderBaseUrl = (rawBaseUrl: string): boolean => {
  const trimmed = rawBaseUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      isLocalDevelopmentHost(parsed.hostname)
    );
  } catch {
    return false;
  }
};

const resolvePositiveTimeout = (...candidates: Array<number | undefined>): number => {
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
      return Math.max(1, Math.floor(candidate));
    }
  }
  return DEFAULT_TIMEOUT_MS;
};

const resolveResponseByteLimit = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? Math.min(value, MAX_AI_RESPONSE_BYTES)
    : Math.min(fallback, MAX_AI_RESPONSE_BYTES);

const assertConfiguration = (config: ProviderConfig, credentials: RuntimeCredentials) => {
  const rawApiKey = credentials.apiKey;
  if (INVALID_API_KEY_CHARACTERS.test(rawApiKey) || NON_PRINTABLE_ASCII_OR_SPACE.test(rawApiKey)) {
    throw new ProviderError('invalid_api_key');
  }
  const apiKey = rawApiKey.trim();
  if (apiKey && INVALID_TRIMMED_API_KEY_CHARACTERS.test(apiKey)) {
    throw new ProviderError('invalid_api_key');
  }
  const trimmedBaseUrl = config.baseUrl.trim();
  const model = config.model.trim();
  if (!trimmedBaseUrl || !model) {
    throw new ProviderError('incomplete_config');
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(trimmedBaseUrl);
  } catch {
    throw new ProviderError('invalid_url');
  }

  if (baseUrl.protocol !== 'https:' && baseUrl.protocol !== 'http:') {
    throw new ProviderError('invalid_url');
  }
  if (baseUrl.username || baseUrl.password) {
    throw new ProviderError('embedded_credential');
  }
  const isLocalHost = isLocalDevelopmentHost(baseUrl.hostname);
  if (baseUrl.protocol !== 'https:' && !isLocalHost) {
    throw new ProviderError('insecure_url');
  }
  if (!apiKey && !isLocalHost) {
    throw new ProviderError('incomplete_config');
  }
  const hasCredentialQueryValue =
    apiKey.length > 0 && [...baseUrl.searchParams.values()].includes(apiKey);
  const hasCredentialPathSegment =
    apiKey.length > 0 &&
    baseUrl.pathname.split('/').some((segment) => {
      try {
        return decodeURIComponent(segment) === apiKey;
      } catch {
        return false;
      }
    });
  if (
    baseUrl.hash ||
    [...baseUrl.searchParams.keys()].some((name) => SENSITIVE_QUERY_NAMES.test(name)) ||
    hasCredentialQueryValue ||
    hasCredentialPathSegment ||
    (apiKey.length >= 8 && baseUrl.href.includes(apiKey))
  ) {
    throw new ProviderError('embedded_credential');
  }

  return { baseUrl, model, apiKey };
};

export const validateProviderConfiguration = (
  config: ProviderConfig,
  credentials: RuntimeCredentials,
) => {
  assertConfiguration(config, credentials);
};

export const buildChatCompletionsUrl = (baseUrl: URL): string => {
  const endpoint = new URL(baseUrl.href);
  const normalizedPath = endpoint.pathname.replace(/\/+$/u, '');
  endpoint.pathname = normalizedPath || '/';

  if (!endpoint.pathname.endsWith('/chat/completions')) {
    endpoint.pathname = `${endpoint.pathname === '/' ? '' : endpoint.pathname}/chat/completions`;
  }
  return endpoint.href;
};

const validateCompletionFinishReason = (finishReason: unknown) => {
  if (finishReason === undefined || finishReason === null) return;
  if (typeof finishReason !== 'string') {
    throw new ProviderError('incompatible_response');
  }
  switch (finishReason) {
    case 'stop': {
      return;
    }
    case 'length': {
      throw new ProviderError('stream_truncated');
    }
    case 'content_filter': {
      throw new ProviderError('stream_filtered');
    }
    case 'tool_calls':
    case 'function_call': {
      throw new ProviderError('stream_not_text');
    }
    default: {
      if (finishReason.length === 0) throw new ProviderError('incompatible_response');
      throw new ProviderError('stream_not_text');
    }
  }
};

const readCompletionContent = (value: unknown): string => {
  if (!value || typeof value !== 'object') throw new ProviderError('incompatible_response');
  const choices = (value as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new ProviderError('incompatible_response');
  }
  const firstChoice = choices[0];
  if (!firstChoice || typeof firstChoice !== 'object') {
    throw new ProviderError('incompatible_response');
  }
  validateCompletionFinishReason((firstChoice as { finish_reason?: unknown }).finish_reason);
  const message = (firstChoice as { message?: unknown }).message;
  if (!message || typeof message !== 'object') {
    throw new ProviderError('incompatible_response');
  }
  const content = (message as { content?: unknown }).content;
  if (typeof content !== 'string') throw new ProviderError('incompatible_response');
  return content;
};

const readBoundedJsonResponse = async (
  response: Response,
  maxBytes: number,
  signal: AbortSignal,
): Promise<unknown> => {
  const rawContentLength = response.headers?.get('content-length')?.trim();
  if (rawContentLength && /^\d+$/u.test(rawContentLength)) {
    const declaredBytes = Number(rawContentLength);
    if (declaredBytes > maxBytes) {
      void response.body?.cancel().catch(() => false);
      throw new ProviderError('stream_too_large');
    }
  }

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const chunks: string[] = [];
    let totalBytes = 0;
    let readEnded = false;
    const cancelReader = () => {
      void reader.cancel().catch(() => false);
    };
    signal.addEventListener('abort', cancelReader, { once: true });

    try {
      while (true) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const result = await reader.read();
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (result.done) {
          readEnded = true;
          break;
        }
        if (result.value.byteLength === 0) continue;
        totalBytes += result.value.byteLength;
        if (totalBytes > maxBytes) {
          cancelReader();
          throw new ProviderError('stream_too_large');
        }
        chunks.push(decoder.decode(result.value, { stream: true }));
      }
      chunks.push(decoder.decode());
      return JSON.parse(chunks.join('')) as unknown;
    } finally {
      signal.removeEventListener('abort', cancelReader);
      if (!readEnded) cancelReader();
      reader.releaseLock();
    }
  }

  if (typeof response.text === 'function') {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new ProviderError('stream_too_large');
    }
    return JSON.parse(text) as unknown;
  }

  return (await response.json()) as unknown;
};

const getHttpError = (statusCode: number): ProviderError => {
  if (statusCode === 401) return new ProviderError('authentication', statusCode);
  if (statusCode === 403) return new ProviderError('permission', statusCode);
  if (statusCode === 404) return new ProviderError('model_not_found', statusCode);
  if (statusCode === 402 || statusCode === 429) {
    return new ProviderError('quota_or_rate_limit', statusCode);
  }
  if (statusCode >= 500) return new ProviderError('server_error', statusCode);
  return new ProviderError('http_error', statusCode);
};

const isAbortError = (error: unknown) =>
  Boolean(error && typeof error === 'object' && 'name' in error && error.name === 'AbortError');

export const createOpenAICompatibleClient = (options: OpenAICompatibleClientOptions = {}) => {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const createRequestInit = (
    request: ChatCompletionRequest | ChatCompletionStreamRequest,
    apiKey: string,
    signal: AbortSignal,
  ): RequestInit => ({
    method: 'POST',
    headers: {
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      'Content-Type': 'application/json',
      ...(request.stream ? { Accept: 'text/event-stream' } : {}),
    },
    body: JSON.stringify(request),
    signal,
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });

  const complete = async (
    config: ProviderConfig,
    credentials: RuntimeCredentials,
    messages: ChatMessage[],
    callOptions: CompleteOptions = {},
  ): Promise<ChatCompletionResult> => {
    const { baseUrl, model, apiKey } = assertConfiguration(config, credentials);
    const url = buildChatCompletionsUrl(baseUrl);
    const request: ChatCompletionRequest = {
      model,
      messages,
      stream: false,
    };
    const controller = new AbortController();
    const timeoutMs = resolvePositiveTimeout(
      callOptions.timeoutMs,
      config.timeoutMs,
      options.timeoutMs,
      DEFAULT_TIMEOUT_MS,
    );
    const maxResponseBytes = resolveResponseByteLimit(
      callOptions.maxResponseBytes,
      options.maxResponseBytes ?? MAX_AI_RESPONSE_BYTES,
    );
    let didTimeout = false;
    const abortFromCaller = () => controller.abort();

    if (callOptions.signal?.aborted) {
      throw new ProviderError('cancelled');
    }
    callOptions.signal?.addEventListener('abort', abortFromCaller, { once: true });
    const timeoutId = globalThis.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetchImpl(url, createRequestInit(request, apiKey, controller.signal));
      if (didTimeout) throw new ProviderError('timeout');
      if (callOptions.signal?.aborted) throw new ProviderError('cancelled');

      if (!response.ok) throw getHttpError(response.status);

      let responseBody: unknown;
      try {
        responseBody = await readBoundedJsonResponse(response, maxResponseBytes, controller.signal);
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        if (didTimeout) throw new ProviderError('timeout');
        if (callOptions.signal?.aborted || isAbortError(error)) {
          throw new ProviderError('cancelled');
        }
        throw new ProviderError('incompatible_response');
      }
      if (didTimeout) throw new ProviderError('timeout');
      if (callOptions.signal?.aborted) throw new ProviderError('cancelled');
      const content = readCompletionContent(responseBody);
      return { content };
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      if (didTimeout) throw new ProviderError('timeout');
      if (callOptions.signal?.aborted || isAbortError(error)) {
        throw new ProviderError('cancelled');
      }
      throw new ProviderError('network');
    } finally {
      globalThis.clearTimeout(timeoutId);
      callOptions.signal?.removeEventListener('abort', abortFromCaller);
    }
  };

  const streamComplete = async (
    config: ProviderConfig,
    credentials: RuntimeCredentials,
    messages: ChatMessage[],
    callOptions: StreamCompleteOptions,
  ): Promise<ChatCompletionResult> => {
    const { baseUrl, model, apiKey } = assertConfiguration(config, credentials);
    const url = buildChatCompletionsUrl(baseUrl);
    const request: ChatCompletionStreamRequest = {
      model,
      messages,
      stream: true,
    };
    const controller = new AbortController();
    const timeoutMs = resolvePositiveTimeout(
      callOptions.timeoutMs,
      config.timeoutMs,
      options.streamTimeoutMs,
      DEFAULT_STREAM_TIMEOUT_MS,
    );
    const idleTimeoutMs = resolvePositiveTimeout(
      callOptions.idleTimeoutMs,
      options.streamIdleTimeoutMs,
      DEFAULT_STREAM_IDLE_TIMEOUT_MS,
    );
    const firstByteTimeoutMs = resolvePositiveTimeout(
      callOptions.firstByteTimeoutMs,
      options.streamFirstByteTimeoutMs,
      callOptions.idleTimeoutMs,
      options.streamIdleTimeoutMs,
      DEFAULT_STREAM_FIRST_BYTE_TIMEOUT_MS,
    );
    let timeoutKind: 'total' | 'idle' | null = null;
    let idleTimeoutId: ReturnType<typeof globalThis.setTimeout> | undefined;
    const abortFromCaller = () => controller.abort();
    const armIdleTimeout = (durationMs: number) => {
      if (idleTimeoutId !== undefined) globalThis.clearTimeout(idleTimeoutId);
      idleTimeoutId = globalThis.setTimeout(
        () => {
          timeoutKind = 'idle';
          controller.abort();
        },
        Math.max(1, durationMs),
      );
    };

    if (callOptions.signal?.aborted) throw new ProviderError('cancelled');
    callOptions.signal?.addEventListener('abort', abortFromCaller, { once: true });
    const totalTimeoutId = globalThis.setTimeout(() => {
      timeoutKind = 'total';
      controller.abort();
    }, timeoutMs);
    armIdleTimeout(firstByteTimeoutMs);

    try {
      const response = await fetchImpl(url, createRequestInit(request, apiKey, controller.signal));
      if (timeoutKind) throw new ProviderError('timeout');
      if (callOptions.signal?.aborted) throw new ProviderError('cancelled');
      if (!response.ok) throw getHttpError(response.status);

      const contentType = response.headers?.get('content-type');
      if (
        contentType &&
        contentType.split(';', 1)[0]?.trim().toLowerCase() !== 'text/event-stream'
      ) {
        throw new ProviderError('stream_unsupported');
      }
      if (!response.body) throw new ProviderError('stream_unsupported');

      armIdleTimeout(idleTimeoutMs);

      const content = await readChatCompletionSSE(response.body, {
        signal: controller.signal,
        onDelta: callOptions.onDelta,
        ...(callOptions.maxOutputCodeUnits === undefined
          ? {}
          : { maxContentCodeUnits: callOptions.maxOutputCodeUnits }),
        onChunk: (byteLength) => {
          if (byteLength > 0 && !controller.signal.aborted) armIdleTimeout(idleTimeoutMs);
        },
      });
      if (timeoutKind) throw new ProviderError('timeout');
      if (callOptions.signal?.aborted) throw new ProviderError('cancelled');
      return { content };
    } catch (error) {
      if (timeoutKind) throw new ProviderError('timeout');
      if (callOptions.signal?.aborted) throw new ProviderError('cancelled');
      if (error instanceof ProviderError) throw error;
      if (isAbortError(error)) throw new ProviderError('cancelled');
      throw new ProviderError('network');
    } finally {
      globalThis.clearTimeout(totalTimeoutId);
      if (idleTimeoutId !== undefined) globalThis.clearTimeout(idleTimeoutId);
      callOptions.signal?.removeEventListener('abort', abortFromCaller);
    }
  };

  return { complete, streamComplete };
};

export const openAICompatibleClient: ChatCompletionAdapter = createOpenAICompatibleClient();
