// The fortune deck. STAND-IN CARDS: replace them with the real ones.
//
// A card is drawn, shown to everyone and resolved at once. To add one, copy an entry:
//   name, text   printed on the card until you add art as assets/cards/fortune-<key>.png
//   copies       how many are in the deck (used cards are shuffled back in when it runs out)
//   play(g)      what happens. g offers:
//     g.me, g.others, g.everyone      player numbers
//     g.take(player, 'wheat', 2)      from the bank ('any' = random)
//     g.lose(player, 1)               random cards back to the bank
//     g.loseHalf(player)
//     g.give(from, to, 1)             random cards from one player to another
//     g.moveRobber()                  as if a 7 had been rolled, without discards
//     g.freeRoad(1)                   build roads for nothing (false if impossible)

export const FORTUNE = {
  turnip: { name: 'A Fine Turnip', text: 'Someone will want it. Take 1 random resource.', copies: 3, play: g => g.take(g.me, 'any', 1) },
  clerk: { name: 'A Drunken Clerk', text: 'He counted wrong, in your favour. Take 2 random resources.', copies: 2, play: g => g.take(g.me, 'any', 2) },
  harvest: { name: 'A Kind Harvest', text: 'Everyone takes 1 wheat. Nobody trusts it.', copies: 2, play: g => g.everyone.forEach(p => g.take(p, 'wheat', 1)) },
  rats: { name: 'Rats', text: 'Lose 1 random resource.', copies: 3, play: g => g.lose(g.me, 1) },
  tipoff: { name: 'A Tip-off', text: 'You know where the robber sleeps. Move him.', copies: 1, play: g => g.moveRobber() },
  crew: { name: 'A Lost Road Crew', text: 'Build 1 road for free. If you cannot, take 1 wood.', copies: 1, play: g => g.freeRoad(1) || g.take(g.me, 'wood', 1) },
};
