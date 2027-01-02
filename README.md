# PawRelay

A one-minute game for pets that are waiting for a home. Pick the better of two photos ten times. If you're a person, a sponsor pays for food, and the pet gets a better cover photo. Then pass the baton to a friend.

- **Play:** https://prashantkumar0075-hub.github.io/pawrelay-sponsor-match/
- **Notebook with every test:** https://www.kaggle.com/code/prashantkumar0075/pawrelay-photo-model-and-person-check
- **Made for:** [PetFinder.my: AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good)

All payments are simulated. No card is asked for, and nothing you do leaves your device unless you send the link yourself.

## Run it

No build step and nothing to install.

```sh
npm start   # serves docs/ on http://localhost:8000 (needs Python 3)
npm test    # 30 tests of the game, money, baton and model code (needs Node 20 or later)
```

## What's inside

| File | What it does |
|---|---|
| `docs/core.js` | Every rule, with no page code: rounds, person check, beliefs about photos, ledger, baton, wait model |
| `docs/photo.js` | Opens photos, makes the check pairs, runs the photo model in the browser |
| `docs/app.js`, `docs/proof.js` | The screens |
| `docs/data/` | Model weights, test results and eight demo profiles, all written by the notebook |
| `notebook/` | The Kaggle notebook that trains and tests the models |
| `test/` | The tests |

## How a round is judged

Four of the ten pairs are checks: a photo next to a spoiled copy of itself. Every round has a harsh black-and-white photocopy and three of five other kinds (blur, grain, washed out, upside down, one corner).

- All four right: paid at once, with any round that was waiting.
- Three right: waits for the next perfect round.
- Fewer: refused. At 120 to 1 against a person, the device earns nothing more that day.
- Never more than 10 paid rounds per device per day, or more than the sponsor pledged. Money is counted in whole sen.

## Results on PetFinder.my data

| Question | Result |
|---|---|
| Photo appeal: picks the more popular of two photos at least 40 points apart | 85% (12 hand labels: 52%, CLIP B/32: 83%) |
| Photo appeal: error on 9,912 photos, grouped cross-validation | RMSE 17.9 (always guessing the average: 20.6) |
| Listings where another photo beats the cover | 73% of 5,000 |
| Best of four photos found after 20 weak votes (simulated voters) | 58% with the model, 47% without |
| Rounds paid: careful person, random clicker | 96%, 2% |
| Wait model on 1,119 unseen rescuers | AUC 0.709 (first version 0.640) |

## Limits

There is no server, so each device keeps its own ledger and a determined programmer could forge a baton. A live service needs one small function that hands out the checks and keeps their answers. Voters in the tests are simulated, and nobody has raised real money with this yet.

## Credits and licences

Code: Apache 2.0. Pet photos and profiles: PetFinder.my, from its Kaggle datasets, shown for this competition only and **not** covered by the code licence. Photo encoder: [DINOv2-small](https://huggingface.co/facebook/dinov2-small) by Meta AI (Apache 2.0), 8-bit ONNX version by Xenova. ONNX Runtime Web: MIT. Fonts: Baloo 2 and Hanken Grotesk, SIL Open Font License. AI coding tools were used and are disclosed in the writeup.

Version 2, the earlier sponsor-match simulator, is in the Git history.
