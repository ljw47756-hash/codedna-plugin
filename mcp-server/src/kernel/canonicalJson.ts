import { createHash } from "node:crypto";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Canonical JSON rejects non-finite numbers.");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.some((key) => typeof key === "symbol")) {
      throw new Error("Canonical JSON rejects symbol properties.");
    }
    for (const key of ownKeys) {
      if (key === "length") continue;
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= value.length || String(index) !== key) {
        throw new Error("Canonical JSON rejects custom array properties.");
      }
    }
    const items: string[] = [];
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor) {
        throw new Error("Canonical JSON rejects sparse arrays.");
      }
      if (!("value" in descriptor)) {
        throw new Error("Canonical JSON rejects accessor properties.");
      }
      items.push(canonicalJson(descriptor.value));
    }
    return `[${items.join(",")}]`;
  }
  if (typeof value === "object") {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("Canonical JSON rejects non-plain objects.");
    }
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.some((key) => typeof key === "symbol")) {
      throw new Error("Canonical JSON rejects symbol properties.");
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const entries = (ownKeys as string[]).sort().map((key) => {
      const descriptor = descriptors[key];
      if (!descriptor.enumerable) {
        throw new Error("Canonical JSON rejects non-enumerable properties.");
      }
      if (!("value" in descriptor)) {
        throw new Error("Canonical JSON rejects accessor properties.");
      }
      return `${JSON.stringify(key)}:${canonicalJson(descriptor.value)}`;
    });
    return `{${entries.join(",")}}`;
  }
  throw new Error(`Canonical JSON rejects ${typeof value}.`);
}

export function sha256Canonical(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}
