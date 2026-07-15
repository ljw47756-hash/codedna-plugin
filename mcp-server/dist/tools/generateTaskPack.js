import { sanitizeFilename, timestampedName } from "../storage/jsonStore.js";
import { compileCodexExecutionBrief } from "./codexBrief.js";
import { uniqueStrings } from "./common.js";
export async function generateTaskPack(input, memoryStore) {
    if (input.research_intent?.disposition === "host_policy_review") {
        throw new Error("Host policy review must complete before CodeDNA can generate a task pack.");
    }
    const taskId = artifactId("codedna-task", input.requirement_strand.created_at, input.requirement_strand.core_goal);
    const blocked = isBlocked(input.pairing_result);
    const markdown = renderTaskPack(input, taskId);
    let artifactPath;
    if (input.save !== false) {
        artifactPath = await memoryStore.saveMarkdown(`tasks/${timestampedName(input.requirement_strand.core_goal, blocked ? ".clarification.md" : ".codex_task.md")}`, markdown);
    }
    return {
        codex_task_pack: {
            task_id: taskId,
            markdown,
            readiness: {
                pairing_score: input.pairing_result.pairing_score,
                execution_level: input.pairing_result.execution_level,
                ready_for_codex: input.pairing_result.ready_for_codex,
                gate_note: statusNote(input.pairing_result)
            }
        },
        artifact_path: artifactPath
    };
}
function renderTaskPack(input, taskId) {
    const requirement = input.requirement_strand;
    const analysis = input.analysis_strand;
    const pairing = input.pairing_result;
    const codexBrief = compileCodexExecutionBrief({
        requirement,
        analysis,
        pairing,
        project_profile: input.project_profile,
        research_intent: input.research_intent,
        capability_route: input.capability_route
    });
    return `# ${isBlocked(pairing) ? "CodeDNA Clarification Pack" : "Codex Task Pack"}

Task ID: ${taskId}

## Execution Gate

- Pairing Score: ${pairing.pairing_score}
- Execution Level: ${pairing.execution_level}
- Ready for Codex: ${pairing.ready_for_codex ? "yes" : "no"}
- Gate note: ${statusNote(pairing)}
${isBlocked(pairing) ? "\n**Do not execute this task directly. Clarify the missing information before asking Codex to edit files.**\n" : ""}

## CodeDNA Core Chain

\`\`\`text
用户需求链
    <-> 配对审查
反向解析链
    ↓
Codex 任务包
    ↓
代码执行
    ↓
反向审查
    ↓
记忆进化
\`\`\`

${pairing.dna_alignment ? `- Requirement Strand: ${pairing.dna_alignment.requirement_strand}
- Pairing Review: ${pairing.dna_alignment.pairing_review}
- Analysis Strand: ${pairing.dna_alignment.analysis_strand}
- Execution Layer: ${pairing.dna_alignment.execution_layer}
- Feedback Layer: ${pairing.dna_alignment.feedback_layer}
- Evolution Layer: ${pairing.dna_alignment.evolution_layer}
- Gate Status: ${pairing.dna_alignment.gate_status}` : "- DNA alignment metadata is not available."}

## Codex Execution Brief

${codexBrief.markdown}

## Score Evidence

${bullets(pairing.score_explanation ?? [])}

## Activated CodeDNA Effects

${effects(pairing.activated_effects ?? [])}

## Relevant Success Patterns

${recalledCases(pairing.case_recall?.success_patterns ?? [])}

## Relevant Failure Patterns

${recalledCases(pairing.case_recall?.failure_patterns ?? [])}

## Codex Assistance Handoff

${codexAssistance(pairing.codex_assistance ?? [])}

## Codex Execution Mode

${codexExecutionMode(pairing)}

## Next Codex Prompt

${nextCodexPrompt(requirement, analysis, pairing)}

## Original User Request

${requirement.original_request}

## Requirement Strand Summary

\`\`\`json
${JSON.stringify(requirementSummary(requirement), null, 2)}
\`\`\`

## Analysis Strand Summary

\`\`\`json
${JSON.stringify(analysisSummary(analysis), null, 2)}
\`\`\`

## Project Profile Summary

${projectContext(input.project_profile)}

## Allowed Files

${bullets(analysis.affected_files)}

## Forbidden Files

${bullets(forbiddenScope(requirement, input.project_profile))}

## Missing Information

${bullets(pairing.missing_information)}

## Implementation Plan

${numbered(analysis.implementation_steps)}

## Architecture Guidance

${bullets(analysis.suggested_architecture)}

## Risks

${bullets(analysis.risks)}

## Assumptions

${bullets(analysis.assumptions)}

## Acceptance Criteria

${bullets(requirement.acceptance_criteria)}

## Test Plan

${bullets(analysis.test_plan)}

## Rollback Plan

${bullets(analysis.rollback_plan)}

## Pairing Review

### Matched Pairs

${pairs(pairing.matched_pairs)}

### Unmatched Or Weak Pairs

${pairing.unmatched_pairs.length ? pairs(pairing.unmatched_pairs) : "- None"}

## Codex Self Check

- Confirm the final diff only touches files needed for this task.
- Confirm every user constraint is addressed explicitly.
- Confirm the output followed the CodeDNA chain: requirement strand, pairing review, reverse analysis, execution, reverse review, memory proposal when appropriate.
- Run verification commands or explain why they cannot be run.
- Summarize changed files, behavior, tests, and residual risks.
- Do not claim completion without evidence from inspection or verification.

## Required Final Response Format

\`\`\`markdown
Summary:
- <what changed>

Verification:
- <command or manual check and result>

Files Changed:
- <path>: <reason>

Risks / Follow-ups:
- <remaining issue or 'None'>
\`\`\`
`;
}
function statusNote(pairing) {
    if (isBlocked(pairing)) {
        return "Direct execution is blocked. Ask clarification questions before generating an editing task pack.";
    }
    if (pairing.pairing_score >= 90) {
        return "Generate and execute the task pack normally.";
    }
    if (pairing.pairing_score >= 70) {
        return "Generate the task pack with assumptions and risk notes attached.";
    }
    return "Direct execution is blocked. Use this pack to gather missing information before implementation.";
}
function isBlocked(pairing) {
    return pairing.execution_level === "blocked" || !pairing.ready_for_codex || pairing.pairing_score < 70;
}
function projectContext(projectProfile) {
    if (!projectProfile) {
        return "- No project profile is available. Run codedna_scan_project before editing.";
    }
    return [
        `- Project path: ${projectProfile.project_path}`,
        `- Languages: ${projectProfile.language.join(", ") || "unknown"}`,
        `- Frameworks: ${projectProfile.framework.join(", ") || "none detected"}`,
        `- Package manager: ${projectProfile.package_manager}`,
        `- Entry points: ${projectProfile.entry_points.join(", ") || "none detected"}`,
        `- Component directories: ${projectProfile.component_dirs.join(", ") || "none detected"}`,
        `- API directories: ${projectProfile.api_dirs.join(", ") || "none detected"}`,
        `- Test directories: ${projectProfile.test_dirs.join(", ") || "none detected"}`
    ].join("\n");
}
function forbiddenScope(requirement, projectProfile) {
    return uniqueStrings([
        "Unrelated refactors",
        "Generated dependency lockfile changes unless required by the task",
        "Secrets, environment files, and local machine configuration",
        ...requirement.constraints,
        ...(projectProfile?.do_not_touch.slice(0, 20) ?? [])
    ]);
}
function bullets(items) {
    return items.length ? items.map((item) => `- ${item}`).join("\n") : "- None";
}
function numbered(items) {
    return items.length ? items.map((item, index) => `${index + 1}. ${item}`).join("\n") : "1. No steps generated.";
}
function pairs(items) {
    if (items.length === 0) {
        return "- None";
    }
    return items
        .map((item) => `- **${item.pair_type}** \`${item.status}\` (${item.confidence.toFixed(2)}): ${item.requirement_item} -> ${item.analysis_item || "missing"}`)
        .join("\n");
}
function effects(items) {
    if (items.length === 0) {
        return "- None";
    }
    return items
        .slice(0, 6)
        .map((item) => `- **${item.effect_family}** -> ${item.pair_type} (weight ${item.weight}): ${item.codedna_pattern} Guardrail: ${item.guardrail}`)
        .join("\n");
}
function recalledCases(items) {
    if (items.length === 0) {
        return "- None";
    }
    return items
        .slice(0, 2)
        .map((item) => `- **${item.id}** (${item.outcome}, score ${item.score}): ${compactText(item.codedna_pattern)} Guardrail: ${compactText(item.guardrail)}`)
        .join("\n");
}
function codexAssistance(items) {
    if (items.length === 0) {
        return "- Use Codex to implement only after the task pack and guardrails are reviewed.";
    }
    return items
        .slice(0, 4)
        .map((item) => `- **${item.stage}**: ${item.codex_role} Prompt: ${item.prompt} Expected output: ${item.expected_output}`)
        .join("\n");
}
function codexExecutionMode(pairing) {
    if (isBlocked(pairing)) {
        return [
            "- Mode: blocked clarification.",
            "- Codex should ask the missing-information questions and must not edit files.",
            "- Use Codex reasoning to restate ambiguity, risk, and the smallest information needed to continue."
        ].join("\n");
    }
    if (pairing.execution_level === "cautious") {
        return [
            "- Mode: cautious handoff.",
            "- Do not edit files until the user approves execution or the guardrails are explicitly accepted.",
            "- Use Codex to inspect relevant files, gather evidence, identify risks, and prepare the smallest safe repair or implementation plan.",
            "- If the user confirms execution, Codex should follow the allowed files, forbidden files, test plan, and final response format exactly."
        ].join("\n");
    }
    return [
        "- Mode: full scoped execution.",
        "- Codex should inspect the existing project first, apply only the scoped edits, run or explain verification, and then review the diff against this task pack.",
        "- If verification fails, Codex should stop and generate a focused repair task rather than widening scope."
    ].join("\n");
}
function nextCodexPrompt(requirement, analysis, pairing) {
    if (isBlocked(pairing)) {
        return `Ask the user these missing questions before editing: ${pairing.missing_information.join("; ") || "clarify scope, target files, constraints, and verification."}`;
    }
    if (pairing.execution_level === "cautious") {
        return `Use Codex to inspect the project for "${requirement.core_goal}", gather evidence, list risks, and prepare the next safe action. Do not edit files until the user approves execution. Suggested verification focus: ${analysis.test_plan.slice(0, 3).join("; ") || "define focused verification before implementation."}`;
    }
    return `Use Codex to implement "${requirement.core_goal}" within the allowed scope, then run the test plan and review the diff before reporting completion.`;
}
function artifactId(prefix, createdAt, label) {
    const stamp = (createdAt || new Date().toISOString())
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}Z$/, "Z")
        .replace(/[^\dTZ]/g, "");
    return `${prefix}-${stamp}-${sanitizeFilename(label, "task")}`.slice(0, 140);
}
function requirementSummary(requirement) {
    return {
        original_request: requirement.original_request,
        core_goal: requirement.core_goal,
        features: requirement.features.slice(0, 8),
        constraints: requirement.constraints.slice(0, 8),
        preferences: requirement.preferences.slice(0, 6),
        acceptance_criteria: requirement.acceptance_criteria.slice(0, 8),
        unknowns: requirement.unknowns.slice(0, 8),
        priority: requirement.priority
    };
}
function analysisSummary(analysis) {
    return {
        technical_goal: analysis.technical_goal,
        suggested_architecture: analysis.suggested_architecture.slice(0, 6),
        required_modules: analysis.required_modules.slice(0, 8),
        affected_files: analysis.affected_files.slice(0, 12),
        implementation_steps: analysis.implementation_steps.slice(0, 8),
        risks: analysis.risks.slice(0, 8),
        dependencies: analysis.dependencies.slice(0, 8),
        test_plan: analysis.test_plan.slice(0, 8),
        rollback_plan: analysis.rollback_plan.slice(0, 6),
        assumptions: analysis.assumptions.slice(0, 8)
    };
}
function compactText(value, limit = 150) {
    const normalized = value.replace(/\s+/g, " ").trim();
    return normalized.length > limit ? `${normalized.slice(0, limit - 1)}...` : normalized;
}
