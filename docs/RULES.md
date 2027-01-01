# Modes and rules

**Peasant** is the beginner game: the first-game setup of the 2025 French rulebook. Land, harbours, two settlements and two roads per colour are fixed, and the starred settlement pays the starting resources. Colours are drawn at random every game, and so is who begins. There is no placement phase and no road amendment.

Two things differ from the rulebook, to make the colours more even:
- **Two pairs of numbers have changed places:** the 8 and the 11 at the top, the 6 and the 9 at the bottom left.
- **Red sits out** with two or three players. The rulebook leaves out white, which is our green.

**Knight** is the expert game: land, numbers and harbours are shuffled (a 6 and an 8 are never neighbours) and players place their own pieces.

Two more choices at setup, on top of either mode: with or without **The King's Revenge** (the expansion, below), and with or without **fortune cards**. Choosing the expansion switches fortune cards off, but you can switch them back on.

Both play to 12 VP with 2 to 6 players (13 with the expansion, which is for 2 to 4). Victory Point cards never show in anyone's VP count, including your own, until the game ends. They still count: reach 12 with them on your turn and you win.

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
| Fortune | **Any double: whoever rolled it draws one card**, after the hexes have paid and before rolling again. Nobody else draws, and cards cannot be bought. The third double draws nothing: it already costs everyone half their cards |
| The sheep | The winner names a sheep card, in 12 letters at most. She travels between hands in every later game, and only whoever holds her sees her name. With two or more named sheep in hand, point at the pile and they move apart. Online names are shared by everyone on your site; pass and play names stay on that device. The newest 19 are in play |

## Five or six players

Only when 5 or 6 people play. With 2 to 4 nothing changes. The source is the official French 5-6 extension (2025).

- **Island:** 30 hexes and 11 harbours. The Peasant map is the printed one, houses included, except that two pairs of numbers have changed places to make the colours more even: the 2 of the wheat in the second row and the 3 of the wheat in the sixth, and the 9 of the wood next to that one and the 8 of the ore in the last row. The Knight map is shuffled.
- **Players:** white and purple join. With 5, the houses of the missing colour stay on the board. They block the corners around them and earn nothing.
- **Cards:** 34 development cards (20 knights, 5 victory points, 3 of each other kind) and 24 of each resource.
- **Turns:** two people act in each. Player 1 rolls and plays as usual, trades included. Then player 2, the third to his left, may build, buy a card, play a card and trade with the bank or a harbour, but not with people. Then both markers move one seat to the left.
- **House rules** all apply except "2 and 12", which was meant for 4 players: the big map already has two 2s and two 12s.
- Fortune cards are optional as always. The turns they count are whole turns, both halves together.

## The King's Revenge

The knights and the attack of Cities & Knights, by its official rules except where noted. The numbers are in `REVENGE` in `public/js/engine/config.js`, the words in `RAID` in `public/js/flavour.js`.

### The attack

1. **The fleet.** Every throw includes a third die with a ship on 3 of its 6 sides. A ship moves the fleet one step. After 7 it lands, before any hex pays. The ship is ignored on the first 7 of the game, which does not count.
2. **Attack against defence.** The attack is the number of cities on the island. The defence is the ranks of all awake knights added up. A tie is a win for the island.
3. **The island holds.** The strongest defender gets a medal, 1 VP. If several are equal, each takes a development card instead.
4. **The island falls.** Whoever defended least loses a city of their choice: it becomes a settlement again. Equals lose together. Players without a city are skipped. If your five settlements are already out, the fallen city becomes a sixth, and you cannot build another until you are below five.
5. **Afterwards** every knight falls asleep and the fleet starts over.
6. **The robber waits.** Until the fleet has landed once, nobody can move the robber: no 7, no card, no knight. A 7 still halves hands of more than 7 cards. Set `robberWaits` to false to play without this.

### Knights

| | |
|---|---|
| Recruit | 1 sheep and 1 ore. Any free corner one of your roads reaches. The distance rule does not apply. He starts asleep, at rank 1 |
| Train | 1 sheep and 1 ore for one rank more, awake or asleep, once per knight per turn. He may be trained on the turn he was recruited. His rank is his strength |
| How many | Two of each rank per player, so a full rank has to make room first |
| Rank 3 | Only while you own two cities. The official rule asks for a Fortress, which is bought with commodities |
| Feed | 1 wheat, whatever his rank. He wakes up and counts for the defence at once |
| Act | One action per knight, after rolling, if he was fed on an earlier turn. It puts him to sleep. He can be fed again right away, but not act again that turn |

The three actions:

- **Move** along your own roads to a free corner, past your own pieces but never past anybody else's.
- **Push away** an opponent's knight of a lower rank at the end of such a walk. The owner moves him to a free corner along their own roads. He stays as awake as he was. With one free corner he goes there by himself, with none he leaves the board and can be recruited again.
- **Chase the robber** if he stands next to him: you move the robber and steal, and nobody discards. Several knights may each do so in one turn.

What a knight blocks, awake or asleep:

- Opponents cannot build a road onward from his corner. They still can from the other end, and roads already there stay.
- He cuts the Longest Road of anyone whose roads pass his corner. To get between two of their roads, one of yours must lead there.
- Nobody can settle on his corner. That includes you: move him first.

### What changes from the base game

| | Base | Expansion | Why |
|---|---|---|---|
| Points to win | 12 | 13 | You start one point higher, so there are still 10 to earn |
| Start | 2 settlements | 1 settlement, 1 city | Otherwise the first attack finds nothing to take. Knight mode: your second placement is the city. Peasant mode: fixed per colour, the most even combination |
| Largest Army | 2 VP | None | It rewarded Knight cards, which no longer build an army. Medals take its place |
| Knight card | Moves the robber | A free knight, already fed, or one free lesson | Moving the robber is now what knights on the board do |

Everything else is the same: costs, hand limit, extortion, suburbs, desert, amendment, doubles.

### Left out of Cities & Knights

Commodities, city improvements, metropolises, progress cards, city walls and the merchant.

## A Sailor's Tale

A game of its own for 3 or 4 players, after the French edition of Seafarers (2025). The four printed maps use the official rules only. In the New World, fortune cards and the house rules of the base game can each be switched on or off at setup. The King's Revenge does not mix with either. Its data is in `public/js/engine/scenarios.js`, its board questions in `sea.js`; the other games never run any of it.

| Map | VP | Start | Extra VP | Peasant | Knight |
|---|---|---|---|---|---|
| The New World | 13 | Anywhere | +2 | (always shuffled) | Land, numbers and robber drawn at random; players place the 10 harbours in turn |
| New Shores | 14 | Big island | +2 | As printed | Big island and small islands shuffled apart |
| The Four Islands | 13 | One or two islands | +2 | As printed | Shuffled per island |
| Into the Fog | 12 | Any land you can see | none | As printed, hidden tiles always shuffled | Shuffled per island |
| Through the Desert | 14 | South of the desert | +2 | As printed | Shuffled per region, deserts stay |

"Extra VP" goes to your first settlement on each island where you did not start, even if others got there first.

- **Ships** cost 1 wood and 1 sheep, 15 each. On the shore they show as a pier in the player's colour, on open water as a boat; the rules are the same. They lie on edges that touch the sea and start from your building or your ship. A road and a ship only join at your own building.
- **Moving:** once per turn, the last ship of an open line. Not one built this turn, not one next to the pirate.
- **7 or Knight:** move the robber or the pirate. The pirate stays at sea, robs a player with a ship on his hex, and stops ships from being built, moved in or moved away there.
- **Gold river:** 1 card of your choice per settlement, 2 per city.
- **Fog:** a ship or road that reaches a corner of a hidden tile turns it over. Land gets a number and pays one card.
- **Longest Road** counts roads and ships. The Road Building card gives two pieces, in any mix.

House rules in the New World:

- **Doubles, the first 7, 2 and 12 (four players), extortion:** as in the base game. Whoever pays an extortionist is spared by the robber and the pirate.
- **Road amendment:** roads only. Ships can be moved every turn anyway. Whoever started with two ships is skipped.
- **Suburbs:** off unless you switch it on. It leaves more room at home: in bot games about a fifth fewer islands got settled.
- **Desert:** not offered, there is no desert.
- **Fortune cards** come from doubles, so they need that rule. The affair works against whoever moved the robber or the pirate. If the plague takes a settlement on a new island, you keep the VP for discovering it.

Where the New World differs from the rulebook on purpose, to send people to sea a little more: a new island is worth 2 VP instead of 1, the game goes to 13 VP instead of 12, and the home island has 8 to 12 tiles. With one new island you still need 11 VP from elsewhere, as in the book. With bots, four players settle 1.3 islands per game instead of 0.6, in about as many rounds. Bots that sail whenever they can win 27% of the time, bots that stay at home 23%; with three players both win 33%.

Choices the rulebook leaves open, and what the game does:

- The book says to rearrange a New World you do not like. The game keeps drawing until there are 3 to 5 islands, the largest has 8 to 12 tiles, and at most one is a single tile.
- "Any" border hex for the pirate and "any" desert for the robber are drawn at random.
- In the New World the players place the harbours, one per corner as the book says, and one per hex of sea, which holds on every printed map too.
- The book's white is our green, as in the base game.

The book's scenarios 5 to 8 (The Forgotten Tribe, Cloth for Catan, The Pirate Islands, The Wonders of Catan) are not in the game yet.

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
