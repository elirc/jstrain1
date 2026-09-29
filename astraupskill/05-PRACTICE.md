# Practice: predict the calls before running them

Use [userService.js](../server/src/services/userService.js) and the executable fixture in [runtime-role-duplicates.test.mjs](../tests/runtime-role-duplicates.test.mjs). For each exercise, write the expected normalized list, error outcome, and side-effect counts before looking at the solution chapter. A strong answer names the boundary that enforces the rule and distinguishes validation from transaction behavior.

1. The request is `['r2', 'r1', 'r2']`; the tenant repository returns both rows. What exact list reaches role validation, relation replacement, and audit metadata? Does order change?
2. The request is `['r1', 'foreign', 'foreign']`; the tenant repository returns only `r1`. Does `$transaction` run? Give replacement and audit counts.
3. The request is `[]`. Should the validator short-circuit? What does the repository receive, and why is an audit event still expected?
4. The membership lookup returns `null` inside the transaction. Which error is thrown, and which write calls must be zero?
5. `replaceMembershipRoles` throws `failure` after the lookup. Does the service wrap it, audit it, or return a DTO?
6. Design a duplicate policy that rejects instead of normalizing. Identify the status code, where it belongs, and what would change in the tests.

Grading rubric: two points for the exact list, two for validation timing, two for write counts, and two for explaining why the VM double cannot prove rollback. Full credit on exercise 6 also discusses backward compatibility: normalization is tolerant for existing clients, while rejection is more explicit but can break clients that accidentally repeat IDs. A reviewer should not accept “the database will handle it” as a complete answer because the service still needs consistent validation and audit semantics.

Record your answers with source links. The relevant original behavior is in [the snapshot](snapshots/server-src-services-userService.js.before), and the relation operation is in [userRepository.js](../server/src/repositories/userRepository.js). Then run the four tests and compare observed call counts with your predictions.
