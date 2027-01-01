<p align="center"><img src="docs/logo.svg" width="112" alt="The mark: a hexagon Q, its tail is a shelf with a container on top"></p>
<h1 align="center">Quay to Shelf</h1>
<p align="center"><a href="https://quay-to-shelf.pages.dev"><b>Play it in the browser: quay-to-shelf.pages.dev</b></a></p>

A 3D retail and logistics simulator that runs in the browser. You unload the ship, decide which containers to open, run the warehouse, and then drive the goods to the shops through the real streets of North Jakarta.

![Quay to Shelf: a container ship under the quay cranes in the morning](docs/cover.jpg)

It works on a laptop and on a phone, in English and Indonesian.

## What you can do

| Mode | What happens |
|---|---|
| Control tower | The desk of a 3PL: containers coming in, containers going out and shops waiting, all on one live map. Drivers, customs brokers, shipping lines and shops call in with thirty kinds of trouble, and you decide while the clock runs. |
| Control room | One shift from ship to shelf with a limited crew: quay, yard, scan, train, dry port, inspection, receiving, picking, delivery. Seven shifts, plus a daily ship that is the same for everybody. |
| Deliveries | Pick the orders, pick a vehicle that is allowed on the site, load it and drive it. MPV, CDE, CDD, wingbox or trailer, to minimarkets, supermarkets, malls and restaurants. At the door the receiver checks the delivery note against the order, and nothing is delivered until it is signed. |
| Containers | Pull a trailer between the terminal and four warehouses and factories. Full in, empty back; empty out, full back before the ship closes; or one box for two customers, so that the way home is not empty. Thirty kinds of goods with their customs heading, packaging and temper: liquid pushes when you brake, glass hates speed bumps, a reefer warms up when you are late. |
| Quay crane and forklift | The single jobs, by hand, from outside or from the operator's seat. The box swings on its ropes, the pallet has to end up in the slot on the label. Every load has a name, a weight and a temper: steel goes up slowly, a box of televisions takes a knock badly. |
| On foot | Walk through the terminal and two yards at eye level. Five people hand out their jobs, fourteen signs explain what stands around you (reefer plugs, the X-ray portal, cross-docking, why a box needs its weight on paper), and a motorcycle taxi takes you from place to place. |
| Race, port together | Open rooms for up to four trucks or three cranes, or one with a code to send to friends. Pick a player name; empty seats go to bots. |
| Story and tasks | Ten chapters from trainee to head of operations. Scenes in the same city link them: somebody rings, a truck takes you along, and the next job starts where the scene ends. Played freely, one job leads to the next as well, from the crane to the shop and back. Daily, weekly and monthly tasks are drawn per player. |

| | |
|---|---|
| ![The control tower on a busy morning](docs/tower.jpg) | ![A call from the warehouse, with three ways out](docs/tower-call.jpg) |
| ![Driving a delivery in the late afternoon](docs/delivery.jpg) | ![The control room with the scan desk](docs/control-room.jpg) |
| ![Carrying a container from the ship to the truck](docs/crane.jpg) | ![Orders of the day next to the truck](docs/orders.jpg) |
| ![A container is emptied in the yard of DC Cakung while the clock runs](docs/yard.jpg) | ![Container contracts: what runs full and what runs empty](docs/contracts.jpg) |
| ![On foot between the stacks, with the quay cranes ahead](docs/walk.jpg) | ![The crane from the operator's seat](docs/seat.jpg) |

## The part about operations

**You look for the queue, not for the busy people.** A shift is a chain of nine steps with a crew that is too small. The report splits the time of every container into work and waiting, shows where the queue sat hour by hour, and names the step where boxes waited longest.

**Every decision can be replayed.** A shift is stored as a list of actions on a fixed clock, about twenty lines long. Playing the list again gives the same shift, tick for tick. That is what the improvement cards do: each one replays *your* shift with one thing changed. Some change a lot and some change nothing, which is the point:

| Shift, played by the built-in planner | Before | With the card |
|---|---|---|
| Saturday, wind on the quay: faster crane cycles | 84% on time | 100% on time |
| Thursday, reefers: automatic yard crane | 88% | 94% |
| Tuesday, bad papers: dock appointments | 100% | 100%, same margin |

**The tower is about what you do next.** Every way out shows what it costs in minutes and money, and what is left of the promise afterwards. Good answers are only half of it: the other half is moving trucks and telling a customer before he finds out. After each day there is a Pareto of the minutes that were lost, and one thing you may change for tomorrow. The same sixty mornings, run in different ways (`npm run days`):

| Day 5 | On time in full | Extra cost | Rules broken | Calls |
|---|---|---|---|---|
| Nobody answers | 37% | $641 | 1.1 | 20.2 |
| Any answer, picked by chance | 60% | $803 | 1.4 | 20.7 |
| Always the fastest way out | 67% | $1,408 | 4.0 | 20.7 |
| Always the cheapest way out | 57% | $278 | 0.2 | 20.8 |
| The way out that costs least in the end | 76% | $257 | 0.0 | 20.6 |
| The same, and planning ahead | 84% | $292 | 0.0 | 20.6 |
| The same, with four improvements in place | 93% | $201 | 0.0 | 12.7 |

**Empty kilometres are on every contract.** Import: full out, empty back. Export: the other way round. Both run half the way with nothing inside. A street turn takes the box from one customer straight to the next. Over two hundred seeds the share of empty driving falls from about half to 36%, and the result sheet says so after every trip. What is wrong at the gate (another seal, a hole in the roof, a weight that does not match, missing placards) can be settled on the spot, by the tower, or waved through. Waving it through comes back later, and it costs more: the tests hold the game to that.

**The copilot has limits.** It learns from the calls you settle and says how sure it is. What it has never seen it guesses, and says so. You decide from how much certainty on it may settle small calls alone. Accidents, theft and tired drivers always come to a person, and it never proposes anything against the rules, however fast that would be.

**The AI has a line, and you set it.** A small neural network reads an X-ray of every container and says how well it matches the papers. Above your line the box leaves on its own, below it the box comes to your desk. On Friday a product arrives that the model has never seen, and you label a few so it can be retrained in the middle of the shift.

| Release line at 80% | Wrong boxes caught | Good boxes stopped |
|---|---|---|
| Version 1 | 91.3% | 2.6% |
| Version 1, when e-scooters start to arrive | 92.3% | 14.1% |
| Version 2, retrained | 98.6% | 0.1% |

Three thousand unseen boxes per row, 40% of them wrong. The images are synthetic, so these numbers say nothing about real scanners. Details are in the [model card](training/MODEL_CARD.md).

## A city that runs on its own clock

One minute of play is one hour in town. The sun and the moon stand where they really are over Tanjung Priok on that day: sunrise and sunset agree with PyEphem to within two minutes. Traffic, lamps, windows, food carts, birds and showers follow the hour, and a wet road needs a longer way to brake.

![One day at the port, from before dawn to late evening](docs/day.jpg)

The places are measured too. `npm run places` compares 27 landmarks (lakes, toll gates, stations, level crossings, the stadium) with their position in OpenStreetMap: 48 real metres off on average, 228 at most. Busway stops, petrol stations and speed bumps are checked the same way.

![A freight train at the Martadinata level crossing](docs/crossing.jpg)

![A delivery truck runs into the car in front](docs/crash.jpg)

- **What you see is what you hit.** Collisions come from the same code that draws the buildings, read a second time, so a fence that is visible is a fence that stops you.
- **Trains run to a timetable** and close the barriers behind which everyday traffic queues. Drive through one and it costs you, and so does the train.
- **People** have clothes, a walk and a reaction time. They cross when their light allows it, wait at shops and busway stops, and step back for a truck. Somebody reading a phone notices it late. Whoever is hit falls like a body with bones, others come to help, an ambulance takes over, and the job is on hold for you. No blood. The self-driving truck is tested on trips past them, and it has to touch nobody.
- **A knock is explained.** Crane, forklift and truck show what touched what, how fast, what it did to the goods and what the claim costs. The damage slip of a container is the start of an equipment interchange receipt.
- **Crashes have weight.** A truck keeps its momentum and the car takes the blow: it slides on locked tyres, spins, runs into the next one and stays dented. Lamp posts bend, trees shed leaves, a parked car sets off its alarm, and the other driver gets out with something to say. The repair is on your bill if it was your fault.
- **You can hear where you are.** Every machine has its own engine, horn and place in the stereo picture: scooters, vans, trailers, forklifts, cranes, the commuter train, the ship. All of it is synthesised, there are no sound files.
- **The port plays its own music.** A truck engine has the bass, a container that lands is the big drum, twist locks and air brakes keep the beat, a reversing beeper plays the arpeggio, the hoist motor of a crane has the tune and ships blow the chords. Every job has its own arrangement, and more of the band joins in when it gets busy. It can be switched off on its own.
- **From the cab.** The truck has a driver's seat with working dials, mirrors and wipers, the forklift has one behind the mast, and the crane has one under the trolley with a glass floor. On foot you see all of them from below.
- **The camera is yours.** In every view from above you slide the map with the left button or the edge of the screen and turn it with the right one, as far round as you like.

## How it is built

- **No framework, no build step.** JavaScript modules and a trimmed copy of three.js. `site/` is what gets served.
- **The simulation** (`site/js/sim`) knows nothing about the screen. The same files run in the browser, in the tests and on the server.
- **The map** (`map/`) starts from OpenStreetMap. Distances are 1:5, lanes, trucks and buildings keep their size. That leaves 28.5 km of streets, 58 junctions with traffic lights, 27 shops, and five warehouses and factories in the districts where Jakarta has them. About 6,300 buildings are generated along the streets.
- **Traffic and the self-driving truck** (`site/js/city/physics.js`) follow lanes, stop at red, keep junctions clear and overtake when there is room. The tests let the truck drive to every shop, from the warehouse and from the port.
- **The scan model** has 17,096 weights and is 24 KB. It was trained with Keras and runs in plain JavaScript, a few milliseconds per container.
- **Rooms** use Supabase Realtime broadcast through a client of twenty lines. Whatever arrives is checked for its shape before it is used.
- **Scores cannot be made up.** The browser sends the list of actions and no score. An Edge Function plays the shift again with the same code and counts for itself. The table is closed to the browser by row level security.

## Running on a laptop without a gaming card

There are two graphics modes, Standard and Max HD. In both, the game times every picture on the graphics chip and draws it as large as the chip can manage, so the number of pictures a second stays up and the sharpness gives way. The control room in Max HD, full screen, on a laptop with nothing but Intel UHD Graphics:

| | Before | Now |
|---|---|---|
| Pictures a second | 10 to 12 | 36 to 38 |
| One picture, on the graphics chip | 85 ms | 17 ms |

What made the difference, largest first:

- **Flat values belong to the first corner of a triangle.** WebGL takes them from the last one, which Direct3D cannot do without an extra step for every triangle. One line with [`WEBGL_provoking_vertex`](https://registry.khronos.org/webgl/extensions/WEBGL_provoking_vertex/) gave back 15 of 33 ms.
- **Edges are smoothed in the finished picture** instead of with four samples a pixel, on chips that share their memory with the processor.
- **Shadows of what stands still are kept.** Houses, trees and stacks are drawn into the shadow map only when you have moved on; your truck, traffic and people have a small map of their own.
- **Distant vehicles are plain shapes** with a fifteenth of the corners, and the same silhouette.

Shift+F shows the numbers while you play.

## What is real and what is not

Real, as far as a game allows:

- Imports leave through a green or a red lane. The yellow lane was dropped in April 2022 ([DDTC](https://news.ddtc.co.id/berita/nasional/1804978/djbc-hapus-jalur-kuning-dalam-pengeluaran-barang-impor-ini-aturannya), now [PMK 190/2022](https://jdih.kemenkeu.go.id/download/9796f4b5-4e17-4a02-ba12-e9036c07761e/190~PMK.04~2022.pdf)).
- Export runs the other way: empty box, stuffing, export declaration (PEB), clearance (NPE), closing time. A box without a [verified weight](https://www.imo.org/en/ourwork/safety/pages/verification-of-the-gross-mass.aspx) does not board, in Indonesia under [PM 53/2018](https://justisio.com/regulation/indonesia/ol1owb9wq0cf9sdljsth0hmy). Thirteen papers, from the bill of lading to the proof of delivery, turn up in the order of the trade.
- A street turn, or triangulation, reuses an import box for an export load near by. It can [halve the kilometres](https://www.scl.gatech.edu/sites/default/files/downloads/scl-17-01_0.pdf) a box is pulled. Gate-in and gate-out are written down in an equipment interchange receipt (EIR), the paper that says in what state a box changed hands.
- Coconut charcoal always sails as dangerous goods: UN 1361, class 4.2. Since 1 January 2026 a passed heating test no longer exempts it ([Hapag-Lloyd](https://www.hapag-lloyd.com/en/services-information/news/2025/12/new-imdg-regulation--mandatory-dangerous-goods-declaration-for-c.html), [BIMCO](https://www.bimco.org/news-insights/bimco-news/2024/20241216-charcoal-shipment-in-packaged-form)). Paint is class 3, lithium batteries are class 9.
- Eight hours a day is the limit for a professional driver ([Law 22/2009, article 90](https://pasal.id/peraturan/uu/uu-no-22-tahun-2009/pasal-90)), so "coffee, and on you go" counts as a broken rule.
- A yard at Tanjung Priok should stay under 65% full ([PM 117/2015](https://peraturan.bpk.go.id/Download/270640/PM_117_Tahun_2015.pdf), since replaced; the port authority [still works with that figure](https://www.jpnn.com/news/ksop-priok-jict-perkuat-kinerja-pelayanan-pelabuhan)).
- Container scanners with AI support arrived at Tanjung Priok in December 2025 ([InfoPublik](https://infopublik.id/kategori/nasional-ekonomi-bisnis/951480/gunakan-teknologi-berbasis-ai-bea-cukai-perkuat-pengawasan-kepabeanan)). Reading cargo X-rays with neural networks is an [older research topic](https://arxiv.org/abs/1606.08078).
- Payload and volume of the vehicles follow Indonesian rate cards ([Deliveree](https://www.deliveree.com/id/en/ekspedisi/truck-types-capacities-dimensions-and-sizes/), [Logisly](https://logisly.com/blog/?p=15340)), and container numbers carry a correct ISO 6346 check digit.

Simplified: customs picks the lane in real life, not the terminal. Days are squeezed into hours; the real average dwelling time was [3.02 days in 2025](https://news.ddtc.co.id/berita/nasional/1816572/2025-dwelling-time-tercatat-rata-rata-302-hari). Money is in proportion to itself, not to real tariffs. Every company, shop and person is made up.

## Run it

```
npm start          # any static file server on site/ will do
npm install
npm test           # 103 tests: the shift, the tower, the model, the streets, containers, crashes, the places, the clock, the people, the rooms, the music, the scores
npm run places     # how far every landmark is from its real spot
npm run play       # plays the ten chapters, the five race tracks, fourteen trips, six days in the tower and every scene in between from start to end
npm run days       # what the control tower is worth: sixty mornings, seven ways to run them
npm run views      # twelve fixed views at five hours, next to the last set you kept
```

The tests need Node 22. They start a small Postgres inside the test process, so there is nothing to set up. `play` and `views` drive a real Chromium: run `npx playwright-core install chromium` once, or set `CHROME` to one you have. `play` presses the same buttons a person would and fails on a late delivery, a fine, a train or an error in the console. `views` is for the eye: after a change to the light or the map it takes the same pictures again and says which ones need a look.

![Six of the fixed views at five hours](docs/views.jpg)

To go online, create a Supabase project, run the file in `supabase/migrations`, deploy the function `score` (JWT check off, it takes the publishable key), and put the address and the publishable key into `site/js/net/config.js`. Without them the game runs offline: bots in the race, scores on the device. A full race room uses about 40 Realtime messages a second and the free plan allows [100](https://supabase.com/docs/guides/realtime/limits).

## Where things are

```
site/        the game: sim, ai, city, gfx, modes, net, ui
map/         from OpenStreetMap to site/js/city/data.js
art/         textures, skies, trees and people, packed for the browser
training/    data generator, training script, evaluation, model card
supabase/    table, functions, and the server that counts scores
tests/       node --test
harness/     the browser at the wheel: whole play-throughs and fixed views
```

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License; `map/osm.json` and `site/js/city/data.js` are derived from it and stay under the ODbL. Surfaces and skies from [ambientCG](https://ambientcg.com) and [Poly Haven](https://polyhaven.com), CC0. Trees grown with [ez-tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, MIT. People made from the system assets of [MakeHuman](https://static.makehumancommunity.org/), CC0; their movements are written for this game. [three.js](https://threejs.org), MIT. Typeface [Barlow](https://github.com/jpt/barlow), SIL Open Font License.

The code of this project is under the [MIT License](LICENSE).
