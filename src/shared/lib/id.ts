export const createId = (prefix: string): string => {
  const randomPart =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replaceAll('-', '').slice(0, 16)
      : `${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
  return `${prefix}-${randomPart}`;
};
