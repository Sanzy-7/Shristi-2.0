# Shristi 2.0

A community assistance Progressive Web App built with React, Vite and Supabase.

## What is implemented
- Supabase email/password sign-up, sign-in and sign-out.
- Profile records with member/helper roles.
- Persistent community help requests and status updates.
- Helper directory populated from real profiles.
- Request conversation messages with Supabase Realtime updates.
- Row Level Security policies in `supabase/schema.sql`.
- PWA manifest, icon and basic offline shell caching.

## Setup

1. Install Node.js LTS.
2. Create a Supabase project at https://supabase.com/.
3. In Supabase, open SQL Editor and run the complete contents of `supabase/schema.sql`.
4. In Project Settings → API, copy the Project URL and publishable/anon key. The anon key is designed for frontend use when RLS is enabled.
5. Copy `.env.example` to `.env` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
6. In Supabase Authentication → URL Configuration, add your local URL (`http://localhost:5173`) and deployed Render URL to allowed redirect URLs.
7. Run:
   ```bash
   npm install
   npm run dev
   ```

## GitHub and Render
- Upload the project contents to a GitHub repository.
- In Render, create a Static Site connected to that repository.
- Build command: `npm install && npm run build`
- Publish directory: `dist`
- Add the two environment variables from `.env` in Render's Environment settings.
- Redeploy after saving environment variables.

Never commit `.env`. `.gitignore` excludes it. Never expose a Supabase service-role key in browser code, GitHub or Render static-site variables.

## Important production work still required
This is a functional starter, not a fully audited production service. Before opening to the public:
- Add server-side moderation / spam controls and abuse reporting.
- Add user blocking, message rate limits and request expiry.
- Add verified-helper checks; the current helper role is self-selected and is not proof of identity or qualification.
- Add an admin review process, backups, privacy policy and terms.
- For minors, avoid public direct contact and exact location sharing; involve a trusted adult and use safe, moderated communication.
- AI classification is not enabled yet: it needs a separately deployed server-side function and a private AI API key. Never put private AI keys in `VITE_` variables.
- Map/location services are not enabled yet. Add location only with explicit consent and avoid exposing precise coordinates.
- PWA installability depends on HTTPS (Render provides HTTPS). Use the browser's Install app / Add to Home Screen option.
