# Publishing with GitHub Pages

The workflow in `.github/workflows/collect.yml` collects your activity four times a day, draws the statistical cards and publishes them. You need no server, personal access token or deployment key.

## What is published

| File | Address |
| --- | --- |
| `activity.json` | `https://<user>.github.io/<repository>/activity.json` |
| Cards | `https://<user>.github.io/<repository>/widgets/<type>.svg` |

The cards are `stats`, `streak`, `comparison`, `distribution`, `weekdays`, `monthly` and `overlap`. `overlap` needs two accounts, so with one account there are six.

If your account's Pages site has a custom domain, GitHub uses it for project sites too, so check the address shown after your first run. There is no page at the root, which answers 404.

## Set it up

1. Fork the repository.
2. Put your usernames in `forgemap.config.json` (see the README). `cards` is optional and sets how the cards look: `theme`, `background`, `border`, `text`, `heading`, `muted` and `radius`. Remove it or change it, so that you don't inherit someone else's colours. It needs the `accounts` form of the configuration, not the short form.
3. In the repository, open **Settings**, then **Pages**, and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab. In a fork, confirm that you want workflows to run, then choose **Publish activity** and **Enable workflow**. Forks have scheduled workflows switched off.
5. Choose **Run workflow**. When it finishes, the address is shown on the `deploy` job.
6. Open `activity.json` and a card at that address.

To try the same build on your own machine, run `npm run pages`. It fetches live data and writes `_site/`.

## Your own domain (optional)

1. Verify the domain first, so that nobody else can claim it: in your **account** settings, open **Pages**, choose **Add a domain**, and add the `TXT` record GitHub shows to your DNS.
2. In your DNS, add a `CNAME` record from the subdomain to `<user>.github.io.` (without the repository name).
3. In the **repository** settings, under **Pages**, enter the subdomain as the **Custom domain**.
4. When the certificate has been issued, tick **Enforce HTTPS**.

No `CNAME` file is needed when publishing with Actions. The files are then at the root of the domain: `https://<subdomain>/activity.json`.

## Use the files

In a README:

```markdown
![My contributions over the past year](https://<address>/widgets/stats.svg)
```

With the web component on another website:

```html
<forge-map src="https://<address>/activity.json"></forge-map>
```

GitHub Pages currently lets other origins read its files, which the component needs. That is how it behaves rather than a documented promise. A site with a Content Security Policy must allow the address in `connect-src`, and in `img-src` for the cards. Caches may keep a file for about ten minutes.

## When things fail

A run publishes only if the tests pass, every account answers and every file passes its checks. Otherwise the previous publication stays, and `generatedAt` in `activity.json` shows how old it is. GitHub emails you about failed scheduled runs, depending on your notification settings.

One gap: Codeberg answers an account with no visible activity with an empty list, whether the account is inactive or has chosen to hide its activity. That is valid, so once it has been confirmed it is published, with a warning in the run's log.

### Retries

Each account gets up to three attempts, and an account that has answered isn't asked again.

| Answer | What happens |
| --- | --- |
| Network failure, timeout (20 seconds), or a connection lost part way | Tried again |
| HTTP 408, 429, 500, 502, 503 or 504 | Tried again |
| Any other HTTP error, including 400, 401, 403 and 404 | The run fails at once |
| A redirect or a certificate error | The run fails at once |
| A page or JSON that can't be read, or a calendar with days missing | The run fails at once |
| An empty Codeberg calendar | Tried again; accepted if the last attempt is also empty and it was seen at least twice |

The wait before the second attempt is one to two seconds, and before the third two to four, chosen at random within those limits. A `Retry-After` header is honoured if it asks for longer. If it asks for more than 60 seconds, ForgeMap gives up instead of asking again too soon.

Every failed attempt is logged with its reason, in the **Run `npm run pages`** step of the workflow.

For scheduled publication this means:

- A passing fault no longer costs a publication.
- A run that still fails publishes nothing, and the next scheduled run, about six hours later, starts again with three fresh attempts.
- A failing account adds up to about a minute of timeouts, or two minutes of waiting if it sends long `Retry-After` values, well within the job's 15-minute limit for a few accounts.
- A genuinely inactive Codeberg account costs two extra requests and a few seconds on each run.

## Inactivity

GitHub switches off scheduled workflows in a public repository after 60 days without repository activity. New commits count; the scheduled runs themselves do not. GitHub may also delay scheduled runs, or drop them when busy.

To recover, open **Actions**, choose **Publish activity**, select **Enable workflow**, then **Run workflow**. The last publication stays online in the meantime. ForgeMap does not make artificial commits to avoid this.

## Undo

- To go back to earlier data, open an earlier successful run and choose **Re-run all jobs**. This repeats that run's code, but collects today's figures.
- To stop publishing, disable the workflow. The last publication stays online.
- To take the files offline, unpublish the site under **Settings**, **Pages**, and remove the DNS record if you added one.
