# PrepTrack

[Explore PrepTrack](https://preptrack-self.vercel.app/) · [Sign up](https://preptrack-self.vercel.app/signup) · [Sign in](https://preptrack-self.vercel.app/login)

Practice DSA, system design and low-level design. Track attempts, bookmarks and reviews in your own account. No Tailscale installation or GitHub login is required for the public site. It runs on the owner’s laptop and may be offline.

Create a learner account with your name, email and password. Enter the six-digit code from your inbox within 10 minutes. If registration is paused, existing accounts can still sign in.

The short sign-in and signup links redirect to the Windows server. Its Tailscale hostname appears in your browser after the redirect.

## Find your next session

In the DSA library, sort by title or the first alphabetical topic. With **Show difficulty** on, filter by Easy, Medium or Hard and order the full results from easy to hard or hard to easy.

Use **Ctrl+K** or **⌘K** to find a question, design case or workspace page. The overview shows your activity over the past week, progress by track and reviews due.

In System design and LLD case studies, use the progress filters to find your work. **Start** opens a new design. **Save draft** marks it in progress so you can **Continue** later. Add requirements and a confidence rating to finish. Completed designs turn green and you can **Review** them at any time.

## Lectures

Choose **LLD video library → Request access** after signing in. The owner receives your account email and ID through Resend and reviews the request. Check the library for your decision. Legacy accounts may have unverified addresses. Use a unique password. Your progress and account data are stored on the owner’s laptop.

## Hosting

See [Windows public signup](docs/PUBLIC_SIGNUP.md) for deployment and [project context](PROJECT_CONTEXT.md) for architecture and the original private installation.

## Local frontend

Install Node.js 20+ and run:

```sh
npm install
npm run dev
```

For backend and Windows deployment instructions, use [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) and [`docs/WINDOWS_DEPLOYMENT.md`](docs/WINDOWS_DEPLOYMENT.md). Never commit production secrets, media, database dumps, or user data.
