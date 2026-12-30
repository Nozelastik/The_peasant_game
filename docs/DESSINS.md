# Mes dessins

Dépose chaque image dans le bon dossier, avec le nom exact. Rien d'autre à changer : ton image remplace la mienne.

## Depuis GitHub, dans le navigateur

1. Ouvre le dossier, par exemple `public/assets/cards`, sur la branche `main`.
2. **Add file → Upload files**, glisse tes images, puis **Commit changes**.
3. Si Cloudflare est relié au dépôt, le site se met à jour tout seul. Recharge la page du jeu.

- Formats : `.png`, `.jpg`, `.webp` ou `.svg`. Les majuscules n'ont pas d'importance, le reste du nom oui.
- Vise moins de 500 Ko par image. Sans fond transparent, un `.jpg` est bien plus léger qu'un `.png`.
- Tu peux les ajouter une par une. Tant qu'un dessin manque, le jeu garde l'image actuelle.
- Pour revenir en arrière, supprime ton fichier. Ne touche pas au dossier `placeholder`.
- N'envoie rien pendant une partie : tout le monde serait déconnecté quelques secondes.
- Une image n'apparaît pas ? Dans Cloudflare, ouvre le journal du dernier déploiement et cherche `NOT USED` : il nomme les fichiers dont le nom n'est pas reconnu.

## Ressources : `public/assets/cards/`

L'objet seul, en `.png` à fond transparent, environ 800 px sur le plus grand côté, cadré serré. Le jeu ajoute la carte et le nom. Le même dessin sert sur la voile des bateaux marchands.

| Fichier | |
|---|---|
| `wood.png` | Bois |
| `brick.png` | Brique |
| `sheep.png` | Mouton |
| `wheat.png` | Blé |
| `ore.png` | Minerai |

## Cartes de développement : `public/assets/cards/`

Seulement l'image de la fenêtre du haut, 1000 × 724 px. Le jeu écrit le titre et le texte dessous.

| Fichier | Carte |
|---|---|
| `dev-knight` | **Knight**. He owns the bucket. The pig is on loan. |
| `dev-roadBuilding` | **Road Building**. Two roads, no wages, one flattened toe. |
| `dev-yearOfPlenty` | **Year of Plenty**. Take two resources before anyone counts. |
| `dev-monopoly` | **Monopoly**. Mine. Also yours. Especially yours. |
| `dev-victoryPoint` | **Victory Point**. The people have spoken. They chose a turnip. |

## Cartes Fortune : `public/assets/cards/`

Pareil : la fenêtre du haut, 1000 × 724 px. La fenêtre reste vide tant qu'il n'y a pas de dessin.

| Fichier | Texte de la carte |
|---|---|
| `fortune-ugly` | A peasant thinks you're ugly. Discard a card and go cry about it someplace else. |
| `fortune-sewers` | The neighborhood sewerage isn't working. People are pooping in the streets. They're not happy. As their master, give them all your in-hand resources to ease their anger. |
| `fortune-affair` | Your wife is having an affair with the robber. You could tell the robber's wife, but you'd rather blackmail him. Reveal this card to steal one resource from the player moving the robber. |
| `fortune-lord` | The lord next door owes you big time. He sends some cheap labor your way. You can use this card anytime to promote two settlements into cities for the price of one. |
| `fortune-taxes` | You've sent some of your knights to collect taxes on some neighbouring islands. They'll return with two free resources, but it's a long trip. You can only use this card in 3 turns. |
| `fortune-earthquake` | The mighty gods are making the earth shake and shiver. Your roads are no match against an earthquake. Lose one road. |
| `fortune-silos` | Some crazy peasant is on a rampage setting your town's silos on fire. Lose all your wheat. |
| `fortune-king` | The king is happy with your work on the island. He sends his regards, and some well deserved supplies. Take three resources of your choice from the bank. |
| `fortune-riot` | Lowlife peasants not happy with Macron's rule are setting the caravan stops on fire and vandalizing the city market. Discard three cards but take a brick (they threw it at you, might as well keep it). |
| `fortune-daughter` | Somehow, your daughter managed to marry a wealthy Prince. Pick 3 resources of your choice. |
| `fortune-panhandler` | You look so bad someone thought you were panhandling. He gave you 2 random resources. |
| `fortune-rocks` | Some peasants are throwing rocks at your castle because you're not “treating them right”. Now you have rocks. Draw two rocks. |
| `fortune-rinderpest` | The European Rinderpest is decimating cattle populations. Sheep pastures won't produce for the next 4 rolls of the dice. |
| `fortune-fire` | A rainy summer brought back St. Anthony's fire. All crops are contaminated. Wheat won't be produced for the next 4 turns. |
| `fortune-plague` | The plague is hitting your colonies. Lose one settlement. If you only have cities, degrade one to a settlement. |
| `fortune-elNino` | El Niño weather brought sunny skies all summer. Everyone draws one wheat and one sheep. |
| `fortune-sorcerer` | A sorcerer is doing some weird incantations in front of your house. Should you trust him? |
| `fortune-beach` | A beautiful day to go to the beach, isn't it? |
| `fortune-tipoff` | You got tipped off. You know where the robber lives. Go pay him a visit, then move him where you'd like. |
| `fortune-workers` | A new force of enslaved workers just arrived. Build one road for free. |
| `fortune-rats` | Rats. An infestation. Lose one random resource. |

## Personnages : `public/assets/players/`

Carré, 512 × 512 px, tête et épaules : l'image fait 32 à 50 px de large pendant la partie. Les vêtements portent la couleur du joueur.

| Fichier | |
|---|---|
| `red` | Rouge |
| `blue` | Bleu |
| `green` | Vert |
| `orange` | Orange |
| `white` | Blanc, à 5 ou 6 joueurs |
| `purple` | Violet, à 5 ou 6 joueurs |

Tuiles, pions, bateaux, dés, sons : voir [ARTWORK.md](ARTWORK.md).
