# Security Specification — XPlay Anywhere Deals (Firestore)

## 1. Data Invariants

1. **Strict Owner Isolation (PII & Private Lists)**:
   - `/users/{userId}` contains `email` (PII). Only `request.auth.uid == userId` may `get`, `create`, or `update` their own profile. `list` on `/users` is strictly denied (`false`).
   - `/users/{userId}/lists/{listId}` and `/users/{userId}/listItems/{itemId}` are strictly private to `userId`. Every `list` query evaluates `resource.data.ownerId == request.auth.uid` without relying on client filtering.
2. **Verified Identity**:
   - All write operations (`create`, `update`, `delete`) require `request.auth != null && request.auth.token.email_verified == true`.
3. **Referential Integrity (Master Gate)**:
   - A `UserList` cannot be created unless `/users/{userId}` exists (or is created in the same atomic batch via `existsAfter`).
   - A `UserListItem` cannot be created unless `/users/{userId}/lists/{listId}` exists (or is created in the same atomic batch via `existsAfter`), belongs to `request.auth.uid`, and `itemId == listId + '__' + productId`.
4. **Strict Schema, Immutability & Server Timestamps**:
   - Every string field has explicit `.size()` boundaries matching `firebase-blueprint.json`.
   - All document IDs (`userId`, `listId`, `itemId`, `productId`) pass `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars).
   - No extra/ghost fields are permitted (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
   - `uid`, `id`, `ownerId`, `createdAt`, `addedAt` are immutable after creation; `createdAt`/`updatedAt`/`addedAt` must equal `request.time`.
   - `defaultListsSeeded` can only transition from `false` to `true` (never reverted to `false`).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)

1. **Cross-user PII Read**: Authenticated user B attempts `get` on `/users/{userA}`.
2. **User Collection Enumeration**: Authenticated user A attempts `list` on `/users`.
3. **Unverified Email Write**: User with `email_verified: false` attempts `create` on `/users/{uid}/lists/list1`.
4. **Ghost Field Injection (Shadow Write)**: Owner attempts `create` on `/users/{uid}/lists/list1` with extra key `isAdmin: true`.
5. **Identity Spoofing on List Create**: User A attempts `create` on `/users/{userA}/lists/list1` with `ownerId: userB`.
6. **Client Timestamp Forgery**: Owner attempts `create` on `/users/{uid}/lists/list1` with backdated `createdAt`.
7. **Immutable Field Tampering**: Owner attempts `update` on `/users/{uid}/lists/list1` modifying `ownerId` or `createdAt`.
8. **Value Poisoning (Oversized Name)**: Owner attempts `update` on `/users/{uid}/lists/list1` with a 200-char `name` (exceeds 60-char limit).
9. **Invalid Enum Injection**: Owner attempts `create` on `/users/{uid}/lists/list1` with `accent: "neon-pink"` or `systemKind: "admin"`.
10. **Orphaned ListItem Write**: Owner attempts `create` on `/users/{uid}/listItems/nonexistent__9NBLGGH4NNS1` referencing a list that does not exist.
11. **Composite ID Mismatch / ID Poisoning**: Owner attempts `create` on `/users/{uid}/listItems/wrong_id` where `itemId != listId + '__' + productId` or with invalid characters (`../bad`).
12. **Terminal Flag Reversion**: Owner attempts `update` on `/users/{uid}` setting `defaultListsSeeded: false` when existing value is `true`.
13. **Non-Admin Curation Write**: Regular authenticated user attempts `create`, `update`, or `delete` on `/catalogCurations/{productId}`.
14. **Inconsistent Curation State**: Admin attempts `create` on `/catalogCurations/{productId}` with `status: "verified"` while `crossSave: false`, or `status: "excluded"` while `crossBuy: true`.
15. **Oversized Curation Note / Ghost Field**: Admin attempts write with `note` > 240 chars or extra field `adminEmail`.

