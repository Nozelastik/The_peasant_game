// The fortune deck. Each card is its text, how many copies there are, and what it does.
//
// `does` is a list of steps, carried out in order:
//   ['discard', n]            the player chooses n cards to lose (or all, if they hold fewer)
//   ['pick', n]               the player takes any n resources from the bank
//   ['gain', 'ore', n]        from the bank
//   ['gainRandom', n]         random cards from the bank
//   ['everyone', 'wheat', n]  every player gains from the bank
//   ['loseRandom', n]         random cards
//   ['loseAll'] / ['loseAll', 'wheat']
//   ['loseRoad']              the player chooses one of their roads
//   ['loseTown']              the player chooses a settlement, or if they only have cities, a city to downgrade
//   ['noProduction', 'sheep', n, 'rolls']   for the next n rolls, or n players' turns with 'turns'
//   ['robber'] / ['freeRoad', n] 
//   ['choice']                yes or no, see CHOICES below
//   ['promote', n]            the player turns n settlements into cities
// `keep: true` means the card goes to the player's hand instead of happening at once. They use it
// on their own turn, before or after rolling. `wait: n` = not before their n-th turn after drawing it.
// `cost: 'city'` = using it costs one city. (The affair is special: see `blackmail` in rules.js.)
//
// Artwork goes in the window at the top of the card: assets/cards/fortune-<key>.png

export const FORTUNE = {
  ugly: { copies: 5, text: "A peasant thinks you're ugly. Discard a card and go cry about it someplace else.", does: [['discard', 1]] },
  sewers: { copies: 3, text: "The neighborhood sewerage isn't working. People are pooping in the streets. They're not happy. As their master, give them all your in-hand resources to ease their anger.", does: [['loseAll']] },
  affair: { copies: 3, keep: true, name: 'The affair', text: "Your wife is having an affair with the robber. You could tell the robber's wife, but you'd rather blackmail him. Reveal this card to steal one resource from the player moving the robber." },
  lord: { copies: 2, keep: true, name: 'Cheap labor', cost: 'city', text: 'The lord next door owes you big time. He sends some cheap labor your way. You can use this card anytime to promote two settlements into cities for the price of one.', does: [['promote', 2]] },
  taxes: { copies: 3, keep: true, name: 'Island taxes', wait: 3, text: "You've sent some of your knights to collect taxes on some neighbouring islands. They'll return with two free resources, but it's a long trip. You can only use this card in 3 turns.", does: [['pick', 2]] },
  earthquake: { copies: 2, text: 'The mighty gods are making the earth shake and shiver. Your roads are no match against an earthquake. Lose one road.', does: [['loseRoad']] },
  silos: { copies: 2, text: "Some crazy peasant is on a rampage setting your town's silos on fire. Lose all your wheat.", does: [['loseAll', 'wheat']] },
  king: { copies: 5, text: 'The king is happy with your work on the island. He sends his regards, and some well deserved supplies. Take three resources of your choice from the bank.', does: [['pick', 3]] },
  riot: { copies: 2, text: "Lowlife peasants not happy with Macron's rule are setting the caravan stops on fire and vandalizing the city market. Discard three cards but take a brick (they threw it at you, might as well keep it).", does: [['discard', 3], ['gain', 'brick', 1]] },
  daughter: { copies: 3, text: 'Somehow, your daughter managed to marry a wealthy Prince. Pick 3 resources of your choice.', does: [['pick', 3]] },
  panhandler: { copies: 3, text: 'You look so bad someone thought you were panhandling. He gave you 2 random resources.', does: [['gainRandom', 2]] },
  rocks: { copies: 2, text: "Some peasants are throwing rocks at your castle because you're not \u201ctreating them right\u201d. Now you have rocks. Draw two rocks.", does: [['gain', 'ore', 2]] },
  rinderpest: { copies: 1, name: 'Rinderpest', text: "The European Rinderpest is decimating cattle populations. Sheep pastures won't produce for the next 4 rolls of the dice.", does: [['noProduction', 'sheep', 4, 'rolls']] },
  fire: { copies: 1, name: "St. Anthony's fire", text: "A rainy summer brought back St. Anthony's fire. All crops are contaminated. Wheat won't be produced for the next 4 turns.", does: [['noProduction', 'wheat', 4, 'turns']] },
  plague: { copies: 1, text: 'The plague is hitting your colonies. Lose one settlement. If you only have cities, degrade one to a settlement.', does: [['loseTown']] },
  elNino: { copies: 1, text: 'El Ni\u00f1o weather brought sunny skies all summer. Everyone draws one wheat and one sheep.', does: [['everyone', 'wheat', 1], ['everyone', 'sheep', 1]] },
  sorcerer: { copies: 5, text: 'A sorcerer is doing some weird incantations in front of your house. Should you trust him?', does: [['choice']] },
  beach: { copies: 3, text: "A beautiful day to go to the beach, isn't it?", does: [['choice']] },
  tipoff: { copies: 3, text: "You got tipped off. You know where the robber lives. Go pay him a visit, then move him where you'd like.", does: [['robber']] },
  workers: { copies: 3, text: 'A new force of enslaved workers just arrived. Build one road for free.', does: [['freeRoad', 1]] },
  rats: { copies: 3, text: 'Rats. An infestation. Lose one random resource.', does: [['loseRandom', 1]] },
};
// Yes or no cards. "No" does nothing. "Yes" goes well with a chance of `goodChance`.
// `why` is the big line the player reads, `what` the small one under it.
export const CHOICES = {
  sorcerer: {
    goodChance: 1 / 3,
    good: { why: 'Good call. Turns out he was praying for your comeback.', what: 'Discard one card, then pick three of your choice.', does: [['discard', 1], ['pick', 3]] },
    bad: { why: 'It was a bad spell.', what: 'Discard a card.', does: [['discard', 1]] },
  },
  beach: {
    goodChance: 2 / 3,
    good: { why: 'Indeed! And you found a stray sheep there.', what: 'Bring it home with you.', does: [['gain', 'sheep', 1]] },
    bad: { why: 'Such a beautiful day that you left without locking your door.', what: 'Lose two random resources.', does: [['loseRandom', 2]] },
  },
};
