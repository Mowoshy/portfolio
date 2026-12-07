# Michelle Cheng · Riverside portfolio

Run npm install, then npm run dev. Open http://localhost:3000. Edit the name or position in app/landing.js. The low-poly 3D riverbank and cat are built with three.js in app/game/scene.js. The fishing and fish drawing live in app/game/river.js.

## Shared river

1. Run supabase/river.sql in your Supabase project's SQL editor.
2. Copy .env.example to .env.local and enter the project URL and service role key. Restart the dev server. Keep the key private.
3. Open the site in a regular browser window and a private window. Draw and release a fish in the first, then click the cat in the second. The first window cannot catch its own fish. Catching a fish does not remove it from the river.
4. Review reports in the river_reports table. Three distinct reporting networks hide a fish. The owner can review river_fish.hidden in Supabase.

Without Supabase, the artwork, animation, and editor still work. Fishing shows an empty river and releasing displays a connection message.

## Vercel

Push this folder to a Git repository and import that repository into Vercel using the Next.js framework preset. Add the two variables from .env.example to Vercel for the environments where submissions should work. Deploy after running the SQL migration. Use a separate Supabase project for previews if you want preview submissions to stay separate.

