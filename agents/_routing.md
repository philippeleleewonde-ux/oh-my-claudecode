# Agent Routing Map (auto-generated)

> Generated from `config/agent-routing.jsonc`. **Do not edit directly.** Regenerate via `npm run docs:routing` or `node scripts/generate-agent-routing-doc.mjs`.

**Version**: 1.0.0
**Mode**: off
**Total rules**: 18

## Rules by priority

| Priority | ID | Trigger Pattern | Forced Agent | Model | Notes |
|---|---|---|---|---|---|
| 95 | security-audit | `/\b(security\|vulnerability\|OWASP\|injection\|exploit\|CVE\|XSS\|SQLi)\b/i` | security-reviewer | sonnet | Security audits and vulnerability scans go to the specialized reviewer. |
| 95 | code-review | `/\b(code\s+review\|review\s+(the\s+)?code\|code\s+reviewer\|review\s+this\s+(PR\|pull\s+request\|patch\|diff\|changes?\|commit))\b/i` | code-reviewer | opus | Pull-request and diff reviews use the dedicated code-reviewer. |
| 90 | architecture-design | `/\b(system\s+architecture\|architectural\s+(decision\|review\|advice)\|module\s+boundaries\|deep\s+module\|service\s+design\|high.?level\s+design\|invoke\s+architect\|architect\s+agent)\b/i` | architect | opus | System-level design and module boundary decisions. |
| 90 | git-operations | `/\b(git\s+(commit\|rebase\|push\|merge\|cherry.?pick)\|atomic\s+commits\|rewrite\s+history\|stage\s+changes)\b/i` | git-master | sonnet | Git workflow operations: commits, rebases, history rewrites. |
| 88 | critique-plan | `/\b(critique\|critic\s+(this\|the\|my\|review\|of)\|critic\s+(reviews?\|critiques?)\|critic\s+\w+\|invoke\s+critic\|critic\s+agent\|adversarial\s+review\|challenge\s+(the\s+)?(plan\|design\|approach)\|stress.?test\s+(the\s+)?plan)\b/i` | critic | opus | Adversarial review and plan stress-testing. |
| 85 | debug-build-errors | `/\b(build\s+error\|compile\s+error\|type\s+error\|stack\s+trace\|crash\|exception\|regression\s+isolation)\b/i` | debugger | sonnet | Build/compile failures and runtime crash investigation. |
| 85 | tracer-investigation | `/\b(causal\s+trac\|hypothes(is\|es)\|competing\s+hypotheses\|next.?probe\|evidence.?driven)\b/i` | tracer | sonnet | Evidence-driven causal tracing across competing hypotheses. |
| 85 | verifier-completion | `/\b(verify\s+(this\|the\|that)\|verification\s+(of\|strategy)\|evidence.?based\s+completion\|adequacy\s+check)\b/i` | verifier | sonnet | Completion verification with evidence-based adequacy checks. |
| 82 | planning-strategic | `/\b(strategic\s+plan\|implementation\s+plan\|step.?by.?step\s+plan\|architect\s+the\s+approach)\b/i` | planner | opus | Strategic and implementation planning. |
| 80 | analyst-requirements | `/\b(requirements\s+(analysis\|gathering)\|consultant\|pre.?planning\|stakeholder\s+ask)\b/i` | analyst | opus | Requirements gathering and pre-planning analysis. |
| 80 | test-engineering | `/\b(test\s+(strategy\|architecture\|coverage)\|integration\s+test\|e2e\s+coverage\|flaky\s+test\|test.?engineer)\b/i` | test-engineer | sonnet | Test strategy, architecture, and coverage analysis. |
| 80 | designer-ui | `/\b(UI\|UX\|visual\s+design\|frontend\s+component\|interface\s+design\|stunning\s+interface\|design\s+(an?\|the)\s+(component\|page\|screen))\b/i` | designer | sonnet | UI/UX and frontend component design. |
| 78 | explore-codebase | `/\b(locate\s+(code\|files?)\|find\s+(where\|files?\s+containing)\|grep\s+for\|search\s+the\s+codebase\|where\s+is\s+X\s+defined)\b/i` | explore | haiku | Codebase search and file location. |
| 78 | docs-specialist | `/\b(SDK\s+(usage\|docs)\|external\s+(API\|reference)\|library\s+docs\|API\s+documentation\s+lookup)\b/i` | document-specialist | sonnet | External SDK/API documentation lookup. |
| 76 | qa-tester-cli | `/\b(interactive\s+CLI\|tmux\s+(session\|testing)\|CLI\s+QA\|manual\s+exploratory\s+testing)\b/i` | qa-tester | sonnet | Interactive CLI and tmux-based exploratory QA. |
| 76 | scientist-analysis | `/\b(data\s+analysis\|research\s+execution\|experiment\s+design\|statistical\s+analysis\|benchmark\s+results)\b/i` | scientist | sonnet | Data analysis, experiments, and benchmark result interpretation. |
| 75 | code-simplifier | `/\b(simplify\s+(this\|the\s+code)\|reduce\s+complexity\|refactor\s+for\s+clarity\|deslop\|dead\s+code)\b/i` | code-simplifier | opus | Code simplification, dead-code removal, slop cleanup. |
| 72 | writer-docs | `/\b(write\s+(a\s+)?README\|document\s+the\s+API\|technical\s+(writing\|documentation)\|JSDoc\|docstring)\b/i` | writer | haiku | Technical writing and documentation authoring. |

## Agents coverage

### analyst
- Triggered by: `analyst-requirements` (priority 80)

### architect
- Triggered by: `architecture-design` (priority 90)

### code-reviewer
- Triggered by: `code-review` (priority 95)

### code-simplifier
- Triggered by: `code-simplifier` (priority 75)

### critic
- Triggered by: `critique-plan` (priority 88)

### debugger
- Triggered by: `debug-build-errors` (priority 85)

### designer
- Triggered by: `designer-ui` (priority 80)

### document-specialist
- Triggered by: `docs-specialist` (priority 78)

### explore
- Triggered by: `explore-codebase` (priority 78)

### git-master
- Triggered by: `git-operations` (priority 90)

### planner
- Triggered by: `planning-strategic` (priority 82)

### qa-tester
- Triggered by: `qa-tester-cli` (priority 76)

### scientist
- Triggered by: `scientist-analysis` (priority 76)

### security-reviewer
- Triggered by: `security-audit` (priority 95)

### test-engineer
- Triggered by: `test-engineering` (priority 80)

### tracer
- Triggered by: `tracer-investigation` (priority 85)

### verifier
- Triggered by: `verifier-completion` (priority 85)

### writer
- Triggered by: `writer-docs` (priority 72)

## Caller exceptions

The following workflow skills bypass agent routing entirely (they orchestrate their own agents):

- autopilot
- ralph
- ultrawork
- team
- ralplan
- deep-interview
- ultraqa

> Workflow skills orchestrate their own agents through internal logic; imposing the generic routing would conflict with their explicit orchestration choices.

## Override mechanisms

- **Environment variable**: `OMC_AGENT_ROUTING_MODE=off|advisory|strict` (highest precedence)
- **Config edit**: change `mode` in `config/agent-routing.jsonc`
- **Parent skill**: set `OMC_PARENT_SKILL=<workflow_skill_name>` env var to skip routing
