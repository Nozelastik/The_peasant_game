# Modes and house rules

**Peasant** uses the fixed map from the brief. **Knight** is the expert mode: land, numbers and harbours are shuffled every game (a 6 and an 8 are never neighbours). Both play to 12 VP with 2 to 4 players and share the house rules below.

Every house rule can be switched off in the `HOUSE` list of `public/js/engine/config.js`.

| Rule | How it works here |
|---|---|
| Doubles | A double produces, then you must roll again. The third double in one turn pays nothing: everyone with 2 or more cards discards half, rounded down, choosing which. Then the turn goes on |
| Friendly robber | The first 7 of the whole game does nothing. Roll again |
| 2 and 12 | With 4 players at the table, a 2 or a 12 pays both the 2 hex and the 12 hex. Their tokens read 2/12 |
| Road amendment | After placement, in turn order, each player may move one of their two roads to any free edge that still touches their own settlement or road |
| Extortion | Before moving the robber (7, Knight or fortune), demand one named card from a player. If they pay, the robber cannot go on any hex they live on this time. One open demand at a time, one per player per robber move. The game enforces the promise |
| Picking a card | Victims' hands are laid out face down in a freshly shuffled row. You point at one |
| Desert | Send the robber to the desert and take one resource of your choice from the bank **instead of** stealing |
| Suburbs | You may settle right next to your own cities, even between two. Never next to your own settlements or anyone else's buildings. A road must still lead there. A suburb can become a city |
| Fortune | 1 wheat or 1 wood, during your turn, as often as you like. Shown to everyone and resolved at once. Used cards are shuffled back in when the deck runs out |

## Fortune cards

The six in the game are **stand-ins**. The real ones go in `public/js/engine/fortune.js`; the top of that file explains how. For each card we need a name, the text, how many copies, and exactly what happens.
