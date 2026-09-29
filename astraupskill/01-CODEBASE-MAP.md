# Codebase map: where role replacement lives

Start at [usersController.js](../server/src/controllers/usersController.js). The controller parses the route body with a Zod array of strings and passes `tenantId`, `membershipId`, the authenticated `actor`, and `roleIds` into the service. It should not decide whether a role belongs to the tenant; that is the service boundary. In [userService.js](../server/src/services/userService.js), `replaceTenantUserRoles` first calls `validateRolesForTenant`, then opens `prisma.$transaction`. Inside the callback it calls `findMembershipById`, raises `HttpError(404)` when the membership is absent, invokes `replaceMembershipRoles`, and logs `users.roles.update`. Finally, `mapMembership` creates the response DTO.

The repository layer in [userRepository.js](../server/src/repositories/userRepository.js) is the persistence boundary. `replaceMembershipRoles` finds the membership by both `id` and `tenantId`, deletes existing membership-role rows, creates the requested edges, and reads the membership with its user and role includes. The relation therefore has a storage-level uniqueness concern even though the request schema only says “array of strings.” [roleRepository.js](../server/src/repositories/roleRepository.js) supplies `findRolesByIds`, which is the source of tenant-scoped role validation. [auditService.js](../server/src/services/auditService.js) serializes metadata when the real database client is used.

Trace table:

| Step | Production function | Input/output boundary |
| --- | --- | --- |
| 1 | controller | HTTP body to `roleIds` |
| 2 | `replaceTenantUserRoles` | raw IDs to normalized IDs |
| 3 | `validateRolesForTenant` | tenant plus IDs to accepted/rejected |
| 4 | transaction callback | membership lookup, replacement, audit |
| 5 | `mapMembership` | persistence object to public DTO |

The [runtime test](../tests/runtime-role-duplicates.test.mjs) stubs only imported collaborators, so it executes the real service control flow. It does not prove the Prisma schema or SQL uniqueness behavior. When changing this path, inspect all three boundaries: request validation, tenant ownership, and relation writes.
