# Modes and rules

**Peasant** is the beginner game: the first-game setup of the 2025 French rulebook. Land, numbers, harbours, two settlements and two roads per colour are fixed, and the starred settlement pays the starting resources. Colours are drawn at random every game, and so is who begins. Green takes the rulebook's white positions, so with three players green sits out; with two, two of the other three colours are drawn. There is no placement phase and no road amendment.

**Knight** is the expert game: land, numbers and harbours are shuffled (a 6 and an 8 are never neighbours) and players place their own pieces.

Both play to 12 VP with 2 to 4 players. Victory Point cards never show in anyone's VP count, including your own, until the game ends. They still count: reach 12 with them on your turn and you win.

## House rules

Each can be switched off in the `HOUSE` list of `public/js/engine/config.js`.

| Rule | How it works here |
|---|---|
| Doubles | A double produces, then you must roll again. The third double in one turn pays nothing: everyone with 2 or more cards discards half, rounded down |
| Friendly robber | The first 7 of the whole game does nothing. Roll again |
| 2 and 12 | With 4 players, a 2 or a 12 pays both hexes. Their tokens read 2/12 |
| Road amendment | Knight mode only. After placement each player may move one road, or skip |
| Extortion | Before moving the robber, demand one named card. If they pay, he cannot go on their land this time. One demand per player per robber move. **Once you have made a demand, paid or not, the desert is closed to you for that move** |
| Picking a card | Victims' hands are laid out face down in a freshly shuffled row. You point at one |
| Desert | Send the robber there and take one resource of your choice **instead of** stealing |
| Suburbs | You may settle right next to your own city. If the suburb becomes a city, the linked cities can no longer have suburbs and follow the normal distance rule |
| Fortune | 1 wheat or 1 wood, **at most two per turn** |
| The sheep | The winner names a sheep card. She travels between hands in every later game, and only whoever holds her sees her name. Online names are shared by everyone on your site; pass and play names stay on that device. The newest 19 are in play |

## Fortune cards

56 cards in `public/js/engine/fortune.js`. Used cards are shuffled back in when the pile runs out.

| Key | Copies | Effect |
|---|---|---|
| `ugly` | 5 | Discard 1 of your choice |
| `sewers` | 3 | Lose your whole hand to the bank |
| `affair` | 3 | **Kept.** After somebody else moves the robber, and until the next player rolls, take a card from them |
| `lord` | 2 | **Kept.** On your turn, before or after rolling: pay for one city, promote two settlements. You need two settlements and two unbuilt cities |
| `taxes` | 3 | **Kept.** From your third turn after drawing it, before or after rolling: take any 2 |
| `earthquake` | 2 | Lose one of your roads, your choice |
| `silos` | 2 | Lose all your wheat |
| `king` | 5 | Take any 3 |
| `riot` | 2 | Discard 3 (or all you have), take 1 brick |
| `daughter` | 3 | Take any 3 |
| `panhandler` | 3 | Take 2 random |
| `rocks` | 2 | Take 2 ore |
| `rinderpest` | 1 | No sheep for anyone for the next 4 rolls |
| `fire` | 1 | No wheat for anyone during the next 4 players' turns, however many times they roll |
| `plague` | 1 | Lose a settlement, or downgrade a city if you only have cities. Your very last settlement is spared |
| `elNino` | 1 | Everyone takes 1 wheat and 1 sheep |
| `sorcerer` | 5 | No: nothing. Yes: 2 in 3 discard 1; 1 in 3 discard 1, then take any 3 |
| `beach` | 3 | No: nothing. Yes: 2 in 3 take 1 sheep; 1 in 3 lose 2 random cards |
| `tipoff` | 3 | Move the robber (extortion, desert and stealing as usual).|
| `workers` | 3 | Build 1 road for free |
| `rats` | 3 | Lose 1 random card |
