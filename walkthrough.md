# Security Summary

**Reviewed Files**: 104
**Issues Resolved**: 19

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Hardcoded Passwords in Docs | `.aistudio/artifacts/brain/1b35079c-48d6-486c-b59e-21d376b619f7/implementation_plan.md` | 296 | Credential literals and sample employee passwords were documented in plain text. | Critical | Fixed | Redacted credential examples and documented Firebase Authentication as the exclusive password store. |
| Password Schema Field | `docs/PRD.md`, `src/types.ts`, `firebase-blueprint.json` | 15 | Employee data models included a `password` property alongside profile fields. | Critical | Fixed | Removed `password` from `EmployeeUser`, PRD schema, and `firebase-blueprint.json`; added `sanitizeEmployeeRecord()` to strip legacy keys on read/write. |
| Hardcoded Demo Passwords | `src/data/initialData.ts` | 145 | Seeded `INITIAL_EMPLOYEES` objects stored plaintext demo passwords in client bundle source. | Critical | Fixed | Removed all password literals from `INITIAL_EMPLOYEES` and migrated creation/login flows to Firebase Authentication. |
| Anonymous & Local Auth Bypass | `src/context/AppContext.tsx` | 405 | Startup used `signInAnonymously`, trusted `localStorage` auth flags, and exposed `setCurrentUserRole` to switch to Admin client-side. | Critical | Fixed | Removed `signInAnonymously` and `setCurrentUserRole`; `isAuthenticated` now hydrates solely from `onAuthStateChanged` after Custom Claim `admin === true` or approved employee verification. |
| Email-Based Admin Fallback | `src/config/env.ts`, `src/context/AppContext.tsx`, `src/components/LoginView.tsx`, `server.ts`, `functions/src/ai/permissions.ts`, `firestore.rules`, `database.rules.json` | 28 | Admin authorization accepted personal e-mail match (`ADMIN_EMAIL`) and `role === 'admin'` token fallbacks alongside `admin === true`. | Critical | Fixed | Eliminated all e-mail and `role` fallbacks across frontend, Express, Cloud Functions, Firestore rules, and RTDB rules; enforced exclusive Firebase Custom Claim `admin === true` backed by Admin SDK provisioning (`functions/src/scripts/grantAdminClaim.ts` and `POST /admin/claims`). |
| Client-Side Password Storage & Auth | `src/components/EmployeesView.tsx`, `src/components/LoginView.tsx` | 265 | Admin employee creation stored passwords in Firestore and displayed them in plaintext; self-registration used unauthenticated state. | Critical | Fixed | Provisioned Auth accounts via an isolated secondary Firebase App on Admin create, replaced password preview/prefill with Firebase reset emails, and enforced `>= 6`-char passwords via `createUserWithEmailAndPassword` + sign-out while pending. |
| Overly Permissive Firestore Rules | `firestore.rules` | 11 | Any signed-in user could read all employees/clients/loans, list all notifications, write `/test/*` (`if true`), and claim Admin via e-mail fallback. | Critical | Fixed | Enforced exclusive `request.auth.token.admin == true`, isolated `/employees` and `/employee_notifications` per user, blocked pending users from `/clients`/`/loans` and AI collections, forbade `password` fields, enforced `isValid[Entity]` schemas, and locked `/test/{testId}` to authenticated `get` only. |
| Permissive RTDB Rules | `database.rules.json` | 3 | Root `".read": "auth != null"` and `".write": "auth != null"` overrode stricter nested rules for `settings` and `audit_logs`. | Critical | Fixed | Set root `.read` and `.write` to `false`, required exclusive `auth.token.admin === true` on `settings` writes and `audit_logs` reads, made `audit_logs` append-only, and disallowed `password` children. |
| Exposed Sensitive Paths & Missing Headers | `server.ts` | 678 | Express server lacked security headers, allowed unrestricted CORS/missing origin checks on AI routes, and did not block HTTP requests to `/.env*` or `/assets/aistudio/*`. | High | Fixed | Added `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, origin allowlist validation, and explicit HTTP `403` blocking for `/.env*`, `/assets/aistudio/*`, rules, and `google-services*.json`. |
| Unnecessary Public & Duplicate Assets | `public/assets/aistudio/*`, `google-services.json` | - | Leftover `google-services_cce80c16.json`, two UI screenshots, and an unused root duplicate `google-services.json` were present outside Android build paths. | Medium | Fixed | Deleted `public/assets/aistudio/*` and root `google-services.json`; preserved `android/app/google-services.json` and `firebase-applet-config.json`. |
| Token Verification & Least-Privilege Lookup | `server.ts`, `functions/src/ai/permissions.ts`, `functions/src/index.ts` | 455 | Backend trusted e-mail fallbacks, queried full `/employees` list, allowed unrestricted `convId`/settings spread, and leaked internal error details. | High | Fixed | Required `claims.admin === true` strictly, switched employee auth lookup to UID document GET, used `userId`-filtered `:runQuery`, validated IDs with `^[a-zA-Z0-9_-]{1,128}$`, whitelisted settings fields, restricted Cloud Function CORS, and sanitized 500 responses. |
| Scanner Payload Validation | `server.ts`, `functions/src/ai/documentAnalysis.ts` | 1180 | Image upload check only verified `data:image/` prefix without MIME allowlist or size cap. | Medium | Fixed | Enforced JPEG/PNG/WEBP/GIF Base64 Data URL regex and `10_000_000`-character cap. |
| Map Popup HTML Escaping | `src/components/MapView.tsx`, `src/components/ClientDetailView.tsx` | 48 | Client names and address fields were interpolated directly into Leaflet HTML popup strings. | High | Fixed | Escaped all dynamic values through `escapeHtml()` and validated finite `lat`/`lng` coordinates. |
| Weak Backup Integrity Hash | `src/utils/backupService.ts` | 14 | Backup export/restore used a non-cryptographic 32-bit FNV-style hash rather than SHA-256. | Medium | Fixed | Upgraded to asynchronous Web Crypto `SHA-256` (`sha256:<hex>`) over canonical JSON while stripping any legacy `password` fields. |
| Silent Auth Error Masking & Admin Check | `src/components/ForgotPasswordModal.tsx`, `src/components/SettingsView.tsx` | 28 | Password reset caught errors and reported success; non-admins could submit company configuration writes. | Medium | Fixed | Surfaced real Firebase Auth error codes cleanly and disabled company settings edits / sample resets for non-admin users. |
| Missing Google Name/CPF Validation | `src/components/GoogleComplementaryModal.tsx` | 25 | Complementary Google onboarding did not enforce letters-only multi-word full name, CPF checksum, or phone digit validation. | Medium | Fixed | Added editable `fullName` guarded with `isAllowedFullNameChar`, `sanitizeFullNamePaste`, `validateEmployeeFullName`, `validateCpf`, and phone digit validation. |
| Overdue Fine Allocation & UI Bugs | `src/utils/calculations.ts`, `src/utils/financialTransactions.ts`, `src/components/LoanDetailModal.tsx` | 246 | Late fines could be skipped on full-principal payment, due-today comparison compared date to amount, and modals used browser `alert()`/`confirm()`. | Medium | Fixed | Calculated overdue fines before `quitado` check, sequentially allocated installment payments, fixed `dueDate === getTodayIso()`, and replaced all `alert()`/`confirm()` dialogs with inline UI states. |
| Vulnerable Dependencies | `package.json`, `bun.lock` | - | 22 dependency advisories reported (including critical `proxy-addr <2.0.8` and 5 `vite <=6.4.3` issues). | Critical | Partially Fixed | Updated compatible direct and transitive dependencies (`vite 6.4.6`, `express 4.22.3`, `firebase 12.19.0`, `proxy-addr 2.0.8`, `body-parser 1.20.9`, `dompurify 3.4.17`, `nanoid 3.3.18`, `re2js 2.8.7`, `source-map-js 1.2.2`, `qs`); 4 upstream-pinned advisories remain (`xlsx 0.18.5`, `@grpc/grpc-js 1.9.16`). |
| External Compromised OpenAI Key & Admin Claim Bootstrap | `.env` / Conversation History | - | An OpenAI API key was shared in conversation history, and the Admin Firebase account must receive `{ admin: true }` via Admin SDK after removing e-mail fallbacks. | Critical | Needs Follow-Up | User must rotate/revoke the shared OpenAI key in OpenAI + `.env`/Secret Manager and run the backend Admin SDK script (`grantAdminClaim.js`) against the legitimate Admin account. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| AI Secrets & Proxy Boundary | `server.ts`, `functions/src/services/openai.ts` | `OPENAI_API_KEY` is read exclusively server-side from environment variables / Google Secret Manager and never exposed to Vite (`VITE_*`) client bundles. |
| Cryptographic Token Verification | `server.ts`, `functions/src/ai/permissions.ts` | Every `/api/ai/*` request verifies the Firebase ID Token signature, issuer, audience, expiration, `email_verified`, and approved employee status. |
| Employee Full Name Enforcement | `src/utils/securityValidator.ts`, `firestore.rules` | Client inputs, context handlers, and Firestore rules jointly enforce Latin alphabetic characters only and at least two words. |
| Audit Trail & Usage Logs | `src/utils/auditLogger.ts`, `firestore.rules` | Sensitive actions scrub secret fields before persistence, and `audit_logs` / `ai_usage_logs` are strictly append-only (`update, delete: if false`). |

## PoC Verification

### Unauthenticated Access & Protected File Blocking (`server.ts`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Request Blocking & Auth Enforcement |
| Impact | High |
| Affected File | `server.ts:401` |
| Test Scenario | Unauthenticated `GET /api/ai/status` and direct HTTP `GET /.env` and `GET /assets/aistudio/google-services_cce80c16.json` |

#### How It Was Fixed
Added an early path-blocking middleware in `server.ts` ahead of Vite/static handlers and enforced verified Firebase Bearer token authentication inside `requireAiActor`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests arrive at Express (`server.ts:635`) for `/.env` or `/assets/aistudio/*` | Path check matches protected prefix |
| 2 | Middleware returns HTTP `403` JSON `{ code: 'FORBIDDEN' }` before Vite/static serving | **Handled Safely** |
| 3 | Unauthenticated `/api/ai/status` enters `requireAiActor` (`server.ts:406`) without Bearer header | Returns HTTP `401 UNAUTHENTICATED` |

#### Conclusion
**Fix Verified** - Sensitive static paths return HTTP `403` and all `/api/ai/*` endpoints reject unauthenticated callers with HTTP `401`.

### Stored / Reflected Map Popup Rendering (`MapView.tsx` & `ClientDetailView.tsx`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized HTML Rendering |
| Impact | High |
| Affected File | `src/components/MapView.tsx:48` |
| Test Scenario | Client name payload `<img src=x onerror=alert(1)>` rendered inside a Leaflet map marker popup |

#### How It Was Fixed
Wrapped all dynamic client name and street/neighborhood/city interpolations in `escapeHtml()` (`src/utils/securityValidator.ts:27`) and validated finite `lat`/`lng` bounds before creating markers.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Untrusted string `<img src=x onerror=alert(1)>` enters `MapView.tsx:50` and `ClientDetailView.tsx:98` | Passed to `escapeHtml()` |
| 2 | `<`, `>`, `"`, `'`, and `` ` `` are converted to HTML entities (`&lt;img src=x onerror=alert(1)&gt;`) | Script tags neutralized |
| 3 | Leaflet renders literal text inside `.bindPopup(popupContent)` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Verified via automated assertion on `escapeHtml('<img src=x onerror=alert(1)>')`; no unescaped HTML tags reach Leaflet DOM popups.

### Backup Tampering & Plaintext Credential Stripping (`backupService.ts`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Weak Integrity Verification & Credential Persistence |
| Impact | Medium |
| Affected File | `src/utils/backupService.ts:14` |
| Test Scenario | Modifying an employee name inside a JSON backup after `sha256:` checksum generation, or supplying a legacy `password` property |

#### How It Was Fixed
Replaced the 32-bit FNV checksum with asynchronous Web Crypto `SHA-256` (`sha256:<hex>`) over canonical `{ schemaVersion, clients, loans, employees, settings }` data, and stripped any `password` field via `sanitizeEmployeeRecord()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Backup JSON with valid `sha256:` digest passes `validateBackupFile()` (`backupService.ts:112`) | Validated as `true` |
| 2 | Single field mutation (`Maria Eduarda` -> `Tampered Name`) recomputes SHA-256 in `validateBackupFile()` | Digest mismatch detected (`valid: false`) |
| 3 | Legacy employee record with `password` passes through `sanitizeEmployeeRecord()` (`securityValidator.ts:49`) | Credential field stripped before export/import |

#### Conclusion
**Fix Verified** - Verified via automated Node/WebCrypto test confirming valid `sha256:` passes, tampered JSON fails, and `password` properties are removed.
