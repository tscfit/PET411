# PET411 Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants
1. **Strict Owner Isolation (PII & Private Care Data)**: Every document lives under `/users/{userId}` and is readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId` and whose `resource.data.ownerId == request.auth.uid`.
2. **No Cross-Tenant Enumeration**: Top-level `/users` collection denies `list`. Subcollection `list` operations explicitly verify `isVerifiedOwner(userId) && resource.data.ownerId == request.auth.uid`.
3. **Referential Integrity**: Creating a medication, grooming task, vet appointment, or medical record requires the referenced `petId` document to exist under `/users/{userId}/pets/{petId}`. Creating a dose log requires both `petId` and `medicationId` to exist.
4. **Immutable Audit Fields & Server Timestamps**: `ownerId` and `createdAt` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Terminal State Locking**: A `vetAppointment` with `status == 'completed'` or `status == 'cancelled'` cannot be mutated further.
6. **Strict Schema & Bounds**: Every string has explicit `.size()` bounds matching `firebase-blueprint.json`, every array (`doseTimes`) has `.size() <= 6` with index-0 type checking, and `hasOnly` rejects ghost/shadow fields on both create and update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-user profile read**: User B attempts `get` on `/users/userA`.
2. **Unverified email write**: Authenticated user with `email_verified: false` attempts `create` on `/users/userA/pets/pet1`.
3. **Identity spoofing**: User A creates `/users/userA/pets/pet1` with `ownerId: "userB"`.
4. **Shadow/ghost field injection**: User A creates a pet with extra field `isAdmin: true`.
5. **Path ID poisoning**: User A creates `/users/userA/pets/bad$id!with*invalid` or a >128-char ID.
6. **Orphaned medication creation**: User A creates a medication referencing a non-existent `petId: "missing-pet"`.
7. **Timestamp forgery**: User A creates a pet with client-fabricated `createdAt` instead of `request.time`.
8. **Immutable field tampering**: User A updates a pet attempting to change `createdAt` or `ownerId`.
9. **Array overflow poisoning**: User A creates a medication with 20 entries in `doseTimes` (> 6 max) or non-string element `[123]`.
10. **Terminal state mutation**: User A attempts to update a `vetAppointment` whose existing `status` is `'completed'`.
11. **Oversized string DoW attack**: User A sets `pet.notes` to a 5,000-character string (> 1000 max).
12. **Immutable log tampering**: User A attempts to `update` an existing `doseLogs` or `groomingLogs` history record.
