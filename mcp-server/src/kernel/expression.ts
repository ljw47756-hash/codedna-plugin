import { sha256Canonical } from "./canonicalJson.js";
import { GitLineage } from "./gitLineage.js";
import { readExpressionIndex } from "./indexes.js";
import { LedgerStore } from "./ledger.js";
import { projectStorageRoot, readProjectMarker } from "./projectIdentity.js";
import type {
  ExpressedGene,
  ExpressGenesResult,
  GeneIndexRecord,
  GeneKind,
  GeneRelationship,
  GeneScope,
  MutationAuthority,
  ProjectGene,
  TaskContext
} from "./types.js";

const MAX_EXPRESSION_BYTES = 6_144;
const MAX_SELECTED_PAYLOADS = 12;
const MAX_CONTEXT_ITEMS = 64;
const MAX_CONTEXT_TEXT_BYTES = 256;
const SEMANTIC_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const KIND_PRIORITY: Record<GeneKind, number> = {
  hard_constraint: 0,
  contract: 1,
  invariant: 2,
  decision: 3,
  preference: 4
};

export interface ExpressionEngineInput {
  project_root: string;
  git_head: string | null;
  task_context: TaskContext;
}

export interface GitLineageReader {
  resolveHead(projectRoot: string): Promise<string | null>;
  isAncestor(projectRoot: string, anchor: string, head: string): Promise<boolean>;
}

export interface ExpressionEngineOptions {
  data_root: string;
  git_lineage?: GitLineageReader;
}

interface MatchedRecord {
  record: GeneIndexRecord;
  reasons: string[];
}

export class ExpressionEngine {
  private readonly data_root: string;
  private readonly git_lineage: GitLineageReader;

  constructor(options: ExpressionEngineOptions) {
    if (typeof options.data_root !== "string" || options.data_root.length === 0) {
      throw new Error("EXPRESSION_DATA_ROOT_INVALID");
    }
    this.data_root = options.data_root;
    this.git_lineage = options.git_lineage ?? new GitLineage();
  }

  async express(rawInput: ExpressionEngineInput): Promise<ExpressGenesResult> {
    const input = validateInput(rawInput);
    let marker;
    try {
      marker = await readProjectMarker(input.project_root);
    } catch {
      return degraded(null, null, "project_marker_unreadable");
    }
    if (!marker) return needsObservation();

    const storageRoot = projectStorageRoot(this.data_root, marker.project_id);
    const ledger = new LedgerStore({
      project_storage_root: storageRoot,
      project_id: marker.project_id
    });
    let head;
    try {
      head = await ledger.readHead();
    } catch {
      return degraded(marker.project_id, null, "ledger_head_unreadable");
    }
    if (!head) return needsObservation(marker.project_id);

    let indexResult;
    try {
      indexResult = await readExpressionIndex(
        { project_storage_root: storageRoot },
        head.event_hash
      );
    } catch {
      return degraded(marker.project_id, head.event_hash, "expression_index_unreadable");
    }
    if (indexResult.status !== "ok" || !indexResult.index) {
      return degraded(
        marker.project_id,
        head.event_hash,
        `expression_index_${indexResult.status}`
      );
    }
    if (indexResult.index.project_id !== marker.project_id) {
      return degraded(marker.project_id, head.event_hash, "expression_index_project_mismatch");
    }
    if (!validIndexIdentifiers(indexResult.index.genes)) {
      return degraded(marker.project_id, head.event_hash, "expression_index_invalid");
    }

    let realGitHead: string | null;
    try {
      realGitHead = await this.git_lineage.resolveHead(input.project_root);
    } catch {
      return degraded(marker.project_id, head.event_hash, "git_lineage_unavailable");
    }
    if (input.git_head !== null && input.git_head !== realGitHead) {
      return degraded(marker.project_id, head.event_hash, "git_head_mismatch");
    }

    const diagnostics: string[] = [];
    if (realGitHead === null) diagnostics.push("lineage_degraded");
    const contextMatches = indexResult.index.genes
      .filter((record) => record.status === "active")
      .map((record) => matchStructuredContext(record, input.task_context))
      .filter((value): value is MatchedRecord => value !== null);

    const applicable: MatchedRecord[] = [];
    const ancestryByAnchor = new Map<string, boolean>();
    for (const matched of contextMatches) {
      if (matched.record.git_anchor === null) {
        applicable.push({ ...matched, reasons: [...matched.reasons, "project_lineage"] });
        continue;
      }
      if (realGitHead === null) continue;
      let isAncestor = ancestryByAnchor.get(matched.record.git_anchor);
      if (isAncestor === undefined) {
        try {
          isAncestor = await this.git_lineage.isAncestor(
            input.project_root,
            matched.record.git_anchor,
            realGitHead
          );
        } catch {
          return degraded(marker.project_id, head.event_hash, "git_lineage_unavailable");
        }
        ancestryByAnchor.set(matched.record.git_anchor, isAncestor);
      }
      if (isAncestor) {
        applicable.push({ ...matched, reasons: [...matched.reasons, "git_ancestor"] });
      }
    }

    if (applicable.length === 0) {
      return result("pass_through", null, marker.project_id, head.event_hash, [], [], diagnostics);
    }
    applicable.sort((left, right) => compareGenes(left.record, right.record));

    const conflicts = structuralConflicts(applicable.map(({ record }) => record));
    if (conflicts.length > 0) {
      return boundedConflictResult(
        marker.project_id,
        head.event_hash,
        "structural_conflict",
        conflicts,
        diagnostics
      );
    }

    const hardConstraints = applicable
      .map(({ record }) => record)
      .filter(({ kind }) => kind === "hard_constraint");
    if (hardConstraints.length > MAX_SELECTED_PAYLOADS) {
      return hardConstraintOverflow(marker.project_id, head.event_hash, hardConstraints, diagnostics);
    }

    const groups = coalescedGroups(applicable);
    const expressed: ExpressedGene[] = [];
    let loadedPayloads = 0;
    for (const group of groups) {
      if (loadedPayloads + group.length > MAX_SELECTED_PAYLOADS) {
        appendUnique(diagnostics, "expression_truncated");
        break;
      }

      const loaded: Array<{ gene: ProjectGene; matched: MatchedRecord }> = [];
      try {
        for (const matched of group) {
          const envelope = await ledger.readPayload(matched.record.payload_hash);
          loaded.push({
            gene: selectedGene(envelope.value, matched.record),
            matched
          });
          loadedPayloads += 1;
        }
      } catch {
        return degraded(marker.project_id, head.event_hash, "expression_payload_invalid");
      }

      const projected = projectGene(loaded);
      const tentative = result(
        "expressed",
        null,
        marker.project_id,
        head.event_hash,
        [...expressed, projected],
        [],
        diagnostics
      );
      if (serializedBytes(tentative) > MAX_EXPRESSION_BYTES) {
        if (projected.kind === "hard_constraint") {
          return hardConstraintOverflow(
            marker.project_id,
            head.event_hash,
            hardConstraints,
            diagnostics
          );
        }
        appendUnique(diagnostics, "expression_truncated");
        break;
      }
      expressed.push(projected);
    }

    return boundedExpressionResult(
      expressed.length > 0 ? "expressed" : "pass_through",
      marker.project_id,
      head.event_hash,
      expressed,
      diagnostics,
      hardConstraints
    );
  }
}

function matchStructuredContext(record: GeneIndexRecord, context: TaskContext): MatchedRecord | null {
  const reasons = ["status_active"];
  if (record.scope.paths.length > 0) {
    if (!context.paths.some((path) => record.scope.paths.some((pattern) => matchesPath(path, pattern)))) {
      return null;
    }
    reasons.push("path_match");
  }
  if (record.scope.modules.length > 0) {
    if (!intersects(record.scope.modules, context.modules)) return null;
    reasons.push("module_match");
  }
  if (record.expression_predicates.task_kinds.length > 0) {
    if (!record.expression_predicates.task_kinds.includes(context.task_kind)) return null;
    reasons.push("task_kind_match");
  }
  if (record.expression_predicates.operations.length > 0) {
    if (!intersects(record.expression_predicates.operations, context.operations)) return null;
    reasons.push("operation_match");
  }
  if (record.regulates.length > 0) {
    if (!intersects(record.regulates, context.regulates)) return null;
    reasons.push("regulates_match");
  }
  return { record, reasons };
}

function structuralConflicts(records: readonly GeneIndexRecord[]): ExpressGenesResult["conflicts"] {
  const bySemanticKey = new Map<string, GeneIndexRecord[]>();
  for (const record of records) {
    const values = bySemanticKey.get(record.semantic_key) ?? [];
    values.push(record);
    bySemanticKey.set(record.semantic_key, values);
  }

  const conflicts: ExpressGenesResult["conflicts"] = [];
  for (const [semanticKey, values] of [...bySemanticKey].sort(([left], [right]) => compareText(left, right))) {
    const distinctHashes = new Set(values.map(({ constraint_hash }) => constraint_hash));
    if (distinctHashes.size < 2 || allDifferentConstraintsRelated(values)) continue;
    const ids = values.map(({ gene_id }) => gene_id).sort(compareText);
    conflicts.push({
      semantic_key: semanticKey,
      gene_ids: ids.slice(0, MAX_SELECTED_PAYLOADS),
      total: ids.length,
      ids_sha256: sha256Canonical(ids)
    });
  }
  return conflicts;
}

function allDifferentConstraintsRelated(records: readonly GeneIndexRecord[]): boolean {
  for (let left = 0; left < records.length; left += 1) {
    for (let right = left + 1; right < records.length; right += 1) {
      if (records[left].kind !== records[right].kind) continue;
      if (records[left].constraint_hash === records[right].constraint_hash) continue;
      if (!hasAcceptedRelationship(records[left], records[right])) return false;
    }
  }
  return true;
}

function hasAcceptedRelationship(left: GeneIndexRecord, right: GeneIndexRecord): boolean {
  return relationshipAllows(left.relationships, right.gene_id)
    || relationshipAllows(right.relationships, left.gene_id);
}

function relationshipAllows(relationships: readonly GeneRelationship[], geneId: string): boolean {
  return relationships.some((relationship) => (
    relationship.gene_id === geneId
    && (relationship.type === "compatible_with" || relationship.type === "supersedes")
  ));
}

function coalescedGroups(records: readonly MatchedRecord[]): MatchedRecord[][] {
  const groups = new Map<string, MatchedRecord[]>();
  for (const matched of records) {
    const key = `${matched.record.semantic_key}\0${matched.record.constraint_hash}`;
    const group = groups.get(key) ?? [];
    group.push(matched);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => (
    [...group].sort((left, right) => compareGenes(left.record, right.record))
  ));
}

function projectGene(
  loaded: ReadonlyArray<{ gene: ProjectGene; matched: MatchedRecord }>
): ExpressedGene {
  const primary = loaded[0];
  const coalesced = loaded.length > 1;
  return {
    gene_id: primary.gene.gene_id,
    semantic_key: primary.gene.semantic_key,
    kind: primary.gene.kind,
    statement: primary.gene.statement,
    match_reasons: uniqueSorted(loaded.flatMap(({ matched }) => matched.reasons)),
    authority: { ...primary.gene.authority },
    lineage: {
      parent_gene_ids: uniqueSorted(loaded.flatMap(({ gene }) => gene.lineage.parent_gene_ids)),
      relationships: uniqueRelationships(loaded.flatMap(({ gene }) => gene.lineage.relationships)),
      payload_hashes: uniqueSorted(loaded.flatMap(({ gene }) => gene.lineage.payload_hashes))
    },
    evidence_refs: uniqueSorted(loaded.flatMap(({ gene }) => gene.evidence_refs)),
    git_anchor: primary.gene.git_anchor,
    conflict_state: coalesced ? "coalesced" : "clear"
  };
}

function selectedGene(value: unknown, index: GeneIndexRecord): ProjectGene {
  const payload = record(value, "payload");
  const raw = record(payload.gene ?? payload, "gene");
  const scope = parseScope(raw.scope);
  const predicates = record(raw.expression_predicates, "expression predicates");
  const expressionPredicates = {
    task_kinds: stringArray(predicates.task_kinds, "task kinds"),
    operations: stringArray(predicates.operations, "operations")
  };
  const lineage = record(raw.lineage, "lineage");
  const relationships = relationshipArray(lineage.relationships);
  const authority = parseAuthority(raw.authority);
  const kind = requiredKind(raw.kind);
  const status = requiredString(raw.status, "status") as ProjectGene["status"];
  const gitAnchor = nullableString(raw.git_anchor, "git anchor");
  const gene: ProjectGene = {
    gene_id: requiredString(raw.gene_id, "gene_id"),
    semantic_key: requiredString(raw.semantic_key, "semantic_key"),
    kind,
    statement: requiredString(raw.statement, "statement"),
    scope,
    expression_predicates: expressionPredicates,
    regulates: stringArray(raw.regulates, "regulates"),
    authority,
    status,
    lineage: {
      parent_gene_ids: stringArray(lineage.parent_gene_ids, "parent gene ids"),
      relationships,
      payload_hashes: uniqueSorted([
        ...stringArray(lineage.payload_hashes, "lineage payload hashes"),
        index.payload_hash
      ])
    },
    evidence_refs: stringArray(raw.evidence_refs, "evidence refs"),
    git_anchor: gitAnchor,
    created_event_id: requiredString(raw.created_event_id, "created event id")
  };

  const constraintHash = sha256Canonical({
    kind: gene.kind,
    statement: gene.statement,
    scope: gene.scope,
    expression_predicates: gene.expression_predicates,
    regulates: gene.regulates
  });
  if (
    gene.gene_id !== index.gene_id
    || gene.semantic_key !== index.semantic_key
    || gene.kind !== index.kind
    || gene.status !== index.status
    || gene.git_anchor !== index.git_anchor
    || constraintHash !== index.constraint_hash
    || sha256Canonical(gene.scope) !== sha256Canonical(index.scope)
    || sha256Canonical(gene.expression_predicates) !== sha256Canonical(index.expression_predicates)
    || sha256Canonical(gene.regulates) !== sha256Canonical(index.regulates)
    || sha256Canonical(gene.lineage.relationships) !== sha256Canonical(index.relationships)
  ) {
    throw new Error("EXPRESSION_PAYLOAD_INDEX_MISMATCH");
  }
  return gene;
}

function hardConstraintOverflow(
  projectId: string,
  head: string,
  records: readonly GeneIndexRecord[],
  diagnostics: readonly string[]
): ExpressGenesResult {
  const ids = records.map(({ gene_id }) => gene_id).sort(compareText);
  return boundedConflictResult(projectId, head, "hard_constraint_overflow", [{
    semantic_key: "hard_constraint",
    gene_ids: ids.slice(0, MAX_SELECTED_PAYLOADS),
    total: ids.length,
    ids_sha256: sha256Canonical(ids)
  }], diagnostics);
}

function boundedConflictResult(
  projectId: string,
  head: string,
  code: string,
  conflicts: ReadonlyArray<ExpressGenesResult["conflicts"][number]>,
  inputDiagnostics: readonly string[]
): ExpressGenesResult {
  const diagnostics = [...inputDiagnostics];
  const bounded: ExpressGenesResult["conflicts"] = [];
  for (const conflict of conflicts) {
    const tentative = result("conflict", code, projectId, head, [], [...bounded, conflict], diagnostics);
    if (serializedBytes(tentative) > MAX_EXPRESSION_BYTES) {
      appendUnique(diagnostics, "conflicts_truncated");
      break;
    }
    bounded.push(conflict);
  }
  let output = result("conflict", code, projectId, head, [], bounded, diagnostics);
  while (serializedBytes(output) > MAX_EXPRESSION_BYTES && bounded.length > 0) {
    bounded.pop();
    appendUnique(diagnostics, "conflicts_truncated");
    output = result("conflict", code, projectId, head, [], bounded, diagnostics);
  }
  return output;
}

function boundedExpressionResult(
  status: "expressed" | "pass_through",
  projectId: string,
  head: string,
  inputGenes: readonly ExpressedGene[],
  inputDiagnostics: readonly string[],
  hardConstraints: readonly GeneIndexRecord[]
): ExpressGenesResult {
  const genes = [...inputGenes];
  const diagnostics = [...inputDiagnostics];
  let output = result(status, null, projectId, head, genes, [], diagnostics);
  while (serializedBytes(output) > MAX_EXPRESSION_BYTES) {
    let removable = -1;
    for (let index = genes.length - 1; index >= 0; index -= 1) {
      if (genes[index].kind === "hard_constraint") continue;
      removable = index;
      break;
    }
    if (removable < 0) {
      return hardConstraintOverflow(projectId, head, hardConstraints, diagnostics);
    }
    genes.splice(removable, 1);
    appendUnique(diagnostics, "expression_truncated");
    output = result(
      genes.length > 0 ? "expressed" : "pass_through",
      null,
      projectId,
      head,
      genes,
      [],
      diagnostics
    );
  }
  return output;
}

function compareGenes(left: GeneIndexRecord, right: GeneIndexRecord): number {
  return KIND_PRIORITY[left.kind] - KIND_PRIORITY[right.kind]
    || scopeSpecificity(right.scope) - scopeSpecificity(left.scope)
    || compareText(left.semantic_key, right.semantic_key)
    || compareText(left.gene_id, right.gene_id);
}

function scopeSpecificity(scope: GeneScope): number {
  return [...scope.paths, ...scope.modules].reduce((total, value) => (
    total + value.replaceAll("*", "").length + 1
  ), 0);
}

function matchesPath(path: string, pattern: string): boolean {
  const normalizedPath = normalizePath(path);
  const normalizedPattern = normalizePath(pattern);
  if (!normalizedPath || !normalizedPattern) return false;
  if (normalizedPattern === "*" || normalizedPattern === "**") return true;
  if (normalizedPattern.endsWith("/")) {
    const prefix = normalizedPattern.slice(0, -1);
    return normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`);
  }
  let source = "";
  for (let index = 0; index < normalizedPattern.length; index += 1) {
    const character = normalizedPattern[index];
    if (character === "*" && normalizedPattern[index + 1] === "*") {
      source += ".*";
      index += 1;
    } else if (character === "*") {
      source += "[^/]*";
    } else {
      source += character.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
    }
  }
  return new RegExp(`^${source}$`, "i").test(normalizedPath);
}

function normalizePath(value: string): string {
  return value.trim().replaceAll("\\", "/").replace(/^\.\//, "").replace(/\/{2,}/g, "/");
}

function validateInput(input: ExpressionEngineInput): ExpressionEngineInput {
  if (!input || typeof input !== "object") throw new Error("EXPRESSION_INPUT_INVALID");
  const projectRoot = requiredString(input.project_root, "project root");
  if (input.git_head !== null) boundedString(input.git_head, "git head");
  const context = record(input.task_context, "task context");
  return {
    project_root: projectRoot,
    git_head: input.git_head,
    task_context: {
      task_kind: boundedString(context.task_kind, "task kind"),
      operations: contextArray(context.operations, "operations"),
      paths: contextArray(context.paths, "paths"),
      modules: contextArray(context.modules, "modules"),
      regulates: contextArray(context.regulates, "regulates")
    }
  };
}

function validIndexIdentifiers(records: readonly GeneIndexRecord[]): boolean {
  return records.every((record) => (
    validIndexText(record.gene_id)
    && SEMANTIC_KEY_PATTERN.test(record.semantic_key)
    && validIndexText(record.semantic_key)
    && HASH_PATTERN.test(record.payload_hash)
    && HASH_PATTERN.test(record.constraint_hash)
    && (record.git_anchor === null || validIndexText(record.git_anchor))
    && [...record.scope.paths, ...record.scope.modules].every(validIndexText)
    && [
      ...record.expression_predicates.task_kinds,
      ...record.expression_predicates.operations,
      ...record.regulates,
      ...record.relationships.map(({ gene_id }) => gene_id)
    ].every(validIndexText)
  ));
}

function validIndexText(value: string): boolean {
  return value.length > 0
    && Buffer.byteLength(value, "utf8") <= MAX_CONTEXT_TEXT_BYTES
    && !/[\0\r\n]/.test(value);
}

function result(
  status: ExpressGenesResult["status"],
  code: string | null,
  projectId: string | null,
  head: string | null,
  genes: ExpressedGene[],
  conflicts: ExpressGenesResult["conflicts"],
  diagnostics: readonly string[]
): ExpressGenesResult {
  return {
    status,
    code,
    project_id: projectId,
    ledger_head: head,
    genes,
    conflicts,
    diagnostics: [...diagnostics]
  };
}

function needsObservation(projectId: string | null = null): ExpressGenesResult {
  return result("needs_observation", "project_genome_missing", projectId, null, [], [], []);
}

function degraded(projectId: string | null, head: string | null, code: string): ExpressGenesResult {
  return result("degraded_pass_through", code, projectId, head, [], [], [code]);
}

function parseScope(value: unknown): GeneScope {
  const scope = record(value, "scope");
  return {
    paths: stringArray(scope.paths, "scope paths"),
    modules: stringArray(scope.modules, "scope modules")
  };
}

function parseAuthority(value: unknown): MutationAuthority {
  const authority = record(value, "authority");
  const type = requiredString(authority.type, "authority type");
  if (type !== "explicit_user" && type !== "project_policy") {
    throw new Error("EXPRESSION_AUTHORITY_INVALID");
  }
  return {
    type,
    actor_ref: requiredString(authority.actor_ref, "authority actor_ref"),
    confirmation_ref: requiredString(authority.confirmation_ref, "authority confirmation_ref")
  };
}

function relationshipArray(value: unknown): GeneRelationship[] {
  if (!Array.isArray(value) || value.length > MAX_CONTEXT_ITEMS) {
    throw new Error("EXPRESSION_RELATIONSHIPS_INVALID");
  }
  return value.map((item) => {
    const relationship = record(item, "relationship");
    const type = requiredString(relationship.type, "relationship type");
    if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(type)) {
      throw new Error("EXPRESSION_RELATIONSHIP_TYPE_INVALID");
    }
    return {
      gene_id: requiredString(relationship.gene_id, "relationship gene_id"),
      type: type as GeneRelationship["type"]
    };
  });
}

function requiredKind(value: unknown): GeneKind {
  const kind = requiredString(value, "kind") as GeneKind;
  if (!(kind in KIND_PRIORITY)) throw new Error("EXPRESSION_KIND_INVALID");
  return kind;
}

function contextArray(value: unknown, label: string): string[] {
  const values = stringArray(value, label);
  for (const item of values) boundedString(item, label);
  return values;
}

function stringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length > MAX_CONTEXT_ITEMS) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return value.map((item) => requiredString(item, label));
}

function nullableString(value: unknown, label: string): string | null {
  return value === null ? null : requiredString(value, label);
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return value;
}

function boundedString(value: unknown, label: string): string {
  const text = requiredString(value, label);
  if (Buffer.byteLength(text, "utf8") > MAX_CONTEXT_TEXT_BYTES || /[\0\r\n]/.test(text)) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return text;
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`EXPRESSION_${label.toUpperCase().replaceAll(" ", "_")}_INVALID`);
  }
  return value as Record<string, unknown>;
}

function intersects(left: readonly string[], right: readonly string[]): boolean {
  const rightValues = new Set(right);
  return left.some((value) => rightValues.has(value));
}

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort(compareText);
}

function uniqueRelationships(values: readonly GeneRelationship[]): GeneRelationship[] {
  const unique = new Map(values.map((value) => [`${value.gene_id}\0${value.type}`, value]));
  return [...unique.values()].sort((left, right) => (
    compareText(left.gene_id, right.gene_id) || compareText(left.type, right.type)
  ));
}

function appendUnique(values: string[], value: string): void {
  if (!values.includes(value)) values.push(value);
}

function serializedBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
