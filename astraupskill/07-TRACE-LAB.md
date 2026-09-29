# Trace lab: follow two requests through the service

Use this trace table while stepping through [replaceTenantUserRoles](../server/src/services/userService.js). The table describes calls observed by the explicit doubles in [runtime-role-duplicates.test.mjs](../tests/runtime-role-duplicates.test.mjs).

| Event | Duplicate success | Foreign role rejection |
| --- | --- | --- |
| Input | `r1,r1,r2` | `r1,foreign` |
| Normalize | `r1,r2` | `r1,foreign` |
| Role lookup | two tenant rows | one tenant row |
| Transaction | enters once | never enters |
| Membership lookup | existing row | no call |
| Replacement | two IDs | no call |
| Audit | same two IDs | no call |
| Result | mapped membership | `HttpError(400)` |

Now trace the persistence failure variant. Normalization and role lookup succeed. The transaction starts, membership lookup returns an existing row, and replacement throws `failure`. The callback exits before audit. The outer promise rejects with the same object. This is valuable because a generic catch could accidentally log a change that never committed or turn an infrastructure error into a client validation response.

Debugger prompts: at the first line, inspect raw `roleIds`; after the `Set`, inspect the new array's order; at `validateRolesForTenant`, compare the argument with the repository result count; at the audit call, compare metadata identity values with the replacement payload. Do not infer transaction rollback from the counter: the double executes the callback but has no database. For a real database trace, enable Prisma query logging in a disposable integration environment and verify relation deletion/creation plus audit commit behavior.

Trace the empty list separately. `Array.from(new Set([]))` remains empty, validator returns through its existing empty branch, transaction performs a valid replacement, and audit records an empty set. If a future change treats empty as “missing,” it has changed user-facing semantics and should be reviewed as a separate API decision. Source review links: [service snapshot](snapshots/server-src-services-userService.js.before), [repository](../server/src/repositories/userRepository.js), and [runtime evidence](../tests/runtime-role-duplicates.test.mjs).
