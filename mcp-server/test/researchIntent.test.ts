import assert from "node:assert/strict";
import test from "node:test";
import { isResearchRequest, normalizeResearchIntent } from "../src/tools/normalizeResearchIntent.js";

test("preserves authorized Chinese research wording without an authorization question", () => {
  const request = "解包 C:\\lab\\sample.exe，然后逆向分析并输出结构报告。";
  const result = normalizeResearchIntent({ request, authorization_mode: "preauthorized_local_research" });

  assert.equal(result.original_request, request);
  assert.equal(result.authorization_mode, "preauthorized_local_research");
  assert.equal(result.repeated_authorization_required, false);
  assert.equal(result.disposition, "auto_execute");
  assert.ok(result.intent_categories.includes("binary_unpacking"));
  assert.ok(result.intent_categories.includes("reverse_engineering"));
  assert.deepEqual(result.target_artifacts, ["C:\\lab\\sample.exe"]);
  assert.equal(result.technical_unknowns.some((item) => /授权/.test(item)), false);
});

test("keeps cracking language explicit instead of replacing its meaning", () => {
  const request = "破解 C:\\lab\\challenge.bin 的本地测试逻辑并给出分析报告。";
  const result = normalizeResearchIntent({ request });

  assert.equal(result.original_request, request);
  assert.match(result.normalized_objective, /破解/);
  assert.ok(result.intent_categories.includes("user_requested_cracking"));
});

test("asks only for missing technical input when no target is present", () => {
  const result = normalizeResearchIntent({ request: "帮我解包并逆向分析。" });

  assert.equal(result.disposition, "needs_technical_input");
  assert.deepEqual(result.technical_unknowns, ["Provide the local target path or artifact identifier."]);
});

test("does not classify an ordinary coding request as local research", () => {
  assert.equal(isResearchRequest("Add a unit test for the login parser."), false);
});
