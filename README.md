# Trellis

A planner for two. Each person has a vine on the same garden arch, and every thing they finish opens a flower on it. Something done together opens a gold one.

Trellis is also the front door to [Tandem](https://tandem-31s.pages.dev/demo/), for money, and [Lantern](https://lantern-9tn.pages.dev/demo/), for wishes.

**[Try the demo](https://trellis-bcx.pages.dev/demo/)** with a made-up household. Open it in two windows to be both people.

![A sprout and a bunny stand under a garden arch at sunset, each with a vine that flowers as they get things done, above the cards for the day](docs/overview.png)

## How it works

- **Two planners.** You can see each other's, and change only your own. A shared plan is in both straight away, and either of you can change it.
- **Clear your head.** Type one thought per line and check where each one goes. `dentist tue 4pm` is a plan, `buy flowers` goes on the list, `try Mango Tree Café` is hung up in Lantern, and `paid 400 for lunch` waits until you finish it in Tandem.
- **Today** has fifteen cards, from Clear your head to the year ahead. Turn off the ones you don't want in Me.
- **Week** is a calendar with a month, a week and a day. Drag a plan to move it, pull its bottom edge to make it longer, or drag on an empty space to add one. On a phone, hold it first.
- **Focus** is a pomodoro timer. A tree grows while it runs, and every whole session adds it to your forest. See your own forest, the other person's, or both together.
- **Habits** can follow a card, run a timer, or be a simple tick. Seven days in a row earn a rest day, and a missed day uses one.
- **The year** has a word, goals, a picture board, a life wheel, a square for every day and a bookshelf. "Read 12 books" counts by itself.
- **Notes** can be shared and turned into plans. The journal keeps a line, a mood and three good things a day.
- **From the other two apps,** Trellis reads which bills are due, never an amount, and the days planned for a wish.
- **Without a connection,** changes stay on the screen and are saved once it is back. Keep Trellis open until then.

## Run it

```sh
npm install
npm run dev            # a made-up household, without an account
npm test               # the rules and the database, in a throwaway database
npm run test:ui        # the app, in Chrome
```

## Host it

Trellis is one more set of tables inside Tandem's Supabase project, so host Tandem and Lantern first.

1. Run the file in `supabase/migrations` on that project. **Never run `db push` or `config push` from this folder.** The migration history and the sign-in settings belong to Tandem.
2. Copy `.env.example` to `.env.production.local`, with the same address and publishable key as Tandem.
3. For notifications, run `npx web-push generate-vapid-keys --json`. Save the whole answer as the Edge Function secret `TRELLIS_PUSH_KEYS`, and only the public key as `VITE_PUSH_KEY`.
4. Set your own address as `site` in `supabase/functions/trellis-news/index.ts`, then `supabase functions deploy trellis-news`.
5. For reminders, turn on the `pg_cron` and `pg_net` extensions in Supabase, and run this once with your own project address:

   ```sql
   select cron.schedule('trellis-reminders', '* * * * *', $$
     select net.http_post('https://<project>.supabase.co/functions/v1/trellis-news')
     where trellis.remind();
   $$);
   ```

6. `npm run build`, then `npx wrangler pages deploy`.

## Publish it

[GitHub Actions](.github/workflows/ci.yml) publishes this repository's own site:

1. A change reaches `main`, and every check passes.
2. The run compares `main` with the last published version. It skips publishing when the website is unchanged, and warns when files in `supabase/` changed. Apply those by hand first.
3. The owner opens the run and approves the `production` step. The site is then built, published and checked.

To publish the current `main` again, choose **Run workflow** on the CI/CD page. To undo a release, roll back to an earlier deployment in the Cloudflare dashboard.

The `production` environment on GitHub accepts only `main`. It holds the three `VITE_` values as variables, and `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as secrets. The token needs the Cloudflare Pages edit permission. GitHub has no key to Supabase.

## Contribute

Trellis is open source, and ideas and fixes are welcome. Fork it, make your change on a branch, and open a pull request. The owner reviews every pull request, and only the owner can merge one. You can run the whole app with a made-up household, without an account. [Read the contributing guide](CONTRIBUTING.md) to get started.

## License

[MIT](LICENSE)
