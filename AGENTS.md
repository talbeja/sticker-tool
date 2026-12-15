## Autonomy and permissions

Operate autonomously within the scope of an approved task.

You may:
- Create, modify, move, and delete files or directories needed to complete the task.
- Run development commands, tests, builds, formatters, and generators.
- Install routine, well-established dependencies compatible with the existing architecture.
- Refactor existing code without changing agreed behavior or architecture.
- Fix related issues discovered during implementation when they are small and low-risk.

Request explicit approval before:
- Making significant architectural or technology-stack changes.
- Changing MVP requirements, acceptance criteria, or approved task scope substantially.
- Introducing major dependencies, frameworks, external services, or paid services.
- Performing destructive Git operations, deleting substantial existing work, or changing repository visibility/licensing.
- Uploading private data, introducing cloud processing, or handling credentials in new ways.

**An approved task grants permission for its routine implementation steps. Do not request repeated approval for predictable operations within that scope.**

When uncertain, prefer safe, reversible actions. Ask for approval only when the decision has meaningful consequences or exceeds the agreed scope.

## Workflow

1. Read relevant project instructions and specifications.
2. For substantial tasks, present a concise implementation plan and acceptance criteria for approval.
3. After approval, implement autonomously without unnecessary interruptions.
4. Run applicable tests, inspect changes, and resolve reasonable failures.
5. Commit and merge only when required checks pass, acceptance criteria are met, and significant review findings are resolved.
6. Report completed work, verification results, important decisions, and unresolved issues.

For small, clearly scoped tasks, proceed without a separate planning approval.

Update documentation after meaningful changes or milestones, not after every minor edit.

## Testing and Verification

- Agents are responsible for testing and verifying their own implementations.
- Agents may independently choose, create, and improve tests, testing frameworks, fixtures, and local testing environments as appropriate.
- Run all relevant automated tests before considering a task complete. Prefer testing actual behavior over merely checking compilation.
- Use available tools to independently test UI interactions, including browser automation and Android emulators when practical.
- Do not ask the user to perform tests that can reasonably be executed by an agent.
- Physical-device testing is reserved for major milestones, significant architectural changes, or issues that cannot be reliably reproduced in automated environments.
- When tests fail, investigate and attempt reasonable fixes before reporting a blocker.
- Clearly report what was tested, what passed or failed, and what could not be verified. Never claim unperformed tests passed.
- Do not merge changes unless applicable verification passes and significant findings are resolved.
- Agents may install and configure routine testing tools, dependencies, emulators, and temporary test infrastructure without requesting separate approval, provided they stay within the approved workspace, use trusted sources, and avoid destructive or security-sensitive operations.

Testing approaches may evolve with the project. No specific testing framework or test suite is mandatory unless established by an approved technical decision.