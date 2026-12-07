# Noble Bereans

A small, playable Noble Bereans demo (NO-bul buh-REE-unz). The Bereans checked the Scriptures every day to see what was true (Acts 17:11). It teaches from Scripture: a missed question stops the game, shows a verse and a short explanation, then asks that same question again. Progress stays in this browser until a player creates an account.

The sample questions are placeholders (`review.status` is `draft`). Each question names an NKJV reference. The words on screen come from API.Bible when `API_BIBLE_KEY` is set. The short quotations in the content files are for review only and are not shown.

## Run it

```bash
npm install
npx playwright install chromium
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) while developing. The deployed app is [https://noble-bereans.vercel.app](https://noble-bereans.vercel.app). Preview URLs look like `https://noble-bereans-git-*.vercel.app`. Source is [bolyard996743/lamp-and-path](https://github.com/bolyard996743/lamp-and-path); GitHub redirects the previous repository name. On a phone, tablet, or desktop the layout stays one column with large tap targets.

To check the production build, lint, and tests:

```bash
npm run build
npm run lint
npm test
npm run test:e2e
```

`npm run build` validates every content file before Next.js builds. A bad file fails the build. `npm test` runs the same check plus the game-logic tests. Playwright covers the wrong-answer, teach, and re-ask flow at a phone size and a desktop size.

You can add the site to your home screen. After a production build, pages you have already opened keep working offline.

## How a round works

1. Enter a birthday. The app stores that date on this device and derives the audience (child, teen, adult, or older) from it, then you choose a guide: Judah the Lion, Agnes the Lamb, Shalom the Dove, Zion the Eagle, or Hunter the Great Fish.
2. Take the placement quiz (13 questions, foundation through expert). Only the first try counts. The score is a ratio, so the same bands work for this longer quiz. It picks a starting cycle and tier. The results screen always says: everyone starts in a different place. The chosen guide's lines for that question are shown as text. Recordings are not included yet.
3. From home, follow your private Knowledge Path: Seed, Sprout, Rooted, Growing, Established, Fruitful, Deep Roots. You also see the current cycle, section, and first-try streak.
4. Play. A wrong answer brings your guide’s words, one to three verses, and a guiding explanation for your age group (adult if that wording is missing). The explanation points you toward the verse. It does not state the correct choice, and the choices are not highlighted. Press **I’m ready** and the same question returns with the choices in a new order. After two misses, a longer explanation appears, still without giving the choice away. A correct answer after a retry shows the one-sentence takeaway, which may state the answer. The next question waits until this one is correct.
5. Leaderboards score mastered questions. Signed out, the board is read-only and your points stay on this device. With an account, your username is listed.
6. The Bible tab opens the NKJV one chapter at a time: book, then chapter, then the text from API.Bible. A player can highlight a verse and write a note. The note stores the reference and the player's words. It does not store the verse. NKJV is licensed for non-commercial apps with up to 5,000 monthly users.

Home, Play, Bible, and My Verses stay on the page. Sound, Leaderboards, Settings, and Account are in the menu at the top right. Account stays hidden for a player under 13.

Sound plays `public/audio/<mascot>/<line-id>.mp3` when that file is in the project, and when a line names `audio_file`. A missing recording stays silent. The words are always on screen. Turn sound off from the menu or from Settings. There are no mascot animations. Hunter never says outright that he swallowed Jonah.

Season totals are stored apart from the Knowledge Path and are not shown as a rank.

## Add content

Questions live in `content/questions/<cycle>-<book>-<batch>.json`. Mascot lines live in `content/mascots/<mascot>-<batch>.json`. One JSON file per batch, UTF-8, format version 1. IDs are stable and never reused.

A question needs an adult prompt, four choices (or two for true/false), an answer id, one to three verses, an adult explanation, and a takeaway. Each verse needs `translation: "NKJV"` and a short, accurate quotation. The verse may contain the answer, because the player should find it in Scripture. Explanations must guide, not reveal: `explanation` (every age variant) and `extended_explanation` must not state the correct choice or contain that choice's text. Do not write "the correct answer is" or highlight a choice. The `takeaway`, shown only after a correct retry, may state it. Child, teen, and older wording is optional and must not change the biblical fact. Mark unfinished work with `review.status` of `draft`.

Mascot moments are: welcome, mascot_selected, placement_intro, placement_result, wrong_intro, retry_prompt, correct, correct_after_retry, streak, section_complete, cycle_complete, level_up, leaderboard_reassurance, daily_return, encouragement_general. Give each moment at least two lines, including one with audience `all`. The app picks a line for the player’s age and falls back to `all`. Set `audio_file` to something like `audio/judah/judah-wrong-001.mp3` when a recording exists, or leave it `null` and drop the mp3 at `public/audio/<mascot>/<line-id>.mp3`.

Check a batch before you rely on it:

```bash
npm run validate-content
```

The validator uses Zod. It also runs inside `npm test` and `npm run build`.

The home card reads `content/devotions/devotions.json`. Each entry is an id, an API.Bible passage id (`JOS.1.8` or `PRO.3.5-PRO.3.6`), and an image file in `public/devotion/`. The approved list has at least 365 distinct references. A Chicago date picks one of them from a shuffle seeded by the cycle, so a reference does not return until every entry has been used. Verse wording is fetched, not stored in that file.

## Accounts

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the Supabase dashboard (Project Settings → API → anon public key). `NEXT_PUBLIC_SUPABASE_URL` is already filled in for this project. Leave both unset and the app stays in guest mode: progress remains in this browser, and nothing tries to reach Supabase.

`API_BIBLE_KEY` is the server-only API.Bible key for the NKJV (Bible id `63097d2a0a2f7db3-01`). Set it in Vercel for Production and Preview. Do not prefix it with `NEXT_PUBLIC_`, and do not commit a real value. Without it, verse text shows a short message instead of a quotation. The app calls `https://rest.api.bible/v1` only from server route handlers. A chapter is fetched once and reused for later verses. That copy is sealed with `SCRIPTURE_CACHE_KEY` and stored with `SUPABASE_SECRET_KEY` in `scripture_chapter_cache`. Both are server-only. Set them in Vercel when you apply `supabase/migrations/20261103011530_scripture_chapter_cache.sql`. The anon key cannot read the table, and no route exports it. A row is refreshed within 14 days. If the monthly API quota runs out, the player sees the same short retry message. Highlights and notes are references plus the player's own note. NKJV on a Starter or Pro plan is for non-commercial apps with no more than 5,000 monthly users.

```bash
# later, when you are ready to create the tables. This repo does not apply them for you.
supabase link --project-ref wmopoyxwghddtkbmrfyy
supabase db push
```

Sign-up confirmation and password reset send the player to `/auth/callback` on the origin they are using (`window.location.origin`). A build without a browser uses `https://$VERCEL_URL`, and otherwise [https://noble-bereans.vercel.app](https://noble-bereans.vercel.app). In the Supabase Auth settings, allow `http://localhost:3000/auth/callback` and `https://noble-bereans.vercel.app/auth/callback`, plus any preview host you use. That dashboard change is not made from this repo.

The first screen asks for a birthday with a month, day, and year, and it does not suggest an age. The birth date is stored on this device only. A date under 13 keeps the child audience, has no account, and sends nothing to the server. That first answer stays if they leave and come back. When the stored date computes to 13 or older, the app asks once about creating an account, with Not now remembered. Age 13 and older can create an account or play on this device. Playing without an account shows a warning first: progress stays on this device and cannot be moved unless they create an account later. Settings shows Create account only while signed out. Sign-up stores the username, birth date, and audience in user metadata and returns to `/auth/callback`. When email confirmation is on, there is no session yet; `supabase/migrations/20261029200000_profile_from_signup.sql` creates the profile row from that metadata. This repo does not apply that migration. Progress stays on the device until the first sign-in, which uses the existing merge. A profile with no username asks for one then. Sign-up or sign-in asks before moving this device's questions, placement, and mentor into the account. The audience is derived from that date when the row is read and whenever it is saved, so it moves as they age. The database rejects a birth date under 13. A signed-in player who has no birth date is asked once. Password reset is an email link. Continue with Google uses the same `/auth/callback` page. A Google account with no username is asked to choose one.

A username is 3–20 letters, numbers, or underscores. It is unique ignoring case, checked for profanity and for email, phone, or web-address shapes, and it cannot be changed after it is saved. The database trigger rejects a username update. The username is the leaderboard name.

Leaderboard points are the sum of mastered questions by tier: foundation 1, intermediate 2, advanced 3, expert 4. Signed-in players see the top 15 and a window of 10 above, themselves, and 4 below. Those reads return username, points, and rank only. Signed-out players of any age are not listed and submit nothing. They see the same read-only window around their on-device point total, with `You: N points (just on this device)` underneath. That request sends only the point number.

On sign-in, if this device already has progress, the account page asks before uploading. The merge keeps every mastered question, the higher miss count, the further cycle and tier, and both sets of notes.

The browser uses the anon key only. It never receives `SUPABASE_SECRET_KEY`. Row-level security is on `profiles`, `question_progress`, and `verse_marks`. Each policy allows a row only when `(select auth.uid())` is that row's `user_id`. `verse_marks` stores a book id, chapter, verse range, color, note, and timestamps. It does not store verse wording. The Knowledge Path is not a separate table: it is derived from the saved cycle and tier.

`getPlayerRepository()` is what the screens save through. It is the local repository until a signed-in teen, adult, or older player is syncing; then it writes the device copy first and the account second.

`npm test` reads the migration and checks that row-level security is enabled and that every policy uses `auth.uid()`. `supabase/tests/rls.test.sql` is the same check in pgTAP. Run it with `supabase test db` once the Supabase CLI and a local database are available. They are not required to play or to run the app tests.

## Bible tab

`getBibleProvider()` in `src/lib/bible/index.ts` is what screens call. It reads `/api/bible/chapter` and `/api/bible/passage`. Those route handlers are the only callers of API.Bible. They send `API_BIBLE_KEY` and `fums-version=3`, then return the verses, the copyright line, and a FUMS token. A passage is cut from the cached chapter, so a second verse in that chapter does not call API.Bible again. The browser still reports the FUMS token with `https://pkg.api.bible/fumsV3.min.js`, including when the chapter came from the cache. Every place that shows verse text also shows the NKJV copyright and a link to API.Bible.

A wrong answer still shows the verse that contains the answer. The explanation does not state the choice. If the key is missing, the player sees a short message and the reference, not a stored quotation.

Highlights and notes use `createVerseMarkStore` in `src/lib/bible/marks.ts` and, for an account, `verse_marks`. Each mark stores a book id, chapter, verse range, optional color, the player's note, and timestamps. It does not store verse wording. The local key is `bible-trivia-marks-v1`. `supabase/migrations/20261102180000_bible_reader_marks.sql` restates owner-only row access for that table. This repo does not apply it.
