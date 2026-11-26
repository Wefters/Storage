package dev.wefter.bridge

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/** Stores string values in a private `SharedPreferences` file. The JavaScript side handles JSON encoding. */
class StoragePlugin(context: Context, dispatcher: BridgeDispatcher) :
        WefterPlugin(context, dispatcher) {

    /** Stores `value` under `key`. */
    @WefterMethod
    fun set(payload: JSONObject, callback: (Result<Any>) -> Unit) {
        val key = validateKey(payload, callback) ?: return

        if (!payload.has("value") || payload.isNull("value")) {
            reject(callback, "VALUE_REQUIRED", "A value is required.")
            return
        }

        val value =
                when (val raw = payload.get("value")) {
                    is String -> raw
                    else -> raw.toString()
                }

        try {
            if (prefs().edit().putString(key, value).commit()) {
                resolve(callback, JSONObject().put("success", true))
            } else {
                reject(callback, "WRITE_FAILED", "Could not write to storage.")
            }
        } catch (e: Exception) {
            reject(callback, "WRITE_FAILED", e.message ?: "Could not write to storage.")
        }
    }

    /** Reads the value stored under `key`; `null` when there is none. */
    @WefterMethod
    fun get(payload: JSONObject, callback: (Result<Any>) -> Unit) {
        val key = validateKey(payload, callback) ?: return

        try {
            val stored = prefs().getString(key, null)
            resolve(callback, JSONObject().put("value", stored ?: JSONObject.NULL))
        } catch (e: Exception) {
            reject(callback, "READ_FAILED", e.message ?: "Could not read from storage.")
        }
    }

    /** Deletes the value stored under `key`. */
    @WefterMethod
    fun remove(payload: JSONObject, callback: (Result<Any>) -> Unit) {
        val key = validateKey(payload, callback) ?: return

        try {
            prefs().edit().remove(key).commit()
            resolve(callback, JSONObject().put("success", true))
        } catch (e: Exception) {
            reject(callback, "WRITE_FAILED", e.message ?: "Could not remove from storage.")
        }
    }

    /** Deletes every stored value. */
    @WefterMethod
    fun clear(payload: JSONObject, callback: (Result<Any>) -> Unit) {
        try {
            prefs().edit().clear().commit()
            resolve(callback, JSONObject().put("success", true))
        } catch (e: Exception) {
            reject(callback, "WRITE_FAILED", e.message ?: "Could not clear storage.")
        }
    }

    /** Every stored key. */
    @WefterMethod
    fun keys(payload: JSONObject, callback: (Result<Any>) -> Unit) {
        try {
            val keys = JSONArray()
            for (storedKey in prefs().all.keys) {
                keys.put(storedKey)
            }
            resolve(callback, JSONObject().put("keys", keys))
        } catch (e: Exception) {
            reject(callback, "READ_FAILED", e.message ?: "Could not read storage keys.")
        }
    }

    /**
     * The trimmed `key` from the payload, or `null` after rejecting the call when it is missing, empty or
     * too
     * long.
     */
    private fun validateKey(payload: JSONObject, callback: (Result<Any>) -> Unit): String? {
        if (!payload.has("key") || payload.isNull("key")) {
            reject(callback, "KEY_REQUIRED", "A key is required.")
            return null
        }

        val key = payload.optString("key", "").trim()
        if (key.isEmpty()) {
            reject(callback, "KEY_EMPTY", "The key must not be empty or whitespace-only.")
            return null
        }
        if (key.length > MAX_KEY_LENGTH) {
            reject(callback, "KEY_TOO_LONG", "The key must not exceed $MAX_KEY_LENGTH characters.")
            return null
        }
        return key
    }

    /** The private preferences file that holds the values. */
    private fun prefs(): SharedPreferences =
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    companion object {
        private const val PREFS_NAME = "dev.wefter.plugins.storage"
        private const val MAX_KEY_LENGTH = 512
    }
}
