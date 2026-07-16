import { MAX_ARRAY_ITEMS } from "./constants.js";
import { canonicalJson } from "./canonicalJson.js";

export type SensitiveDataKind =
  | "private_key"
  | "openai_api_key"
  | "github_token"
  | "slack_token"
  | "google_api_key"
  | "bearer_token"
  | "database_url"
  | "credential_assignment";

export interface SensitiveDataMatch {
  kind: SensitiveDataKind;
  field_path: string;
}

export interface PayloadBounds {
  label: string;
  max_bytes: number;
  max_items?: number;
  max_depth?: number;
}

const SPECIFIC_SECRET_PATTERNS: ReadonlyArray<readonly [SensitiveDataKind, RegExp]> = [
  ["private_key", /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/],
  ["openai_api_key", /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/],
  ["github_token", /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ["slack_token", /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ["google_api_key", /\bAIza[A-Za-z0-9_-]{20,}\b/],
  ["database_url", /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqps?):\/\/[^\s:/]+:[^\s/@]+@/i]
];

const BEARER_TOKEN_PATTERN = /\bbearer\s+[A-Za-z0-9._~+/-]{8,}={0,2}\b/i;
const CREDENTIAL_ASSIGNMENT_PATTERN = /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?key|auth[_-]?token|token)\b\s*[:=]\s*(?:"[^"\r\n]+"|'[^'\r\n]+'|[^\s"',;}\]]+)/i;

export function detectSensitiveData(value: unknown): SensitiveDataMatch[] {
  const matches: SensitiveDataMatch[] = [];
  const active = new WeakSet<object>();

  visitStrings(value, "$", active, (text, fieldPath) => {
    for (const kind of classifySensitiveData(text)) {
      if (!matches.some((match) => match.kind === kind && match.field_path === fieldPath)) {
        matches.push({ kind, field_path: fieldPath });
      }
    }
  });

  return matches;
}

export function assertPayloadBounds(value: unknown, limits: PayloadBounds): void {
  assertPositiveInteger(limits.max_bytes, "max_bytes");
  const maxItems = limits.max_items ?? MAX_ARRAY_ITEMS;
  const maxDepth = limits.max_depth ?? MAX_ARRAY_ITEMS;
  assertPositiveInteger(maxItems, "max_items");
  assertPositiveInteger(maxDepth, "max_depth");

  const active = new WeakSet<object>();
  validateShape(value, limits.label, 0, maxDepth, maxItems, active);

  const bytes = Buffer.byteLength(typeof value === "string" ? value : canonicalJson(value), "utf8");
  if (bytes > limits.max_bytes) {
    throw new Error(`${limits.label} exceeds ${limits.max_bytes} bytes.`);
  }
}

function classifySensitiveData(text: string): SensitiveDataKind[] {
  const specificKinds = SPECIFIC_SECRET_PATTERNS
    .filter(([, pattern]) => pattern.test(text))
    .map(([kind]) => kind);
  if (specificKinds.length > 0) return specificKinds;
  if (BEARER_TOKEN_PATTERN.test(text)) return ["bearer_token"];
  if (CREDENTIAL_ASSIGNMENT_PATTERN.test(text)) return ["credential_assignment"];
  return [];
}

function visitStrings(
  value: unknown,
  fieldPath: string,
  active: WeakSet<object>,
  visit: (text: string, fieldPath: string) => void
): void {
  if (typeof value === "string") {
    visit(value, fieldPath);
    return;
  }
  if (value === null || typeof value !== "object" || active.has(value)) return;
  active.add(value);

  try {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visitStrings(item, `${fieldPath}[${index}]`, active, visit));
      return;
    }

    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      const keyPath = appendFieldPath(fieldPath, key, classifySensitiveData(key).length > 0);
      visit(key, keyPath);
      visitStrings(item, keyPath, active, visit);
    }
  } finally {
    active.delete(value);
  }
}

function appendFieldPath(parent: string, key: string, sensitive: boolean): string {
  const safeKey = sensitive ? "<sensitive-key>" : key;
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(safeKey)
    ? `${parent}.${safeKey}`
    : `${parent}[${JSON.stringify(safeKey)}]`;
}

function validateShape(
  value: unknown,
  label: string,
  depth: number,
  maxDepth: number,
  maxItems: number,
  active: WeakSet<object>
): void {
  if (value === null || typeof value !== "object") return;
  if (depth >= maxDepth) throw new Error(`${label} exceeds maximum depth ${maxDepth}.`);
  if (active.has(value)) throw new Error(`${label} contains a circular reference.`);
  active.add(value);

  try {
    if (Array.isArray(value)) {
      if (value.length > maxItems) throw new Error(`${label} exceeds ${maxItems} array items.`);
      value.forEach((item) => validateShape(item, label, depth + 1, maxDepth, maxItems, active));
      return;
    }

    for (const item of Object.values(value as Record<string, unknown>)) {
      validateShape(item, label, depth + 1, maxDepth, maxItems, active);
    }
  } finally {
    active.delete(value);
  }
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${label} must be a positive integer.`);
}
