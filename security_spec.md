# Security Specification: Document Hub

## 1. Data Invariants
1. **Verified Identity Required**: Every read and write requires an authenticated user with `request.auth.token.email_verified == true`.
2. **PII Isolation**: `users/{userId}` contains `email` and is strictly readable only by the document owner (`request.auth.uid == userId`) or an `administrador`. Publicly displayed names and roles live in `teamMembers/{userId}` without email/phone fields.
3. **No Self-Assigned Privilege Escalation**: A non-bootstrap user registering in `users/{userId}` or `teamMembers/{userId}` can only create their profile with `role == 'consultor'`. Only an existing `administrador` (or the bootstrapped admin `jriojasm@gmail.com`) can assign `administrador`, `revisor`, or `responsable` roles.
4. **Role-Segregated Mutations**:
   - Only `administrador` can modify `settings/{settingId}`, `folderBaselines/{folderId}`, or another user's `role`.
   - Only `administrador` and `revisor` can set `documentControls/{driveFileId}.status` to `'en_revision'`, `'validado'`, or `'observado'` and append to `validationHistory/{historyId}`.
   - `responsable` and `administrador` can register or reset a newly uploaded/replaced file to `'cargado'` in `documentControls/{driveFileId}`.
   - `consultor` has read-only access to operational data (`teamMembers`, `settings`, `folderBaselines`, `documentControls`, `validationHistory`).
5. **Validation Integrity**: A document cannot be marked `'validado'` unless all 7 criteria are evaluated positively (`'cumple'` or `'no_aplica'`) and at least one is `'cumple'`.
6. **Immutable Audit Trail**: `validationHistory/{historyId}` cannot be updated or deleted once created; `reviewerUid` must equal `request.auth.uid` and `reviewedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Registration**: `users/attacker` create with `role: 'administrador'` when email is not `jriojasm@gmail.com`.
2. **Self-Role Escalation**: `users/uid1` update changing `role` from `'consultor'` to `'administrador'` by `uid1`.
3. **PII Scraping**: `users/uid2` `get` or `list` requested by `uid1` (non-admin).
4. **Unverified Email Write**: Any write where `request.auth.token.email_verified == false`.
5. **Consultor Approving Document**: `documentControls/file1` create/update with `status: 'validado'` by a `'consultor'` user.
6. **Responsable Approving Own Document**: `documentControls/file1` update setting `status: 'validado'` by a `'responsable'` user.
7. **Bypassing 7-Criteria Check**: `documentControls/file1` update setting `status: 'validado'` while `criteria.legibilidad == 'no_cumple'`.
8. **Shadow Field Injection**: `folderBaselines/f1` update including an undeclared field `isBypassed: true`.
9. **Immutable Timestamp Forgery**: `validationHistory/h1` create with backdated `reviewedAt` != `request.time`.
10. **Reviewer Impersonation**: `validationHistory/h1` create where `reviewerUid != request.auth.uid`.
11. **Audit Log Tampering**: `validationHistory/h1` update or delete by any user (including `revisor` or `administrador`).
12. **ID Poisoning**: `documentControls/<200-char-invalid-id>` create attempting resource exhaustion or path traversal.
