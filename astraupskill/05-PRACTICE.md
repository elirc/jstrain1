# Practice: predict the calls before running them

Every check runs on a fresh clone with no `npm install` (Node 22.13+, verified on 22.16: 4 of 4 pass):

```text
node --experimental-vm-modules --test tests/runtime-role-duplicates.test.mjs
```

Use [userService.js](../server/src/services/userService.js) and the executable fixture in [runtime-role-duplicates.test.mjs](../tests/runtime-role-duplicates.test.mjs). For each exercise, write the expected normalized list, error outcome, and side-effect counts before looking at the solution chapter. A strong answer names the boundary that enforces the rule and distinguishes validation from transaction behavior.

1. The request is `['r2', 'r1', 'r2']`; the tenant repository returns both rows. What exact list reaches role validation, relation replacement, and audit metadata? Does order change?
   **Check:** test 1 (`duplicate role IDs are normalized…`, line 47) asserts the same shape for `['role-a','role-a','role-b']`.
2. The request is `['r1', 'foreign', 'foreign']`; the tenant repository returns only `r1`. Does `$transaction` run? Give replacement and audit counts.
   **Check:** test 2 (line 63) asserts zero transactions, replacements and audits.
3. The request is `[]`. Should the validator short-circuit? What does the repository receive, and why is an audit event still expected?
   **Check:** test 3 (line 73).
4. The membership lookup returns `null` inside the transaction. Which error is thrown, and which write calls must be zero?
   **Check:** no shipped test covers this branch (`userService.js:173-175`). Add one: override `f.repository.findMembershipById = async () => null`, then assert that the call rejects with `statusCode === 404`, `f.calls.transaction === 1`, and zero replacements and audits. Run on 2026-10-06, it passes against the current service.
5. `replaceMembershipRoles` throws `failure` after the lookup. Does the service wrap it, audit it, or return a DTO?
   **Check:** test 4 (line 82).
6. Design a duplicate policy that rejects instead of normalizing. Identify the status code, where it belongs, and what would change in the tests.
   **Check (design review):** your answer must change test 1's expectations as well as the service. If test 1 still passes unchanged, the policy did not change.

Grading rubric: two points for the exact list, two for validation timing, two for write counts, and two for explaining why the VM double cannot prove rollback. Full credit on exercise 6 also discusses backward compatibility: normalization is tolerant for existing clients, while rejection is more explicit but can break clients that accidentally repeat IDs. A reviewer should not accept “the database will handle it” as a complete answer because the service still needs consistent validation and audit semantics.

Record your answers with source links. The relevant original behavior is in [the snapshot](snapshots/server-src-services-userService.js.before), and the relation operation is in [userRepository.js](../server/src/repositories/userRepository.js). Then run the four tests and compare observed call counts with your predictions.

## Exercise 7: the create path still has the original bug

**Goal:** `createTenantUser` (`server/src/services/userService.js:64`) does not normalize. Line 67 takes `payload.roleIds` as-is, and line 69 passes it to the same `validateRolesForTenant` count check (lines 35-45) that the role-replacement fix had to work around. So creating a user with `roleIds: ['role-a', 'role-a', 'role-b']` still fails with *400 One or more roles are invalid for this tenant*, even though both roles exist. Apply the same normalization on the create path and use the one list for validation, `createMembershipWithRoles` and the audit metadata.

**Check:** the fixture needs two small changes to reach the create path. Give `tx` a `membership: { findFirst: async () => null }` property, and make `createMembershipWithRoles` record its argument (`async (args) => { calls.create = args; return membership; }`). Then add a test that calls `service.createTenantUser({ tenantId: 'tenant-1', actor, payload: { email: 'New@Example.test', name: 'New', password: 'pw-123456', roleIds: ['role-a', 'role-a', 'role-b'] } })` and asserts that both `f.calls.validate[0].ids` and `f.calls.create.roleIds` equal `['role-a', 'role-b']`. Run it before your fix: it fails with `HttpError` thrown from `userService.js:43`. Run it after: all tests pass. Both runs were checked on a scratch copy on 2026-10-06.
