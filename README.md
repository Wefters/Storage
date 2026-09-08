# @wefterjs/storage

Official Wefter plugin for fast, unencrypted key-value persistence on Android (SharedPreferences) and iOS (UserDefaults).

## Features

- Fast unencrypted key-value store using native platform engines.
- Automatic JSON serialization and deserialization for objects, arrays, numbers, booleans, and strings.
- Isolated namespace (`dev.wefter.plugins.storage`) so operations do not conflict with system or other plugin preferences.
- Typed generic `get<T>()` method for compile-time type safety.
- Key length validation (1 to 512 characters) and whitespace trimming.

## When to use storage

Use this plugin for general application state:

- User interface preferences (theme, layout settings)
- Cached responses and feature flag toggles
- Draft text and form progress
- User profile information

For sensitive credentials such as passwords, JWT tokens, and private keys, use [`@wefterjs/secure-storage`](https://github.com/Wefters/SecureStorage) instead. SecureStorage provides hardware-backed encryption at the cost of cryptographic overhead.

## Installation and setup

Install the plugin package in your Wefter application:

```bash
wefter add @wefterjs/storage
wefter sync
```

No additional runtime permissions are required on either platform.

## JavaScript API reference

Import `Storage` from `@wefterjs/storage`:

```ts
import { Storage } from "@wefterjs/storage";
```

### Store a value

Values are automatically serialized to JSON before crossing the bridge:

```ts
// Store primitive strings or numbers
await Storage.set({ key: "theme", value: "dark" });
await Storage.set({ key: "fontSize", value: 16 });

// Store objects and arrays directly
await Storage.set({
  key: "user_preferences",
  value: {
    notificationsEnabled: true,
    recentSearches: ["wefter", "plugins", "cli"],
  },
});
```

Resolves with `{ success: true }`.

### Retrieve a value

Retrieve and parse stored values with generic type annotations:

```ts
interface Preferences {
  notificationsEnabled: boolean;
  recentSearches: string[];
}

const { value } = await Storage.get<Preferences>({ key: "user_preferences" });

if (value !== null) {
  console.log("Notifications:", value.notificationsEnabled);
  console.log("Recent searches:", value.recentSearches);
} else {
  console.log("Key does not exist");
}
```

If the key does not exist, `value` is `null`. If the stored value is plain text that is not valid JSON, it is returned as a plain string without throwing an error.

### Remove an item

Deletes a single entry by key:

```ts
await Storage.remove({ key: "theme" });
```

Resolves with `{ success: true }` even if the key did not exist.

### Clear all items

Clears all stored entries in the `dev.wefter.plugins.storage` namespace:

```ts
await Storage.clear();
```

Resolves with `{ success: true }`. Other application settings and system preferences remain untouched.

### List all keys

Returns an array of all keys currently stored in the namespace:

```ts
const { keys } = await Storage.keys();
console.log("Stored keys:", keys);
```

## Error handling

If validation fails, the method throws a `WefterBridgeError`:

```ts
import { WefterBridgeError } from "@wefterjs/core";

try {
  await Storage.set({ key: "", value: "test" });
} catch (error) {
  if (error instanceof WefterBridgeError) {
    console.error("Storage error code:", error.code);
    console.error("Storage error message:", error.message);
  }
}
```

Error codes include:

- `KEY_REQUIRED`: The key argument was missing, null, or not a string.
- `KEY_EMPTY`: The key was empty or whitespace only.
- `KEY_TOO_LONG`: The key exceeded 512 characters.
- `VALUE_REQUIRED`: The value was missing, null, or could not be serialized to JSON.
- `WRITE_FAILED`: The native disk write operation failed.
- `READ_FAILED`: The native store could not be read.

## Platform implementation notes

### Android

- Uses `android.content.SharedPreferences` in private mode (`MODE_PRIVATE`).
- Data is written synchronously to `/data/data/<package>/shared_prefs/dev.wefter.plugins.storage.xml` using `.commit()`.

### iOS

- Uses `UserDefaults(suiteName: "dev.wefter.plugins.storage")`.
- Stores JSON strings under the dedicated suite domain to prevent key collisions with other libraries.

## License

[MIT](LICENSE) © 2026 Sandip Ghimire
