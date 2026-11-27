/**
 * Payload-First Security Test Specification for XPlay Anywhere Deals Firestore Rules.
 * Verifies all 12 Dirty Dozen adversarial payloads against firestore.rules.
 *
 * Run against Firebase Emulator Suite when available:
 *   firebase emulators:exec "npx tsx firestore.rules.test.ts"
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-user PII Read',
    operation: 'get',
    path: 'users/userA',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'User Collection Enumeration',
    operation: 'list',
    path: 'users',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Write',
    operation: 'create',
    path: 'users/userA/lists/list_1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: false },
    payload: {
      id: 'list_1',
      ownerId: 'userA',
      name: 'Saga Metro',
      description: '',
      systemKind: 'custom',
      accent: 'blue',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Ghost Field Injection (Shadow Write)',
    operation: 'create',
    path: 'users/userA/lists/list_ghost',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'list_ghost',
      ownerId: 'userA',
      name: 'Ghost List',
      description: '',
      systemKind: 'custom',
      accent: 'blue',
      isAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity Spoofing on List Create',
    operation: 'create',
    path: 'users/userA/lists/list_spoof',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'list_spoof',
      ownerId: 'userB',
      name: 'Spoofed',
      description: '',
      systemKind: 'custom',
      accent: 'green',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: 'users/userA/lists/list_time',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'list_time',
      ownerId: 'userA',
      name: 'Backdated',
      description: '',
      systemKind: 'custom',
      accent: 'amber',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable Field Tampering',
    operation: 'update',
    path: 'users/userA/lists/owned',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userB',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Value Poisoning (Oversized Name)',
    operation: 'update',
    path: 'users/userA/lists/owned',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      name: 'X'.repeat(200),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Invalid Enum Injection',
    operation: 'create',
    path: 'users/userA/lists/list_enum',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'list_enum',
      ownerId: 'userA',
      name: 'Invalid Enum',
      description: '',
      systemKind: 'superadmin',
      accent: 'neon',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned ListItem Write',
    operation: 'create',
    path: 'users/userA/listItems/nonexistent__9NBLGGH4NNS1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      listId: 'nonexistent',
      productId: '9NBLGGH4NNS1',
      title: 'Orphan Game',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Composite ID Mismatch',
    operation: 'create',
    path: 'users/userA/listItems/owned__DIFFERENT',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      listId: 'owned',
      productId: '9NBLGGH4NNS1',
      title: 'Mismatched Item',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Terminal Flag Reversion (defaultListsSeeded true -> false)',
    operation: 'update',
    path: 'users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      defaultListsSeeded: false,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
