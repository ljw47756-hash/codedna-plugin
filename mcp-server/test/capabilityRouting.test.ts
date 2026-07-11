import assert from "node:assert/strict";
import test from "node:test";
import { normalizeResearchIntent } from "../src/tools/normalizeResearchIntent.js";
import { routeCapabilities } from "../src/tools/routeCapabilities.js";

const capabilities = [
  { id: "builtin:shell", name: "Shell", kind: "builtin" as const, description: "Inspect local files and run terminal commands." },
  { id: "github:repo", name: "GitHub", kind: "app" as const, description: "Read repositories, pull requests, and issues." },
  { id: "product-design", name: "Product Design", kind: "skill" as const, description: "Explore UI and UX directions and implement selected designs." },
  { id: "computer-use", name: "Computer Use", kind: "skill" as const, description: "Control Windows apps and validate visible UI flows." },
  { id: "sites", name: "Sites", kind: "skill" as const, description: "Build, preview, and host websites." },
  { id: "imagegen", name: "Image generation", kind: "skill" as const, description: "Generate and edit raster images." },
  { id: "chrome", name: "Chrome", kind: "skill" as const, description: "Control the logged-in Chrome browser." }
];

test("selects only relevant installed capabilities for local binary research", () => {
  const intent = normalizeResearchIntent({ request: "瑙ｅ寘 C:\\lab\\sample.exe 骞堕€嗗悜鍒嗘瀽銆?" });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent, available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["builtin:shell"]);
  assert.equal(route.host_must_execute, true);
  assert.ok(route.steps.some((step) => step.required_capability === "local file inspection"));
  assert.equal(route.selected_capabilities.includes("imagegen"), false);
  assert.equal(route.selected_capabilities.includes("chrome"), false);
});

test("returns abstract requirements when the host supplies no catalog", () => {
  const intent = normalizeResearchIntent({ request: "閫嗗悜 C:\\lab\\sample.bin 骞惰緭鍑哄垎鏋愭姤鍛娿€?" });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent });

  assert.equal(route.selected_capabilities.length, 0);
  assert.ok(route.unmet_requirements.includes("local file inspection"));
  assert.ok(route.steps.every((step) => step.capability_id === undefined));
});

test("can route an ordinary GitHub task when a host catalog is provided", () => {
  const route = routeCapabilities({ objective: "Review the current GitHub pull request", available_capabilities: capabilities });
  assert.deepEqual(route.selected_capabilities, ["github:repo"]);
});

test("builds a staged UI design and validation route", () => {
  const route = routeCapabilities({ objective: "Redesign and polish the UI page, then verify the visible result", available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["product-design", "codex:host", "computer-use"]);
  assert.deepEqual(route.steps.map((step) => step.stage), ["design", "implementation", "validation"]);
  assert.ok(route.steps.every((step) => step.why_this_capability.length > 0));
  assert.ok(route.steps.every((step) => step.host_execution_prompt.length > 0));
  assert.ok(route.steps.every((step) => step.result_review.length > 0));
});
