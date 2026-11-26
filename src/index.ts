/**
 * Simple persistent key-value storage for app data, kept in the app's preferences (`UserDefaults` on iOS,
 * `SharedPreferences` on Android). Values are stored as JSON, so any JSON-serialisable value can be saved.
 * Use SecureStorage for secrets.
 */

import { definePlugin, WefterBridgeError, type WefterErrorCode } from "@wefterjs/core";

/** Longest allowed key, in characters. */
export const MAX_KEY_LENGTH = 512;

/** A value to store under `key`. It must be JSON-serialisable and not `null` or `undefined`. */
export interface StorageSetOptions {
  key: string;
  value: unknown;
}

/** The key to read. */
export interface StorageGetOptions {
  key: string;
}

/** The stored value, or `null` when there is none. */
export interface StorageGetResult<T = unknown> {
  value: T | null;
}

/** The key to delete. */
export interface StorageRemoveOptions {
  key: string;
}

/** Returned by successful writes. */
export interface StorageWriteResult {
  success: true;
}

/** Every stored key. */
export interface StorageKeysResult {
  keys: string[];
}

/** What native code returns: the stored JSON text. */
interface NativeGetResult {
  value: string | null;
}

/** Native methods, which store strings. */
const native = definePlugin<{
  set: (options: { key: string; value: string }) => Promise<StorageWriteResult>;
  get: (options: { key: string }) => Promise<NativeGetResult>;
  remove: (options: { key: string }) => Promise<StorageWriteResult>;
  clear: () => Promise<StorageWriteResult>;
  keys: () => Promise<StorageKeysResult>;
}>("storage", { set: true, get: true, remove: true, clear: true, keys: true });

/** Throws a bridge error with `code`, the same way a native rejection would. */
function fail(code: string, message: string): never {
  throw new WefterBridgeError(code as WefterErrorCode, message);
}

/** Trims a key and checks that it is a non-empty string no longer than {@link MAX_KEY_LENGTH}. */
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

/** The Storage plugin. */
export const Storage = {
  /**
   * Stores `value` under `key`, replacing any previous value.
   *
   * @throws {WefterBridgeError} `KEY_REQUIRED`, `KEY_EMPTY`, `KEY_TOO_LONG` or `VALUE_REQUIRED` for invalid
   *   input.
   */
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

  /** Reads the value stored under `key`. Values that are not valid JSON are returned as stored. */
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

  /** Deletes the value stored under `key`. */
  async remove(options: StorageRemoveOptions): Promise<StorageWriteResult> {
    const key = normalizeKey(options?.key);
    return native.remove({ key });
  },

  /** Deletes every stored value. */
  clear(): Promise<StorageWriteResult> {
    return native.clear();
  },

  /** Lists every stored key. */
  keys(): Promise<StorageKeysResult> {
    return native.keys();
  },
};
