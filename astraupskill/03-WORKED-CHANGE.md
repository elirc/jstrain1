# Worked change: make one canonical role list

Before the change, the service began like this:

```js
export const replaceTenantUserRoles = async ({ tenantId, membershipId, actor, roleIds }) => {
  await validateRolesForTenant(tenantId, roleIds);
  const updatedMembership = await prisma.$transaction(async (tx) => {
    // ... lookup and relation replacement ...
    await logAuditEvent({ client: tx, metadata: { roleIds } });
  });
  return mapMembership(updatedMembership);
};
```

The validator compared the repository result to the raw array length. Because the actual role query returns distinct rows, valid duplicate input failed that comparison and raised status 400 before transaction entry. [replaceMembershipRoles](../server/src/repositories/userRepository.js) was not reached for such input. Normalization changes the API policy from accidental duplicate rejection to tolerant set replacement, while retaining missing-role rejection.

The implemented version in [userService.js](../server/src/services/userService.js) is:

```js
const normalizedRoleIds = Array.from(new Set(roleIds));
await validateRolesForTenant(tenantId, normalizedRoleIds);
// transaction receives roleIds: normalizedRoleIds
// audit receives metadata: { roleIds: normalizedRoleIds }
```

Consider `['role-a', 'role-a', 'role-b']`. The service sends `['role-a', 'role-b']` to `findRolesByIds`; if both belong to the tenant, the transaction deletes the old edges and creates two distinct edges. The audit metadata has the same two IDs. For `['role-a', 'role-other']`, the test double returns only one row, so the service raises `HttpError` before `$transaction`; replacement and audit counts remain zero. For `[]`, `Set` yields an empty list and the existing “remove all roles” behavior remains intact.

This is deliberately a bounded change. It does not add a second read, modify the controller schema, or claim protection from two simultaneous transactions. The exact pre-change service is in [snapshot](snapshots/server-src-services-userService.js.before), and the four scenario assertions are in [runtime-role-duplicates.test.mjs](../tests/runtime-role-duplicates.test.mjs). A reviewer should ask whether order preservation is acceptable, whether duplicate rejection would be a better API policy, and whether the database schema independently enforces the relation uniqueness.
