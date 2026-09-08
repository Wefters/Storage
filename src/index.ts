import { definePlugin, WefterBridgeError, type WefterErrorCode } from "@wefterjs/core";

export const MAX_KEY_LENGTH = 512;

export interface StorageSetOptions {
  key: string;
  value: unknown;
}

export interface StorageGetOptions {
  key: string;
}

export interface StorageGetResult<T = unknown> {
  value: T | null;
}

export interface StorageRemoveOptions {
  key: string;
}

export interface StorageWriteResult {
  success: true;
}

export interface StorageKeysResult {
  keys: string[];
}

interface NativeGetResult {
  value: string | null;
}

const native = definePlugin<{
  set: (options: { key: string; value: string }) => Promise<StorageWriteResult>;
  get: (options: { key: string }) => Promise<NativeGetResult>;
  remove: (options: { key: string }) => Promise<StorageWriteResult>;
  clear: () => Promise<StorageWriteResult>;
  keys: () => Promise<StorageKeysResult>;
}>("storage", { set: true, get: true, remove: true, clear: true, keys: true });

function fail(code: string, message: string): never {
  throw new WefterBridgeError(code as WefterErrorCode, message);
}

function normalizeKey(key: unknown): string {
  if (key === undefined || key === null) {
    fail("KEY_REQUIRED", "A key is required.");
  }
  if (typeof key !== "string") {
    fail("KEY_REQUIRED", "The key must be a string.");
  }
  const trimmed = key.trim();
  if (trimmed.length === 0) {
    fail("KEY_EMPTY", "The key must not be empty or whitespace-only.");
  }
  if (trimmed.length > MAX_KEY_LENGTH) {
    fail("KEY_TOO_LONG", `The key must not exceed ${MAX_KEY_LENGTH} characters.`);
  }
  return trimmed;
}

export const Storage = {
  async set(options: StorageSetOptions): Promise<StorageWriteResult> {
    const key = normalizeKey(options?.key);

    if (!options || !("value" in options) || options.value === undefined || options.value === null) {
      fail("VALUE_REQUIRED", "A value is required.");
    }

    let serialized: string | undefined;
    try {
      serialized = JSON.stringify(options.value);
    } catch (error) {
      fail(
        "VALUE_REQUIRED",
        `The value could not be serialized to JSON: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (serialized === undefined) {
      fail("VALUE_REQUIRED", "The value could not be serialized to JSON.");
    }

    return native.set({ key, value: serialized });
  },

  async get<T = unknown>(options: StorageGetOptions): Promise<StorageGetResult<T>> {
    const key = normalizeKey(options?.key);

    const { value } = await native.get({ key });
    if (value === null || value === undefined) {
      return { value: null };
    }

    try {
      return { value: JSON.parse(value) as T };
    } catch {
      return { value: value as unknown as T };
    }
  },

  async remove(options: StorageRemoveOptions): Promise<StorageWriteResult> {
    const key = normalizeKey(options?.key);
    return native.remove({ key });
  },

  clear(): Promise<StorageWriteResult> {
    return native.clear();
  },

  keys(): Promise<StorageKeysResult> {
    return native.keys();
  },
};
