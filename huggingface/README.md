---
license: cc-by-4.0
language:
  - en
pretty_name: Intelloro data - AI tools and AI agents
size_categories:
  - 1K<n<10K
tags:
  - ai-tools
  - ai-agents
  - directory
  - open-data
configs:
  - config_name: default
    data_files:
      - split: train
        path: "intelloro-data.jsonl"
---

# Intelloro data: open facts about AI tools and AI agents

One row per AI tool or AI agent listed on [intelloro.com](https://intelloro.com). The rows hold what each vendor
publishes about its product: category, pricing type, platforms, deployment, API and SDK access, sign-in options and links.

This dataset is a copy of the public GitHub repository
[ai-tools-and-agents/data](https://github.com/ai-tools-and-agents/data) and is updated from it. The GitHub
repository is the source: corrections are made there (see its CONTRIBUTING.md), never here.

## Who runs this

<!-- Same wording as MAINTAINED_BY in src/lib/constants/community-commitment.ts in the Intelloro app. Change both together. -->

This data is started and maintained by Intelloro (intelloro.com), a directory of AI tools and AI agents. Intelloro plans to carry sponsors and ads in the future; they will always be labelled, and no sponsor can buy or change the data here.

## Why we do this

<!-- Same wording as src/lib/constants/community-commitment.ts in the Intelloro app. Change both together. -->

Intelloro is built for the community: to help people choose AI tools and agents on facts. We do not work to promote any product or to put any product down. No one can pay us to change a fact, a score or a place in a list.

In the future we plan to earn money from sponsors and ads. Sponsored places will always be labelled "Sponsored", and they will never change a fact or a score.

Every fact and every score, from the data to the scoring, follows the same published methodology. Our checks are partly automated and we are human, so mistakes can happen. They will not come from anyone's money or anyone's bias, and when we find one we fix it.

If you think something is wrong, please don't just say we are wrong: show us. Send the vendor's own page and the exact sentence, and we will check it and fix it. We are grateful to everyone who helps make this data more accurate.

## Load it

```python
from datasets import load_dataset

ds = load_dataset("sultan57/ai-tools-and-agents", split="train")
free = ds.filter(lambda row: row["pricing_type"] == "FREE")
print(free["name"][:10])
```

The same file on GitHub, always the newest:
`https://github.com/ai-tools-and-agents/data/releases/latest/download/intelloro-data.jsonl`

## Files

- `intelloro-data.jsonl`: one item per line.
- `item.schema.json`: the type of every field (JSON Schema).

## Reading it

- One row per item. `type` is `tool` or `agent`; `url` is the item's page on intelloro.com.
- A field that is missing means the vendor's pages did not state it. It is not a "no".
- `auditLogs` and `hasTeamFeatures` are given only when they are `true` (the vendor states it); missing means not stated.
- Not included: privacy and compliance details, scores, model details, integrations, and the source sentence behind each
  fact. Those are on the item's page on intelloro.com.

## Found a mistake?

Please report it on GitHub, not here: open an issue in
[ai-tools-and-agents/data](https://github.com/ai-tools-and-agents/data/issues/new/choose) and choose **Data correction**,
with a link to the vendor's own page and the exact sentence. A person reviews every correction before anything changes,
and this dataset is updated from GitHub.

## Citation

```bibtex
@misc{intelloro_data,
  title        = {Intelloro data: open facts about AI tools and AI agents},
  author       = {{Intelloro}},
  howpublished = {\url{https://github.com/ai-tools-and-agents/data}},
  note         = {CC BY 4.0}
}
```

## License and credit

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit "Intelloro (intelloro.com)" with a link to the item page.
