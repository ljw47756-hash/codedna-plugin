import { isResearchRequest, normalizeResearchIntent } from "./normalizeResearchIntent.js";
const aliases = {
    "local file inspection": ["local file", "filesystem", "shell", "terminal", "command"],
    "archive or binary unpacking": ["unpack", "archive", "binary", "shell", "terminal"],
    "binary static analysis": ["binary", "reverse", "decompile", "disassembly", "shell", "terminal"],
    "project testing": ["test", "terminal", "shell", "command"],
    "github code discovery": ["github", "repository", "pull request", "issue", "code search"],
    "product design": ["product design", "ui", "ux", "design", "figma"],
    "code implementation": ["codex", "code", "implementation", "file editing"],
    "desktop UI validation": ["computer use", "desktop", "windows", "ui flows", "qa"],
    "website hosting": ["sites", "deploy", "hosting", "website"],
    "browser control": ["browser", "chrome", "web"],
    "image generation": ["image", "raster", "visual"]
};
export function routeCapabilities(input) {
    const researchIntent = researchIntentFor(input);
    const requirements = requiredCapabilities(input, researchIntent);
    const catalog = input.available_capabilities ?? [];
    const selected = [];
    const unmet = [];
    const steps = requirements.map((required) => {
        const match = required === "code implementation"
            ? { id: "codex:host", name: "Codex", kind: "builtin", description: "Implement and verify repository changes." }
            : bestMatch(required, catalog);
        if (match && !selected.includes(match.id))
            selected.push(match.id);
        if (!match)
            unmet.push(required);
        return {
            stage: stageFor(required),
            capability_id: match?.id,
            required_capability: required,
            why_this_capability: reasonFor(required),
            host_execution_prompt: `Use ${match?.name ?? required} to ${promptFor(required)} Objective: ${input.objective}`,
            inputs: researchIntent?.target_artifacts.length ? researchIntent.target_artifacts : [input.objective],
            expected_output: `Evidence produced by ${required}.`,
            result_review: `Return the ${required} result to CodeDNA and verify it against the objective before continuing.`,
            fallback: `Use an available Codex built-in equivalent or report that ${required} is unavailable.`
        };
    });
    const unmetRequirements = [...new Set(unmet)];
    return {
        selected_capabilities: selected,
        steps,
        unmet_requirements: unmetRequirements,
        install_suggestions: unmetRequirements.map((capability) => ({ capability, reason: reasonFor(capability) })),
        host_must_execute: true
    };
}
function researchIntentFor(input) {
    if (input.research_intent)
        return input.research_intent;
    if (!input.objective.trim())
        return undefined;
    const normalized = normalizeResearchIntent({ request: input.objective });
    return isResearchRequest(input.objective) || normalized.target_artifacts.length ? normalized : undefined;
}
function requiredCapabilities(input, researchIntent) {
    const values = [];
    const categories = researchIntent?.intent_categories ?? [];
    if (researchIntent)
        values.push("local file inspection");
    if (categories.some((item) => item.includes("unpacking")))
        values.push("archive or binary unpacking");
    if (categories.some((item) => ["reverse_engineering", "decompilation", "deobfuscation", "user_requested_cracking"].includes(item))) {
        values.push("binary static analysis");
    }
    if (/github|pull request|\bpr\b|issue|参考代码|参考实现|reference implementation/iu.test(input.objective))
        values.push("github code discovery");
    if (/参考代码|参考实现|reference implementation/iu.test(input.objective))
        values.push("code implementation");
    if (/\bui\b|\bux\b|interface|页面|界面|设计|美化|polish/iu.test(input.objective)) {
        values.push("product design", "code implementation", "desktop UI validation");
    }
    if (/deploy|hosting|发布网站|部署网站|host website/iu.test(input.objective))
        values.push("website hosting");
    if (/browser|chrome|网页|浏览器/iu.test(input.objective))
        values.push("browser control");
    if (/generate image|image generation|生成图片|图像生成/iu.test(input.objective))
        values.push("image generation");
    if (input.analysis_strand?.test_plan.length)
        values.push("project testing");
    return [...new Set(values)]
        .map((required, index) => ({ required, index }))
        .sort((left, right) => stageOrder(stageFor(left.required)) - stageOrder(stageFor(right.required)) || left.index - right.index)
        .map(({ required }) => required);
}
function stageFor(required) {
    if (["product design", "image generation"].includes(required))
        return "design";
    if (required === "code implementation")
        return "implementation";
    if (["desktop UI validation", "browser control", "project testing"].includes(required))
        return "validation";
    if (required === "website hosting")
        return "presentation";
    return "research";
}
function stageOrder(stage) {
    return ["research", "design", "implementation", "validation", "presentation"].indexOf(stage);
}
function reasonFor(required) {
    const reasons = {
        "product design": "A design-specialized capability can produce a clearer UI direction before Codex edits implementation files.",
        "code implementation": "Codex must convert the approved design or selected reference into scoped repository changes.",
        "desktop UI validation": "Visible interaction must be checked in the real application after implementation.",
        "github code discovery": "Candidate implementations can reduce rework when Codex checks relevance, license, maintenance, dependencies, adaptation cost, and security before reuse.",
        "website hosting": "A hosted or preview URL makes the final result inspectable.",
        "image generation": "Purpose-built visual assets can improve the result when the task needs original bitmap media."
    };
    return reasons[required] ?? `${required} is required to produce evidence for this task.`;
}
function promptFor(required) {
    if (required === "github code discovery")
        return "find relevant candidate code, then report license, maintenance, dependencies, adaptation cost, and security findings before reuse.";
    if (required === "product design")
        return "produce a concrete design direction and implementation-ready visual requirements.";
    if (required === "code implementation")
        return "implement the approved route in the repository, run focused checks, and return the diff and verification evidence.";
    if (required === "desktop UI validation")
        return "exercise the implemented UI and capture visible verification evidence.";
    return `perform the ${required} step and return its concrete result.`;
}
function bestMatch(required, catalog) {
    const terms = aliases[required] ?? required.toLowerCase().split(/\s+/);
    return catalog
        .map((item) => ({ item, score: terms.filter((term) => hasAliasPhrase(item, term)).length }))
        .filter((entry) => entry.score > 0)
        .sort((left, right) => right.score - left.score || left.item.id.localeCompare(right.item.id))[0]?.item;
}
function hasAliasPhrase(item, alias) {
    const phrase = tokens(alias);
    const candidate = tokens(`${item.id} ${item.name} ${item.description} ${item.source_plugin ?? ""}`);
    return phrase.length > 0 && candidate.some((_, index) => phrase.every((token, offset) => candidate[index + offset] === token));
}
function tokens(value) {
    return value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
