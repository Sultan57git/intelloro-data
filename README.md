# Intelloro data

Open facts about the AI tools and agents listed on [intelloro.com](https://intelloro.com): one file per item,
taken from what each vendor publishes (category, pricing type, platforms, deployment, API and SDK access,
sign-in options, links). The files are rewritten from the Intelloro database, so they follow the site.

## We can be wrong — help us fix it

We are a small team working with AI, so mistakes happen and data goes out of date. When you find one and send
the vendor's own page with the exact sentence, you fix it for everyone who relies on this data. A person reads
every correction before anything changes.

<!-- Same wording as src/lib/constants/corrections-message.ts in the Intelloro app. Change both together. -->

## How to suggest a correction

1. Open a new issue and choose **Data correction**.
2. Give the item (its Intelloro slug), the field and the correct value.
3. Link a page on the vendor's **own** website (or a government / standards register such as fda.gov or iso.org)
   and paste the **exact sentence** from it. Forums, blogs, share links and other directories are not accepted.
4. A bot reads that page and comments whether the sentence is on it. A person then reviews it; only an approved
   correction changes the data, and every change is recorded with its source.

You can also use **"Suggest a correction"** on any tool or agent page on intelloro.com.

## What is in here

- `tools/<slug>.json` and `agents/<slug>.json` — one file per live item, with a `url` to its page on intelloro.com.
- A field that is missing means the vendor's pages did not state it. It is not a "no".
- Not in this repo: privacy and compliance details, scores, model details, integrations, and the source sentence
  and check date behind each fact. Those are on the item's page on intelloro.com after a free sign-in.

## License

Data: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). If you use it, credit
"Intelloro (intelloro.com)" with a link to the item page.

## Security

Please report a security problem privately: see [SECURITY.md](SECURITY.md).
