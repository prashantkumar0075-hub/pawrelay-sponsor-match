# pawrelay-sponsor-match
PawRelay — static, browser-local sponsor-match evidence lab for PetFinder.my AI Fur Good. Simulation only; no payments or personal data.

## Judge demonstration

- [Live interactive site](https://pawrelay-sponsor-match.rightwave.chatgpt.site/)
- [Kaggle model and validation notebook](https://www.kaggle.com/code/prashantkumar0075/pawrelay-sponsor-match-evidence-lab)
- [Official writeup](https://www.kaggle.com/competitions/petfinder-ai-fur-good/writeups/pawrelay-sponsor-match-evidence-lab)
- [Walkthrough (1:40)](https://youtu.be/nnxbmPW70TU)

## Run and test locally

Requires a modern browser, Python 3 for a static development server, and Node.js 18+ for the built-in regression tests. No install, credentials, dependencies or API calls required. From the repository root:

```sh
node test.mjs
python -m http.server 8000 --directory dist
```

Open http://localhost:8000/ in your browser. The model is loaded from dist/model.json. The published source files match the audited v2 release; the model's source export and evaluation are documented in the Kaggle notebook. The tests passed 1,026 browser-core checks on 26 December 2026.

## Model and limitations

The historical PetFinder.my Adoption Prediction dataset (14,993 rows, 5,595 rescuer groups) is used only under competition terms. No raw records, personal identifiers, descriptions or animal images are distributed here. The portable JSON contains aggregate model parameters only; the Kaggle notebook is the training/validation source. The group-disjoint holdout contains 2,164 rows (ROC AUC 0.6264, Brier 0.2389 versus 0.2500 constant baseline). The prediction targets prolonged historical adoption wait, not donation propensity, welfare or adoption eligibility.

A simulated gift draws a match of 25–100%, constrained by campaign gap, sponsor balance and the RM50 per-gift sponsor cap; amounts use integer sen. All inputs and ledger operations are local to the current page session and are resettable. There are no actual payments, identities or sponsor commitments.

Application source: Apache 2.0 (see LICENSE). Historical data remains under its original dataset terms; this repository does not change or grant rights to that data. Any production use needs a verified payee, authorized sponsor pledges, payment controls, fairness review and a real outcome pilot. AI coding assistance was used and disclosed.
