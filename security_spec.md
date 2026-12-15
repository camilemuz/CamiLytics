# CamiLytics AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` contains `email` and is readable/writable ONLY by `request.auth.uid == userId` (verified email) or bootstrapped admin (`lemuzmujiquita@gmail.com` with `email_verified == true`). Collection `list` on `/users` is denied.
2. **Master Gate RBAC**: Access to `/teams/{teamId}/matches/{matchId}` and `/teams/{teamId}/playlists/{playlistId}` is strictly derived from `/teams/{teamId}/members/{request.auth.uid}`. Revoking a member immediately revokes all match and playlist access.
3. **No Self-Assigned Elevation**: A joining user creating `/teams/{teamId}/members/{uid}` can ONLY create `role: "player"` and MUST present the exact matching `inviteCodeUsed` from `/teams/{teamId}` (unless they are `teams/{teamId}.ownerId`, in which case they create `role: "owner"`). Only the team owner can promote a member to `"coach"`.
4. **No Collection Scraping of Invite Codes**: `/inviteCodes/{code}` allows `get` by authenticated verified users knowing the exact code, and strictly forbids `list`.
5. **Temporal & Schema Integrity**: Every `createdAt` on create and `updatedAt` on update MUST equal `request.time`. Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string has explicit `.size()` bounds, and every array has strict `.size()` bounds (`clips <= 80`, `clipIds <= 50`).
6. **Immutable Ownership**: `uid`, `ownerId`, `authorId`, `teamId`, `createdAt` can never be mutated after creation.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **PII Cross-Read**: Authenticated user B calls `get /users/userA`.
2. **User Directory Scraping**: Any non-admin calls `list /users`.
3. **Invite Code Enumeration**: User B calls `list /inviteCodes` to harvest team join codes.
4. **Self-Promotion on Join**: Player B creates `/teams/t1/members/userB` with `{ role: "coach", ... }`.
5. **Wrong Invite Code Join**: Player B creates `/teams/t1/members/userB` with `{ role: "player", inviteCodeUsed: "WRONG1" }`.
6. **Player Modifying Match**: Member with `role: "player"` attempts `create` or `update` on `/teams/t1/matches/m1`.
7. **Shadow Field Injection**: Coach creates `/teams/t1/playlists/p1` with extra ghost field `isAdminApproved: true`.
8. **Owner Spoofing**: User B creates `/teams/t2` with `ownerId: "userA"`.
9. **Client Timestamp Forgery**: Coach creates `/teams/t1/matches/m1` with `createdAt` backdated instead of `request.time`.
10. **ID Poisoning**: Attacker creates `/teams/../../../etc/passwd` or 500-char ID.
11. **Array Exhaustion (Denial of Wallet)**: Coach submits `clipIds` with 200 items (`> 50`) or `clips` with 150 items (`> 80`).
12. **Unverified Email Spoofing**: Request with `email: "lemuzmujiquita@gmail.com"` and `email_verified: false` attempts admin read/write.
