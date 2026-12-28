# PrepTrack entry and Windows routes

Share [signup](https://preptrack-self.vercel.app/signup) or [login](https://preptrack-self.vercel.app/login). The landing page runs on Vercel with the Vite preset, repository root, `npm run build`, output `dist` and `VITE_PREPTRACK_ENTRY_ONLY=true`. The temporary redirects in [vercel.json](../vercel.json) send browsers to the Windows host. The final address is visible. Sessions belong to that host, so users sign in again after a rename.

| Audience | HTTPS listener | Local gateway |
| --- | --- | --- |
| Learners | Tailscale Funnel on 8443 | 127.0.0.1:8083 |
| Owner | Tailscale Serve on 443 | 127.0.0.1:8081 |

Keep the owner gateway private. Public signup requires an email code. Lecture access also needs owner approval. For approvals, connect to Tailscale and open the [private review page](https://preptrack-server.taile19751.ts.net/?review=lectures).

## After a machine rename

1. Verify the Windows machine name in Tailscale and inspect `tailscale serve status --json`. Routes are keyed by hostname. Remove stale PrepTrack routes without disturbing other services.
2. Check the expected hostname in [Sync-PrepTrackLinks.ps1](../deploy/windows/Sync-PrepTrackLinks.ps1) and [Enable-PublicSignup.ps1](../deploy/windows/Enable-PublicSignup.ps1). Run the sync script on Windows to refresh both routes and the private review URL. It restarts the API if its settings change.
3. Verify HTTPS on both ports. On the public gateway check that signup works, anonymous media requests return 401 and the admin API returns 404. Then publish the updated redirects and test both shared links from outside the tailnet.
4. Confirm GitHub CI succeeds and the Windows scheduled task records the same commit in `%LOCALAPPDATA%\PrepTrack\AutoUpdate\updates.log`. Its health checks use loopback addresses. Keep Windows awake, signed in and online with Docker Desktop and Tailscale running.
