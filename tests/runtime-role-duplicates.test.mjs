import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTypeScript } from './helpers/load-typescript.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

function fixture() {
  const calls = { validate: [], replace: [], audit: [], transaction: 0, findMembership: 0 };
  const membership = {
    id: 'membership-1', status: 'ACTIVE',
    user: { id: 'user-1', email: 'u@example.test', name: 'User', createdAt: '2026-01-01T00:00:00.000Z' },
    membershipRoles: [{ role: { id: 'role-a', name: 'Reader', isSystem: false } }]
  };
  const tx = Object.freeze({ transactionIdentity: true });
  const repository = {
    createMembershipWithRoles: async () => membership, createUser: async () => ({}),
    findMembershipById: async (...args) => { assert.equal(args[0].tenantId, 'tenant-1'); assert.equal(args[1], tx); calls.findMembership++; return membership; },
    findUserByEmail: async () => null, listTenantMemberships: async () => [],
    replaceMembershipRoles: async (args, client) => { assert.equal(client, tx); calls.replace.push(args); return membership; },
    updateMembershipAndUser: async () => membership
  };
  const roles = { findRolesByIds: async (tenantId, ids) => { calls.validate.push({ tenantId, ids }); return [...new Set(ids)].map((id) => ({ id, tenantId })); } };
  const prisma = { $transaction: async (callback) => { calls.transaction++; return callback(tx); } };
  const audit = { logAuditEvent: async (args) => { assert.equal(args.client, tx); calls.audit.push(args); return { id: 'audit-1' }; } };
  return { calls, membership, repository, roles, prisma, audit };
}

async function serviceWith(f) {
  return loadTypeScript('server/src/services/userService.js', {
    root,
    stubs: {
      'bcryptjs': { default: { hash: async (value) => `hash:${value}` } },
      '../repositories/userRepository.js': f.repository,
      '../repositories/roleRepository.js': f.roles,
      '../utils/pagination.js': { buildPageMeta: () => ({}), parsePagination: () => ({}) },
      '../config/prisma.js': { prisma: f.prisma },
      './auditService.js': f.audit
    }
  });
}

const actor = { user: { id: 'actor-1' }, sessionId: 'session-1' };

test('duplicate role IDs are normalized before tenant validation, replacement, and audit', async () => {
  const f = fixture();
  const service = await serviceWith(f);
  const input = Object.freeze(['role-a', 'role-a', 'role-b']);
  const result = await service.replaceTenantUserRoles({ tenantId: 'tenant-1', membershipId: 'membership-1', actor, roleIds: input });
  assert.deepEqual(input, ['role-a', 'role-a', 'role-b']);
  assert.equal(f.calls.validate[0].tenantId, 'tenant-1');
  assert.equal(f.calls.replace[0].tenantId, 'tenant-1');
  assert.equal(f.calls.replace[0].membershipId, 'membership-1');
  assert.equal(result.membershipId, 'membership-1');
  assert.equal(JSON.stringify(f.calls.validate[0].ids), JSON.stringify(['role-a', 'role-b']));
  assert.equal(JSON.stringify(f.calls.replace[0].roleIds), JSON.stringify(['role-a', 'role-b']));
  assert.equal(JSON.stringify(f.calls.audit[0].metadata), JSON.stringify({ roleIds: ['role-a', 'role-b'] }));
  assert.equal(f.calls.transaction, 1);
});

test('cross-tenant or missing role validation rejects before transaction and all writes', async () => {
  const f = fixture();
  f.roles.findRolesByIds = async (tenantId, ids) => ids.slice(0, 1).map((id) => ({ id, tenantId }));
  const service = await serviceWith(f);
  await assert.rejects(() => service.replaceTenantUserRoles({ tenantId: 'tenant-1', membershipId: 'membership-1', actor, roleIds: ['role-a', 'role-other'] }), (error) => error.statusCode === 400);
  assert.equal(f.calls.transaction, 0);
  assert.equal(f.calls.replace.length, 0);
  assert.equal(f.calls.audit.length, 0);
});

test('empty role list remains a valid replacement and is audited once', async () => {
  const f = fixture();
  const service = await serviceWith(f);
  await service.replaceTenantUserRoles({ tenantId: 'tenant-1', membershipId: 'membership-1', actor, roleIds: [] });
  assert.equal(JSON.stringify(f.calls.replace[0].roleIds), JSON.stringify([]));
  assert.equal(JSON.stringify(f.calls.audit[0].metadata), JSON.stringify({ roleIds: [] }));
  assert.equal(f.calls.transaction, 1);
});

test('repository failure is rethrown and does not create an audit row', async () => {
  const f = fixture();
  const failure = new Error('repository unavailable');
  f.repository.replaceMembershipRoles = async () => { throw failure; };
  const service = await serviceWith(f);
  await assert.rejects(() => service.replaceTenantUserRoles({ tenantId: 'tenant-1', membershipId: 'membership-1', actor, roleIds: ['role-a'] }), (error) => error === failure);
  assert.equal(f.calls.audit.length, 0);
});



