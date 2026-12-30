# Crawlers Lab

Insect jewellery you can turn around in a browser, change the gold and stones on, and rebuild to fit your wrist.

**[Open it here](https://claude.ai/artifact/7fM4jRift2V88whwpAPbKi)**

![The bracelet rebuilding itself for different wrists](docs/images/bracelet.webp)

## Built for your wrist

Move one slider and the centipede bracelet is made again from scratch: the number of links, the exact link length, hinges, legs, claws and stones. No model file is loaded.

![Bracelet and controls](docs/images/build.jpg)

## Checked before anyone pours gold

A separate program opens the finished file and measures seven things a jeweller would ask about. Break the bracelet on purpose and see which check catches it.

| Links collide | Loose stone |
| --- | --- |
| ![Links collide](docs/images/break-collide.jpg) | ![Loose stone](docs/images/break-stone.jpg) |

## The collection

| | |
| --- | --- |
| ![Beetle pendant](docs/images/beetle.jpg) | ![Dragonfly brooch](docs/images/dragonfly.jpg) |
| ![Spider ring](docs/images/spider.jpg) | ![Mantis bangle](docs/images/mantis.jpg) |
| ![Ant ring](docs/images/ant.jpg) | ![Centipede bracelet](docs/images/centipede.jpg) |

Every piece can be recoloured, pulled apart and seen as a mesh. All six together are 2.8 MB, so they open fast on a phone.

<p>
<img src="docs/images/phone-build.jpg" width="240" alt="Building on a phone">
<img src="docs/images/phone-break.jpg" width="240" alt="Checks on a phone">
<img src="docs/images/phone-dragonfly.jpg" width="240" alt="Dragonfly on a phone">
</p>

---

# For developers

**Problem.** A chain of stiff links has to close around an oval wrist of any size. Every link should come from one mould, the hinges must turn without scraping, and every stone has to be held.

**Solution.** `layout.js` picks a whole number of links, steps around the oval one link at a time, and adjusts the link length until the last step lands on the first. The rest is geometry made in three.js.

**Check.** A Python program opens the exported GLB, knows nothing about the generator, and measures it. It is tested on eight good bracelets and eight that were broken on purpose.

## Run it

```bash
npm install
pip install -r requirements.txt

npm start            # http://localhost:8000
npm run build        # exports good, extreme and broken bracelets to build/
npm run check        # tests the checker on all of them, about two minutes
python3 checks/run.py build/good_170.glb    # readable report for one file
```

## Where things are

| File | What it does |
| --- | --- |
| `src/bracelet/params.js` | Every number that shapes the bracelet |
| `src/bracelet/layout.js` | Closes the chain around the wrist |
| `src/bracelet/geometry.js` | Small modelling toolkit: loft, tube, lathe, shell, brilliant cut |
| `src/bracelet/link.js` | Head, link and tail, each with its hinge at the origin |
| `src/bracelet/faults.js` | Eight ways to break it |
| `src/gem.js` | Stone shader that follows light from facet to facet |
| `checks/checks.py` | The seven checks |
| `checks/test_checks.py` | Tests for the checker |
| `tools/shrink.mjs` | Makes the modelled pieces small enough for a phone |

## The checks

| Check | How it is measured | Broken file that proves it |
| --- | --- | --- |
| size | Inner space in 360 directions against the wrist that was ordered | wrong units |
| closed | No open edges | missing faces |
| normals | Signed volume of every separate solid | inside out link |
| hinges | Section through each hinge, pin centre against ring centre | link off its pin |
| clearance | Distance to the neighbour at four hinge angles | link turned too far |
| stones | Count, no metal through a stone, and a lift test | lost stone, loose stone |
| thickness | Rays through the metal from points on the surface | legs too thin |

## Limits

- Parts of one link overlap instead of being joined into a single solid. They would be united before casting.
- The hinge and wall sizes are sensible starting values. No bracelet has been cast from this yet.
- The size check allows 4 mm around the wrist.

## Credits

Concept, direction and renders of the Crawlers collection: Ansh Bhatia, [Behance](https://www.behance.net/anshbhatia999), Instagram [@daamnagency](https://www.instagram.com/daamnagency/). The code and the six models in `models/` were made with Claude. A personal concept, not affiliated with any fashion house. three.js is under the MIT licence, everything else is all rights reserved.
