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
  const intent = normalizeResearchIntent({ request: "解包 C:\\lab\\sample.exe 并逆向分析。" });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent, available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["builtin:shell"]);
  assert.equal(route.host_must_execute, true);
  assert.ok(route.steps.some((step) => step.required_capability === "local file inspection"));
  assert.equal(route.selected_capabilities.includes("imagegen"), false);
  assert.equal(route.selected_capabilities.includes("chrome"), false);
});

test("returns abstract requirements when the host supplies no catalog", () => {
  const intent = normalizeResearchIntent({ request: "逆向 C:\\lab\\sample.bin 并输出分析报告。" });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent });

  assert.equal(route.selected_capabilities.length, 0);
  assert.ok(route.unmet_requirements.includes("local file inspection"));
  assert.ok(route.steps.every((step) => step.capability_id === undefined));
});

test("routes objective-only local inspection through the Task 1 normalizer", () => {
  const route = routeCapabilities({ objective: "Inspect C:\\lab\\sample.exe", available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["builtin:shell"]);
  assert.deepEqual(route.steps.map((step) => step.required_capability), ["local file inspection"]);
});

test("adds unpacking and static-analysis requirements for objective-only binary research", () => {
  const route = routeCapabilities({ objective: "Unpack C:\\lab\\sample.exe and reverse engineer it", available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["builtin:shell"]);
  assert.deepEqual(route.steps.map((step) => step.required_capability), [
    "local file inspection",
    "archive or binary unpacking",
    "binary static analysis"
  ]);
});

test("uses deterministic ID tie-breaking and lists a selected capability once", () => {
  const shellCatalog = [
    { id: "z-shell", name: "Shell", kind: "builtin" as const, description: "Run terminal commands." },
    { id: "a-shell", name: "Shell", kind: "builtin" as const, description: "Run terminal commands." },
    { id: "a-shell", name: "Shell duplicate", kind: "builtin" as const, description: "Run terminal commands." }
  ];
  const route = routeCapabilities({ objective: "Unpack C:\\lab\\sample.exe and reverse engineer it", available_capabilities: shellCatalog });

  assert.deepEqual(route.selected_capabilities, ["a-shell"]);
  assert.equal(new Set(route.steps.map((step) => step.required_capability)).size, route.steps.length);
});

test("does not route browser control to a tempting website descriptor", () => {
  const route = routeCapabilities({
    objective: "Use a browser to verify the page",
    available_capabilities: [{ id: "sites", name: "Sites", kind: "skill", description: "Build, preview, and host websites." }]
  });

  assert.deepEqual(route.selected_capabilities, []);
  assert.deepEqual(route.unmet_requirements, ["browser control"]);
  assert.deepEqual(route.install_suggestions, [{ capability: "browser control", reason: "browser control is required to produce evidence for this task." }]);
  assert.match(route.steps[0].fallback ?? "", /browser control is unavailable/);
});

test("routes GitHub reference discovery before staged UI work with complete audit wording", () => {
  const route = routeCapabilities({
    objective: "Find a GitHub reference implementation, then redesign and polish the UI",
    available_capabilities: capabilities
  });

  assert.deepEqual(route.selected_capabilities, ["github:repo", "product-design", "codex:host", "computer-use"]);
  assert.deepEqual(route.steps.map((step) => step.stage), ["research", "design", "implementation", "validation"]);
  const githubStep = route.steps[0];
  for (const phrase of ["license", "maintenance", "dependencies", "adaptation cost", "security"]) {
    assert.match(githubStep.why_this_capability, new RegExp(phrase));
    assert.match(githubStep.host_execution_prompt, new RegExp(phrase));
  }
});

test("can route an ordinary GitHub task when a host catalog is provided", () => {
  const route = routeCapabilities({ objective: "Review the current GitHub pull request", available_capabilities: capabilities });
  assert.deepEqual(route.selected_capabilities, ["github:repo"]);
  assert.equal(route.selected_capabilities.includes("imagegen"), false);
});

test("builds a staged UI design and validation route", () => {
  const route = routeCapabilities({ objective: "Redesign and polish the UI page, then verify the visible result", available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["product-design", "codex:host", "computer-use"]);
  assert.deepEqual(route.steps.map((step) => step.stage), ["design", "implementation", "validation"]);
  assert.ok(route.steps.every((step) => step.why_this_capability.length > 0));
  assert.ok(route.steps.every((step) => step.host_execution_prompt.length > 0));
  assert.ok(route.steps.every((step) => step.result_review.length > 0));
});
