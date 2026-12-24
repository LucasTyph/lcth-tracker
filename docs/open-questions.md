# Open questions about the data

The tracker is built from the community spreadsheet. Where the sheet was silent or contradicted itself, the tracker makes a guess. These are the guesses worth checking in the game.

## Shelves and cups

- **What fills a cup.** Hot Water and Ice are assumed to count as ingredients, so Black Tea (leaf and water) fits in a small cup and an iced one needs a medium cup.
- **Where cups go.** Cups and kettles are assumed to fit in cupboards and refrigerators alike.
- **How many kettles.** The sheet lists four (gray, blue, brown, porcelain). The tracker allows six, one for each possible shelf.
- **Ice.** It is assumed to be within reach from every shelf, so it never counts as a change of shelf.
- **Refrigerator-only season ingredients.** The older season ingredients (Meow Milk Foam up to Ancient Wisdom, plus Grape Juice, Molten Choco and Snowflake) are all marked refrigerator only, which looks like a default nobody checked. Change any of them under Ingredients, "Goes in".
- **Duplicates.** An ingredient is assumed to take exactly one slot, however many you own.

## Costs

- **Price and cost per use.** Shop ingredients have both, for example Lemon at 280 and 2.8. The tracker treats the first as a one-time price to stock the ingredient and only counts the cost per use.
- **Garden costs.** They are the seed price divided by the teas each pot gives, then by your average drying or roasting result. Without a drying log the tracker shows the most a leaf can cost (≤), because drying and roasting never lose leaves. Vitamins and roaster repairs are ignored.
- **Magnolia seed.** Fresh Magnolia is marked as grown in the garden, but no Magnolia seed is listed.

## Selling prices

- **Mood.** Most drinks only have the "very happy" price. The other moods use the ratios seen on the few complete drinks: 1.1 very happy, 1.0 happy, 0.9 gloomy, 0.6 broken heart, 0.55 wrong order. These are shown with ≈.
- **Rounding.** Some recorded "happy" prices are a little lower than the ratio predicts. Iced Fresh Leaf Tea is 5.50 where 5.70 was expected.
- **Missing prices.** 377 of 586 drinks have no price, including every season drink. Add the ones you see by opening the drink.
- **Odd prices.** Iced Tea (8.69) sells for less than its hot version, Sweet Black Tea (10.45). Water's gloomy price is also lower than the pattern. Universal Tea is listed at 0, which the tracker treats as unknown.

## Recipes

- **Iced Black Tea.** The sheet lists Black Tea Leaf, Ice and Milk, which is Iced Milk Tea. The tracker uses Black Tea Leaf, Hot Water and Ice, which also matches its price.
- **Flower Tea.** Fairy Garden needs one, but the sheet never says which flowers count. The tracker accepts Hibiscus, Blue Mallow, Chamomile, Rose, Lavender, Bergamot Blossom, Jasmine, Azalea, Marigold, Pansy, roasted Magnolia and roasted Camellia.
- **Fruit.** Fruity Shaved Ice takes any fruit that is not dried and not from a season. Dried fruit might work too.
- **Mint-Mint Tea.** It needs two different mints. Several order hints say so.
- **Mixed teas.** Hodgepodge, Mishmash and What The Heck Tea accept any ingredients that are not already a recipe. The tracker only checks that you have enough different ingredients.
- **Honey or sweetener.** Citrus Soda and Grape Soda are marked with a question mark in the sheet.
- **Camping in the Forest.** Recipes say "Mushroom", read here as Natural Mushroom. Magic Sauce is in recipes but not in the ingredient list, and so is Strawberry Syrup from Haunted Castle. Both are assumed to need a refrigerator.
- **Unknown recipes.** 65 drinks from 13 seasons have no recipe, and two Music Fest drinks have only one ingredient filled in. Their season is guessed from the order of the sheet and marked with a question mark.

## Garden, drying and roasting

- **Yield data.** The separate sheet with drying results was not available, so no averages are built in. Paste it under Garden & Drying to analyse it.
- **How extra leaves are rolled.** The double and triple chances assume every leaf is rolled on its own. If the game rolls once per batch, or per three leaves, the average is still right but the chances are not.
- **Pots.** One, two or three teas per seed for a small, medium or large pot, plus one with Bonus Soil, is assumed to hold for every plant. Other soils are not modelled.
- **Added steps.** Magnolia, Sunflower, Barley, Cherry Blossoms, Mushroom and Grandma's Tea Leaf are not in the Processing tab. Their steps come from the ingredient names.

## Customers

- **Who orders what.** The records show that a customer has asked for a drink, not how often. A missing name may only mean nobody wrote it down.
- **Which drinks get ordered.** The chances probably depend on what is on your shelves, but nobody has measured them. Averages treat every drink on your menu as equally likely.
