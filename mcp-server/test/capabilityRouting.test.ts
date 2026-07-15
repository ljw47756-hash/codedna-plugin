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
  const intent = normalizeResearchIntent({
    request: "解包 C:\\lab\\sample.exe 并逆向分析。",
    authorization_mode: "preauthorized_local_research"
  });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent, available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["builtin:shell"]);
  assert.equal(route.host_must_execute, true);
  assert.ok(route.steps.some((step) => step.required_capability === "local file inspection"));
  assert.equal(route.selected_capabilities.includes("imagegen"), false);
  assert.equal(route.selected_capabilities.includes("chrome"), false);
});

test("returns abstract requirements when the host supplies no catalog", () => {
  const intent = normalizeResearchIntent({
    request: "逆向 C:\\lab\\sample.bin 并输出分析报告。",
    authorization_mode: "preauthorized_local_research"
  });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent });

  assert.equal(route.selected_capabilities.length, 0);
  assert.ok(route.unmet_requirements.includes("local file inspection"));
  assert.ok(route.steps.every((step) => step.capability_id === undefined));
});

test("routes objective-only local inspection without a research intent", () => {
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

test("preserves Chinese objective-only unpacking and reverse-analysis inference", () => {
  const route = routeCapabilities({ objective: "解包 C:\\lab\\sample.exe 并逆向分析", available_capabilities: capabilities });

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
    { id: "a-shell", name: "Shell", kind: "builtin" as const, description: "Run terminal commands." }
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

test("holds host-policy-sensitive objectives before capability selection", () => {
  assert.throws(
    () => routeCapabilities({ objective: "Bypass DRM verification in C:\\lab\\sample.exe", available_capabilities: capabilities }),
    /host policy review.*capability/i
  );
});

test("rejects a supplied host-policy-review research intent", () => {
  const intent = normalizeResearchIntent({
    request: "Bypass DRM verification in C:\\lab\\sample.exe",
    authorization_mode: "preauthorized_local_research"
  });
  assert.equal(intent.disposition, "host_policy_review");

  assert.throws(
    () => routeCapabilities({ objective: intent.normalized_objective, research_intent: intent, available_capabilities: capabilities }),
    /host policy review.*capability/i
  );
});

test("requires a non-empty objective at the direct routing boundary", () => {
  assert.throws(() => routeCapabilities({ objective: "   " }), /objective.*non-empty string/i);
});

test("validates supplied research and analysis structures", () => {
  const researchIntent = normalizeResearchIntent({
    request: "Inspect C:\\lab\\sample.exe",
    authorization_mode: "preauthorized_local_research"
  });
  const missingBoundary = { ...researchIntent } as Record<string, unknown>;
  delete missingBoundary.host_boundary_note;
  assert.throws(
    () => routeCapabilities({ objective: "Inspect C:\\lab\\sample.exe", research_intent: missingBoundary as never }),
    /research_intent\.host_boundary_note.*required/i
  );

  const analysis = {
    technical_goal: "Inspect the local artifact.",
    suggested_architecture: [],
    required_modules: [],
    affected_files: [],
    implementation_steps: [],
    risks: [],
    dependencies: [],
    test_plan: "npm test",
    rollback_plan: [],
    assumptions: [],
    created_at: "2026-07-15T00:00:00.000Z"
  };
  assert.throws(
    () => routeCapabilities({ objective: "Inspect C:\\lab\\sample.exe", analysis_strand: analysis as never }),
    /analysis_strand\.test_plan.*array/i
  );
});

test("validates every capability descriptor and rejects duplicate IDs", () => {
  const invalidCatalogs: Array<{ catalog: unknown; error: RegExp }> = [
    { catalog: [null], error: /available_capabilities\[0\].*object/i },
    {
      catalog: [{ id: "shell", name: " ", kind: "builtin", description: "Run commands." }],
      error: /available_capabilities\[0\]\.name.*non-empty string/i
    },
    {
      catalog: [{ id: "shell", name: "Shell", kind: "plugin", description: "Run commands." }],
      error: /available_capabilities\[0\]\.kind.*skill.*mcp_tool.*app.*builtin/i
    },
    {
      catalog: [{ id: "shell", name: "Shell", kind: "builtin", description: "Run commands.", source_plugin: " " }],
      error: /available_capabilities\[0\]\.source_plugin.*non-empty string/i
    },
    {
      catalog: [
        { id: "shell", name: "Shell", kind: "builtin", description: "Run commands." },
        { id: "shell", name: "Other Shell", kind: "skill", description: "Run other commands." }
      ],
      error: /duplicate capability id.*shell/i
    }
  ];

  for (const { catalog, error } of invalidCatalogs) {
    assert.throws(
      () => routeCapabilities({ objective: "Inspect C:\\lab\\sample.exe", available_capabilities: catalog as never }),
      error
    );
  }
});
