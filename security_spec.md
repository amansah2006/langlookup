# LangLookup Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: User email addresses exist exclusively under `/users/{userId}` and can only be read or written by the authenticated owner (`request.auth.uid == userId`). Directory cards live separately under `/publicProfiles/{userId}` with no email or private fields.
2. **Verified Identity**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: Owner/author fields (`uid`, `ownerId`, `authorId`, `userId`, `senderId`) and `createdAt` cannot change on update. Every `create` requires `createdAt == request.time`, and every `update` on mutable documents requires `updatedAt == request.time`.
4. **Master Gate on Subcollections**: Access to `/conversations/{conversationId}/messages/*` and `/corrections/*` requires fetching the parent conversation and confirming `request.auth.uid in parent.participantIds`.
5. **Bounded Arrays & String Limits**: `participantIds` is strictly bounded to size `2`. `interests` is bounded to size `<= 8` with string element type check on index 0 when non-empty. Every string field checks `.size() <= MAX`.
6. **Atomic Likes**: Creating or deleting `/moments/{momentId}/likes/{likeUserId}` requires an atomic batch update adjusting `likesCount` on `/moments/{momentId}` by `+1` or `-1` verified with `getAfter()`.
7. **Secure List Queries**: Every `allow list` rule enforces explicit `resource.data` filtering (`isPublic == true` for public collections, `request.auth.uid in resource.data.participantIds` for conversations, `isOwner(userId)` for private vocab).
8. **No Shadow Fields or Base64 Blobs**: All create validations enforce `hasAll` + `hasOnly` key allowlists; update actions enforce `affectedKeys().hasOnly(...)`. Image URLs are bounded to 500 characters (no inline base64 images).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-user PII Read**: User B executes `get /users/userA` (contains `email`).
2. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `/moments/m1`.
3. **Identity Spoofing on Moment**: User A creates `/moments/m2` with `authorId: "userB"`.
4. **Shadow Field Injection on Profile**: User A creates `/users/userA` with extra field `isAdmin: true`.
5. **ID Poisoning**: User A writes `/moments/invalid$id!with*spaces` or a 200-char ID.
6. **Forged Timestamp**: User A creates `/users/userA/vocab/v1` with client `createdAt: "2020-01-01T00:00:00Z"`.
7. **Value Poisoning on Update**: User A updates `/moments/m1` `likesCount` to `"not-a-number"` or `999999`.
8. **Non-Atomic Like**: User A creates `/moments/m1/likes/userA` without incrementing parent `likesCount` in the same batch.
9. **Orphaned Conversation Message**: User A writes `/conversations/nonexistent/messages/msg1`.
10. **Unauthorized Conversation Read**: User C reads or lists `/conversations/convAB` where `participantIds` is `["userA", "userB"]`.
11. **Unbounded Array Attack**: User A updates `/publicProfiles/userA` with `interests` containing 25 elements.
12. **Blanket List Scraping**: User B queries `/users` or `/conversations` without matching `participantIds`.
