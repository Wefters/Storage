// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { installMockBridge, uninstallMockBridge } from "@wefterjs/core/testing";
import { WefterBridgeError } from "@wefterjs/core";
import { Storage } from "../src/index.js";

function installStore(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));

  installMockBridge({
    storage: (method, payload) => {
      const p = (payload ?? {}) as { key?: string; value?: string };
      switch (method) {
        case "set":
          store.set(p.key as string, p.value as string);
          return { success: true };
        case "get": {
          const value = store.get(p.key as string);
          return { value: value === undefined ? null : value };
        }
        case "remove":
          store.delete(p.key as string);
          return { success: true };
        case "clear":
          store.clear();
          return { success: true };
        case "keys":
          return { keys: [...store.keys()] };
        default:
          throw new Error(`Unexpected method "${method}"`);
      }
    },
  });

  return store;
}

afterEach(() => {
  uninstallMockBridge();
});

describe("Storage.set / Storage.get round-trips", () => {
  it("stores and retrieves a plain string", async () => {
    const store = installStore();

    await Storage.set({ key: "greeting", value: "hello world" });

    expect(store.get("greeting")).toBe('"hello world"');
    expect(await Storage.get({ key: "greeting" })).toEqual({ value: "hello world" });
  });

  it("stores and retrieves a nested object", async () => {
    installStore();
    const profile = {
      name: "Ada",
      theme: "dark",
      settings: { notifications: true, retries: 3, tags: ["a", "b"] },
    };

    await Storage.set({ key: "profile", value: profile });

    expect(await Storage.get({ key: "profile" })).toEqual({ value: profile });
  });

  it("stores and retrieves arrays", async () => {
    installStore();
    await Storage.set({ key: "list", value: [1, "two", { three: 3 }] });

    expect(await Storage.get({ key: "list" })).toEqual({ value: [1, "two", { three: 3 }] });
  });

  it("stores and retrieves numbers, including zero", async () => {
    installStore();
    await Storage.set({ key: "count", value: 42 });
    await Storage.set({ key: "zero", value: 0 });

    expect(await Storage.get<number>({ key: "count" })).toEqual({ value: 42 });
    expect(await Storage.get<number>({ key: "zero" })).toEqual({ value: 0 });
  });

  it("stores and retrieves booleans, including false", async () => {
    installStore();
    await Storage.set({ key: "on", value: true });
    await Storage.set({ key: "off", value: false });

    expect(await Storage.get<boolean>({ key: "on" })).toEqual({ value: true });
    expect(await Storage.get<boolean>({ key: "off" })).toEqual({ value: false });
  });

  it("stores and retrieves an empty string", async () => {
    installStore();
    await Storage.set({ key: "blank", value: "" });

    expect(await Storage.get({ key: "blank" })).toEqual({ value: "" });
  });

  it("supports generic typing on get", async () => {
    installStore();
    interface Prefs {
      theme: "light" | "dark";
    }
    await Storage.set({ key: "prefs", value: { theme: "dark" } satisfies Prefs });

    const result = await Storage.get<Prefs>({ key: "prefs" });
    expect(result.value?.theme).toBe("dark");
  });
});

describe("Storage.get fallbacks", () => {
  it("returns null for a key that was never set", async () => {
    installStore();
    expect(await Storage.get({ key: "missing" })).toEqual({ value: null });
  });

  it("returns raw text when the stored value is not valid JSON", async () => {
    installStore({ legacy: "just some plain text", broken: "{not json" });

    expect(await Storage.get({ key: "legacy" })).toEqual({ value: "just some plain text" });
    expect(await Storage.get({ key: "broken" })).toEqual({ value: "{not json" });
  });
});

describe("Storage.remove", () => {
  it("deletes a single entry", async () => {
    installStore();
    await Storage.set({ key: "temp", value: "x" });

    expect(await Storage.remove({ key: "temp" })).toEqual({ success: true });
    expect(await Storage.get({ key: "temp" })).toEqual({ value: null });
  });

  it("resolves with success even when the key does not exist", async () => {
    installStore();
    expect(await Storage.remove({ key: "never-existed" })).toEqual({ success: true });
  });
});

describe("Storage.clear", () => {
  it("wipes every entry in the namespace", async () => {
    installStore();
    await Storage.set({ key: "a", value: 1 });
    await Storage.set({ key: "b", value: 2 });

    expect(await Storage.clear()).toEqual({ success: true });
    expect(await Storage.keys()).toEqual({ keys: [] });
    expect(await Storage.get({ key: "a" })).toEqual({ value: null });
  });
});

describe("Storage.keys", () => {
  it("lists every stored key", async () => {
    installStore();
    await Storage.set({ key: "one", value: 1 });
    await Storage.set({ key: "two", value: 2 });
    await Storage.set({ key: "three", value: 3 });

    const { keys } = await Storage.keys();
    expect(new Set(keys)).toEqual(new Set(["one", "two", "three"]));
  });

  it("returns an empty list for a fresh namespace", async () => {
    installStore();
    expect(await Storage.keys()).toEqual({ keys: [] });
  });
});

describe("key validation", () => {
  it("rejects a missing key with KEY_REQUIRED", async () => {
    installStore();
    const call = Storage.get({} as { key: string });

    await expect(call).rejects.toBeInstanceOf(WefterBridgeError);
    await expect(call).rejects.toMatchObject({ code: "KEY_REQUIRED" });
  });

  it("rejects an empty key with KEY_EMPTY", async () => {
    installStore();
    await expect(Storage.set({ key: "", value: 1 })).rejects.toMatchObject({ code: "KEY_EMPTY" });
    await expect(Storage.set({ key: "   ", value: 1 })).rejects.toMatchObject({ code: "KEY_EMPTY" });
  });

  it("rejects an over-long key with KEY_TOO_LONG", async () => {
    installStore();
    const call = Storage.set({ key: "k".repeat(513), value: 1 });

    await expect(call).rejects.toBeInstanceOf(WefterBridgeError);
    await expect(call).rejects.toMatchObject({ code: "KEY_TOO_LONG" });
  });
});

describe("value validation", () => {
  it("rejects a missing value with VALUE_REQUIRED", async () => {
    installStore();
    await expect(Storage.set({ key: "k" } as { key: string; value: unknown })).rejects.toMatchObject({
      code: "VALUE_REQUIRED",
    });
  });

  it("rejects an undefined value with VALUE_REQUIRED", async () => {
    installStore();
    await expect(Storage.set({ key: "k", value: undefined })).rejects.toMatchObject({
      code: "VALUE_REQUIRED",
    });
  });

  it("rejects a null value with VALUE_REQUIRED", async () => {
    installStore();
    await expect(Storage.set({ key: "k", value: null })).rejects.toMatchObject({
      code: "VALUE_REQUIRED",
    });
  });

  it("rejects a value that cannot be serialized to JSON", async () => {
    installStore();
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    await expect(Storage.set({ key: "k", value: circular })).rejects.toMatchObject({
      code: "VALUE_REQUIRED",
    });
  });
});

describe("error propagation", () => {
  it("surfaces a native rejection as a WefterBridgeError", async () => {
    installMockBridge({
      storage: () => {
        throw new Error("Could not write to storage.");
      },
    });

    const call = Storage.set({ key: "k", value: 1 });

    await expect(call).rejects.toBeInstanceOf(WefterBridgeError);
    await expect(call).rejects.toMatchObject({
      code: "MOCK_ERROR",
      message: "Could not write to storage.",
    });
  });
});
