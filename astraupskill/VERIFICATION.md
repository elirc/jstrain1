# Verification record

The staged implementation changes [server/src/services/userService.js](../server/src/services/userService.js). The exact original file is preserved at [astraupskill/snapshots/server-src-services-userService.js.before](snapshots/server-src-services-userService.js.before). The executable regression is [tests/runtime-role-duplicates.test.mjs](../tests/runtime-role-duplicates.test.mjs), and its portable loader is [tests/helpers/load-typescript.mjs](../tests/helpers/load-typescript.mjs).

Executed command from the staged project root:

```text
node --experimental-vm-modules --test tests/runtime-role-duplicates.test.mjs
```

Result: 4 tests passed, 0 failed. The four cases cover duplicate normalization through validation/replacement/audit, cross-tenant or missing role rejection with zero transaction and write calls, empty-list replacement, and identity-preserving propagation of a repository failure with no audit. The run executes the production service source through a VM loader and supplies explicit repository, Prisma transaction, role lookup, audit, pagination, and bcrypt doubles.

The result does not claim a live Prisma database, SQL relation uniqueness, HTTP authentication, rollback, transaction isolation, or multiprocess concurrency. It also does not run the project's full Vitest or native integration suite. Those are follow-up checks when the project's dependency and database environment is available. The test's cross-realm assertions serialize VM-owned arrays, which avoids a harness identity artifact while still checking exact values.

Reviewers should compare the current service with the [snapshot](snapshots/server-src-services-userService.js.before), inspect that one `normalizedRoleIds` value feeds all three boundaries, and verify that the existing empty-list behavior remains. The handoff and JSON check record report the same numeric executed test count and command. This chapter is a verification record, not a claim that mocked persistence proves production database guarantees.

The check is repeatable from any working directory by changing into the stage root first; the helper resolves its root from the test file location rather than from the caller's current directory. The staged evidence retains the full TAP output and a JSON summary with `executedTests: 4`, so a reviewer can distinguish executed assertions from a static syntax check. If the native project later adds a database test, report it as an additional command with its own result instead of replacing this focused service evidence.

The fixture returns distinct role rows, freezes the caller input, and checks that lookup, replacement and audit receive the same modeled transaction handle. This verifies argument wiring, not database atomicity. The separate createTenantUser path is unchanged; this lesson concerns role replacement only. Role validation remains outside the transaction, so concurrent role deletion remains a database-level concern.

## Astra execution evidence

The captured focused production-source suite executed 4 tests: all passed, zero failed and zero skipped. The [exact command and limits](evidence/results.json) are recorded. That JSON names a log file, `crud-b03-astra-runtime.log`, but the log was not committed to this repository, so `results.json` is the only stored evidence.

*Re-run, 2026-10-06 (fresh clone, Node 22.16, no `npm install`):* 4 of 4 passed. The same review found that `createTenantUser` (line 64) never received the normalization, so duplicate IDs still return 400 on the create path. [05-PRACTICE](05-PRACTICE.md) exercise 7 reproduces this red, then green.
