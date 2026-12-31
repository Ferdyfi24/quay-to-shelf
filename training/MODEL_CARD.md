# Scan model

Reads a dual-energy X-ray of a loaded 20 ft container and answers, for each of 16 columns along the box, which goods are there. The game compares that with the papers and shows a match between 0 and 100%.

**Use.** A game, and a demonstration of a human-in-the-loop release line. It has never seen a real X-ray and must not be used on one.

**Input.** 32 x 128 pixels, two channels (what the low and the high energy lets through). **Output.** 16 columns x 10 classes: empty, clothing, shoes, bottled drinks, tyres, electronics, motorbikes, furniture, frozen food, e-scooters.

**Network.** Three small convolution blocks, then one convolution that looks at a column and its neighbours, then one answer per column. 17,096 weights, stored as 8-bit integers, 24 KB. Trained with Keras; the browser runs it with about a hundred lines of plain JavaScript (`site/js/ai/model.js`).

**Data.** Drawn by `site/js/ai/xray.js`, the same painter that draws the picture on the player's screen: cartons, bottles, frames and pallets with random size, fill, gaps and noise. In 45% of the training boxes a second kind of goods hides in the load, behind anything from nothing to 60% cover.

| | Version 1 | Version 2 |
|---|---|---|
| Training boxes | 2,400 | 14,000 |
| Knows e-scooters | no | yes |
| Columns right, unseen boxes | 97.5% | 99.2% |

**Results.** 3,000 unseen boxes per test, 40% of them with something in them that the papers do not mention. The test boxes are harder than the training boxes, with cover up to 75%.

| Release line | v1 caught / false alarms | v1 with e-scooters | v2 with e-scooters |
|---|---|---|---|
| 60% | 85.0% / 0.1% | 86.8% / 11.7% | 97.0% / 0.0% |
| 80% | 91.3% / 2.6% | 92.3% / 14.1% | 98.6% / 0.1% |
| 90% | 94.1% / 11.3% | 95.3% / 22.6% | 99.3% / 0.3% |
| 95% | 96.5% / 26.8% | 97.2% / 37.9% | 99.6% / 1.4% |

The table comes from `npm run evaluate`, and a test checks that it can be reproduced.

**What it gets wrong.** Goods that look alike in both energies, small hidden loads behind dense ones, and anything it was not trained on. Version 1 has no word for e-scooters and calls four out of five columns of them electronics, the rest tyres or motorbikes. The game uses exactly that failure: false alarms go from 2.6% to 14.1% on the day they arrive, the desk fills up, and labelling a few boxes is what empties it.
