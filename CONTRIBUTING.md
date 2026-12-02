# Contributing

The files in `tools/` and `agents/` are **rewritten every week from the Intelloro database**. A change you make
to a file here, or a pull request that edits one, is overwritten by the next update, so please do not edit them.

## Why we do this

<!-- Same wording as src/lib/constants/community-commitment.ts in the Intelloro app. Change both together. -->

Intelloro is built for the community: to help people choose AI tools and agents on facts. We do not work to promote any product or to put any product down. No one can pay us to change a fact, a score or a place in a list.

In the future we plan to earn money from sponsors and ads. Sponsored places will always be labelled "Sponsored", and they will never change a fact or a score.

Every fact and every score, from the data to the scoring, follows the same published methodology. Our checks are partly automated and we are human, so mistakes can happen. They will not come from anyone's money or anyone's bias, and when we find one we fix it.

If you think something is wrong, please don't just say we are wrong: show us. Send the vendor's own page and the exact sentence, and we will check it and fix it. We are grateful to everyone who helps make this data more accurate.

## To fix a wrong value

Open an issue and choose **Data correction**. Give the item (its Intelloro slug), the field, the correct value, a link
to a page on the vendor's **own** website (or a government / standards register such as fda.gov or iso.org), and the
**exact sentence** from that page. A bot checks that the sentence is on the page, a person reviews it, and only an
approved correction changes the data, with the source recorded.

You can also use **"Suggest a correction"** on the item's page on intelloro.com.

## What we do not take

- Pull requests that edit `tools/*.json` or `agents/*.json`.
- Corrections based on forums, blogs, share links or other directories.
- Security problems: see [SECURITY.md](SECURITY.md), never a public issue.

## Questions and ideas

Use [Discussions](https://github.com/ai-tools-and-agents/data/discussions) to ask a question or to tell us which
data you would like to see. Everyone taking part follows our [Code of Conduct](CODE_OF_CONDUCT.md).
