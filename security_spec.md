# Security Specification — Polymath Atlas (万象图谱)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and `/users/{userId}/cards/{cardId}` belongs strictly to the verified authenticated user (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. **Master Gate Relational Sync**: A card in `/users/{userId}/cards/{cardId}` may only be created if the parent `/users/{userId}` profile document already exists.
3. **Immutability**: `uid`, `ownerId`, `id`, `isCustom`, and `createdAt` cannot be modified after creation.
4. **Temporal Integrity**: `createdAt == request.time` on creation; `updatedAt == request.time` on creation and every update.
5. **Volumetric & Type Bounds**: Every string has explicit `.size()` bounds; every array has explicit `.size()` bounds and first-element type validation; every enum is checked against an allowlist; every document ID matches `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
6. **Zero Shadow Fields**: `keys().hasAll(...) && keys().hasOnly(...)` on create; explicit `affectedKeys().hasOnly(...)` per action branch on update.

## 2. The Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice/cards/c1` -> denied (`request.auth == null`).
2. **Unverified email write** (`email_verified: false`) to `/users/alice` -> denied.
3. **Cross-user read/list** (`bob` listing `/users/alice/cards`) -> denied (`userId != request.auth.uid` and `resource.data.ownerId != request.auth.uid`).
4. **Identity spoofing on create** (`alice` creating card with `ownerId: "bob"`) -> denied.
5. **Orphaned card write** (`alice` creating card when `/users/alice` does not exist) -> denied by Master Gate `exists(...)`.
6. **Shadow field injection** (create card with extra key `isAdmin: true`) -> denied by `keys().hasOnly(...)`.
7. **Forged client timestamp** (create card with client `Date` instead of `request.time`) -> denied by `createdAt == request.time`.
8. **Immutable field tampering** (update card changing `ownerId` or `createdAt`) -> denied by immutability check and `affectedKeys().hasOnly(...)`.
9. **Resource poisoning via oversized ID** (document ID > 128 chars or containing spaces/slashes) -> denied by `isValidId()`.
10. **Value poisoning via oversized string** (`personalNote` > 1500 chars or `title` > 80 chars) -> denied by `isValidKnowledgeCard()`.
11. **Array overflow / wrong element type** (`diagramSteps` with 9 items or `[123]`) -> denied by Total Array Guarding.
12. **Invalid enum value** (`discipline: "astrology"` or `mastery: "hacked"`) -> denied by enum allowlist.
