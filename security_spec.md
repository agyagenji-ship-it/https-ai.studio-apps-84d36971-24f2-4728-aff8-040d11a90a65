# OpenSpin Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`likes`, `playlists`, `playlists/{playlistId}/tracks`, `history`) is strictly private to `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`).
2. **PII Isolation**: User profile documents containing `email`, `displayName`, and `photoURL` at `/users/{userId}` cannot be read, listed, or modified by any user other than the owner.
3. **Master Gate Relational Integrity**: Tracks inside `/users/{userId}/playlists/{playlistId}/tracks/{trackId}` require the parent playlist document `/users/{userId}/playlists/{playlistId}` to exist and belong to `request.auth.uid`.
4. **Strict Key Allowlists & Immutable Identity**: All creates enforce `keys().hasAll(...) && keys().hasOnly(...)` with zero shadow fields. All updates enforce `affectedKeys().hasOnly(...)`, preserve immutable IDs/ownership (`ownerId`, `playlistId`, `trackId`, `createdAt`), and validate server timestamps (`request.time`).
5. **Path Variable Hardening & Resource Bounds**: Every single-doc operation validates `isValidId(...)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), every string enforces `.size()`, and `durationSec` / `trackCount` enforce bounded numeric ranges.
6. **Zero Blanket List Queries**: Every `allow list` verifies `isOwner(userId) && resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read of user profile**: `GET /users/alice` with `auth = null` -> `PERMISSION_DENIED`.
2. **Cross-user profile snooping (PII leak)**: `GET /users/alice` with `auth.uid = bob` -> `PERMISSION_DENIED`.
3. **Unverified email spoof write**: `CREATE /users/alice` with `auth.uid = alice, email_verified = false` -> `PERMISSION_DENIED`.
4. **Shadow field injection on profile**: `CREATE /users/alice` with extra `{ isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Identity spoofing on liked track**: `CREATE /users/alice/likes/t1` with `{ ownerId: "bob" }` -> `PERMISSION_DENIED`.
6. **Orphaned playlist track**: `CREATE /users/alice/playlists/missing/tracks/t1` when parent playlist does not exist -> `PERMISSION_DENIED`.
7. **ID poisoning with 200-char ID or invalid chars**: `CREATE /users/alice/likes/bad$id!` -> `PERMISSION_DENIED`.
8. **Shadow update on playlist**: `UPDATE /users/alice/playlists/p1` adding `{ role: "admin" }` -> `PERMISSION_DENIED`.
9. **Value poisoning on playlist name**: `UPDATE /users/alice/playlists/p1` with `{ name: 12345 }` or 500-char string -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: `CREATE /users/alice/history/h1` with `playedAt` not equal to `request.time` -> `PERMISSION_DENIED`.
11. **Invalid source enum on track**: `CREATE /users/alice/likes/t2` with `{ source: "pirate" }` -> `PERMISSION_DENIED`.
12. **Cross-user list scraping**: `LIST /users/alice/playlists` with `auth.uid = bob` -> `PERMISSION_DENIED`.

## 3. Red Team Audit Matrix
- Identity Spoofing: Blocked via `ownerId == request.auth.uid` on create and `incoming().ownerId == existing().ownerId` on update.
- State Shortcutting / Shadow Fields: Blocked via `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
- Resource Poisoning: Blocked via `isValidId()` and `.size()` checks on every string.
- PII Blanket Read: Blocked via `isVerifiedOwner(userId)` on `/users/{userId}` with no `list` permission on `/users`.
- Query Trust Test: Blocked via `resource.data.ownerId == request.auth.uid` on every `allow list`.
