# Little Corner Tracker

A planner for the mobile game **Little Corner Tea House** (LCTH).

**Open it here: https://lucastyph.github.io/lcth-tracker/**

Unofficial fan tool. It is not affiliated with the game's developers. Everything you enter stays in your browser.

## What it does

- **Shelves**: set your refrigerators, cupboards, cups and kettles, drag ingredients into the slots you want, and see every drink customers can order with its cost, selling price and profit. It warns you about drinks too big for your cups, counts the drinks you can make without changing shelves, and suggests which ingredient to add next.
- **Shopping List**: pick drinks and get the ingredients they need. "Go to Shelves" places them for you.
- **Drinks**: all 586 drinks in the spreadsheet, with recipes, prices per customer mood, and a place to add prices you have seen.
- **Ingredients**: standard costs, your own costs, your stock, and where each ingredient can go.
- **Penguin Store**: countdown to the midday and midnight resets (Korea time), the 24-hour Free tab timer, and a purchase log.
- **Garden & Drying**: set your pots and soil to get the cost of each tea, and log drying and roasting (or paste it from a sheet) to get average yields and the likely chance of doubling or tripling.
- **Customers**: see who is known to order which drink, and read the written orders for Water, Ice, Espresso and Milk.

Rules the tracker had to guess are listed in [docs/open-questions.md](docs/open-questions.md).

## Run it locally

It is a static site with no build step and no dependencies. You need Node 22 or newer.

```sh
npm start    # http://localhost:4173
npm test
```

## Update the game data

The app reads `data/lcth.json`, which is generated from the spreadsheet. The spreadsheet itself is not in this repository because it names its contributors. Put it in the project folder and run:

```sh
pip install openpyxl
python scripts/build_data.py "LCTH recipes.xlsx"
npm test
```

The script prints anything it could not match. Corrections to the sheet are listed at the top of `scripts/build_data.py`.

Every push to `main` runs the tests, then publishes to GitHub Pages.

## Credits

Game data comes from the LCTH community spreadsheet and the players who filled it in. Little Corner Tea House belongs to its developers.
