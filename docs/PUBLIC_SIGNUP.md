# Windows public signup

This deployment supersedes the private-only runbook for web access. Keep the existing database, media mount and private Serve listener on 443. Never expose the old 8081 or 8082 listener through Funnel.

1. Use an existing Windows checkout with a signed-in owner, the original database running and a current backup. Fast-forward to the public signup release. Confirm that the working tree contains no conflicting edits.
2. Open PowerShell at the checkout and run `./deploy/windows/Enable-PublicSignup.ps1`. Use the email associated with your Resend account and a sending-only API key. A test message is sent to that inbox. The ignored Windows production environment file stores the key alongside the database credentials. Keep it private. Never post Compose configuration output.
3. Approve Tailscale Funnel if prompted. Only port 8443 should be public. It forwards to the dedicated learner listener on Windows loopback port 8083. Admin operations stay on the private site. The laptop must stay awake with Docker and Tailscale running. Funnel bandwidth limits apply.
4. Confirm the signup sender as described below. Test the signup link from a device off Tailscale. Create a learner account, request lectures, and verify the email. Use the private /videos link to review requests. Approve only people whose identity you independently confirmed and only if you can share every published video with them. Older accounts can have unverified emails. Resend receives the address and account ID in the notification. A request is queued once. Failed email attempts retry after ten minutes. Decisions are made in the app. The applicant checks their status in the library.
5. Approve, test seeking, revoke, and confirm a fresh video request is denied. Revoke stops future requests, not bytes already delivered. Previous anonymous lecture links no longer work, even on Tailscale. Learners with older accounts must also request access. Signup is capped at 60 attempts per 15 minutes per API process. Self-service password reset is unavailable.

To take public access offline, use `& "$env:ProgramFiles\Tailscale\tailscale.exe" funnel --https=8443 off`. To also disable registration, set PREPTRACK_SIGNUP=false in the private environment file and recreate the API with Docker Compose. Keep port 443 private. Do not revert to the older unauthenticated video endpoints while Funnel is enabled.


## Mandatory signup verification

The feature flag `enabled` on GET /api/auth/signup is retained for the installed Docker health check. Use `acceptingRegistrations` to check live registration availability. GET /api/auth/session exposes that same decision in `signupEnabled`. Existing accounts can sign in. Legacy invitation creation and acceptance are disabled.

### Brevo with an individual sender

1. Verify your sender address in Brevo and enable transactional email. Create a dedicated API key. Keep it out of source control, chat and public links.
2. Sign in as the owner on the private HTTPS site over Tailscale. Click your name and select **Signup email**. Enter the sender and key. Choose **Send test code**.
3. Check the existing lecture notification inbox and enter the code in the same panel. Registration opens after successful confirmation. Test a learner signup from another inbox. Brevo processes the recipient address and verification message. Resend remains separate for lecture requests.
4. **Pause registration** removes the saved configuration. The API stores the credential encrypted with Spring Security using the deployment database password. Rotating that password requires re-entering the key. Never share the environment file or database backup. PrepTrack caps Brevo attempts at 300 per UTC day including tests and failed sends. Provider limits may apply earlier.

### Resend with a verified domain

With no row in `signup_sender`, both the code and account creation endpoints reject requests. The Resend sandbox address is excluded. After verifying a domain in Resend and checking the Windows sending key can send from it, an administrator can configure a real address through the private PostgreSQL console. Replace the example address first.

```sql
INSERT INTO signup_sender (sender_email) VALUES ('learn@your-verified-domain.example')
ON CONFLICT (singleton) DO UPDATE SET sender_email = excluded.sender_email, brevo_credential = NULL;
```

Test delivery before announcing registration. To pause again, use `DELETE FROM signup_sender`. The API requires a name, a password and the correct six-digit code for that email. A code lasts ten minutes with five guesses and is consumed once. A restart discards outstanding challenges. A verified inbox does not grant lecture access.
