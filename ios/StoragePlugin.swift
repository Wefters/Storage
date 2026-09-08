import Foundation

final class StoragePlugin: WefterPlugin {

    private let suiteName = "dev.wefter.plugins.storage"
    private let maxKeyLength = 512

    private var suite: UserDefaults? {
        UserDefaults(suiteName: suiteName)
    }

    // @WefterMethod
    func set(payload: [String: Any], callback: @escaping (Result<Any, Error>) -> Void) throws {
        guard let key = validatedKey(payload, callback) else { return }

        guard let rawValue = payload["value"], !(rawValue is NSNull) else {
            reject(callback, code: "VALUE_REQUIRED", message: "A value is required.")
            return
        }

        guard let store = suite else {
            reject(callback, code: "WRITE_FAILED", message: "Could not open the storage suite.")
            return
        }

        store.set(stringify(rawValue), forKey: key)
        resolve(callback, data: ["success": true])
    }

    // @WefterMethod
    func get(payload: [String: Any], callback: @escaping (Result<Any, Error>) -> Void) throws {
        guard let key = validatedKey(payload, callback) else { return }

        guard let store = suite else {
            reject(callback, code: "READ_FAILED", message: "Could not open the storage suite.")
            return
        }

        if let value = store.string(forKey: key) {
            resolve(callback, data: ["value": value])
        } else {
            resolve(callback, data: ["value": NSNull()])
        }
    }

    // @WefterMethod
    func remove(payload: [String: Any], callback: @escaping (Result<Any, Error>) -> Void) throws {
        guard let key = validatedKey(payload, callback) else { return }

        guard let store = suite else {
            reject(callback, code: "WRITE_FAILED", message: "Could not open the storage suite.")
            return
        }

        store.removeObject(forKey: key)
        resolve(callback, data: ["success": true])
    }

    // @WefterMethod
    func clear(payload: [String: Any], callback: @escaping (Result<Any, Error>) -> Void) throws {
        guard let store = suite else {
            reject(callback, code: "WRITE_FAILED", message: "Could not open the storage suite.")
            return
        }

        store.removePersistentDomain(forName: suiteName)
        resolve(callback, data: ["success": true])
    }

    // @WefterMethod
    func keys(payload: [String: Any], callback: @escaping (Result<Any, Error>) -> Void) throws {
        let domain = suite?.persistentDomain(forName: suiteName) ?? [:]
        resolve(callback, data: ["keys": Array(domain.keys)])
    }

    private func stringify(_ value: Any) -> String {
        if let string = value as? String {
            return string
        }
        if JSONSerialization.isValidJSONObject(value),
            let data = try? JSONSerialization.data(withJSONObject: value),
            let json = String(data: data, encoding: .utf8) {
            return json
        }
        return String(describing: value)
    }

    private func validatedKey(
        _ payload: [String: Any],
        _ callback: @escaping (Result<Any, Error>) -> Void
    ) -> String? {
        guard let rawKey = payload["key"], !(rawKey is NSNull) else {
            reject(callback, code: "KEY_REQUIRED", message: "A key is required.")
            return nil
        }
        guard let stringKey = rawKey as? String else {
            reject(callback, code: "KEY_REQUIRED", message: "The key must be a string.")
            return nil
        }

        let key = stringKey.trimmingCharacters(in: .whitespacesAndNewlines)
        if key.isEmpty {
            reject(callback, code: "KEY_EMPTY", message: "The key must not be empty or whitespace-only.")
            return nil
        }
        if key.count > maxKeyLength {
            reject(callback, code: "KEY_TOO_LONG", message: "The key must not exceed \(maxKeyLength) characters.")
            return nil
        }
        return key
    }
}
