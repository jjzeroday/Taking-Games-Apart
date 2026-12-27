# Taking Fear & Hunger apart: start here

Fear & Hunger is a hard game that explains almost nothing. I wanted to explore it anyway. So we wrote a plugin that cheats, and then kept reading the game's files to answer the questions it won't. That became thirteen posts.

This page is the short tour: fifteen screenshots from my own runs, each with the post behind it.

## A character

![The name screen, with the Knight picked](../screenshots/character_selection_name.png)

Four to choose from. I took the Knight. [Post 7](07-strongest-character.md) measures all four against the same guard, and she is the hardest to hurt.

## A mode

![The mode menu, with the fourth line greyed out](../screenshots/difficulty_selection.png)

The fourth line can't be picked. What unlocks it is the name you typed one screen earlier. [Post 8](08-the-locked-mode.md) has the three names that work.

## A past

![The Knight's first question](../screenshots/intro_choices.png)

Then come the questions. This one doesn't teach the Knight anything. She starts with both skills, and the answer takes one away. [Post 6](06-starting-choices.md) lists what every answer gives you.

## A coin

![The game asking for heads or tails](../screenshots/heads_or_tails.png)

The game rolls the coin before it asks you, and that gap is how the plugin wins every flip. That's [post 2](02-coin-flips.md).

## A wall

![My Knight standing inside a wall, next to the gate](../screenshots/noclip_in_wall.png)

That's no-clip. [Post 3](03-walking-through-walls.md) covers its side effects, and how the first version ended up inside a save file.

## A fight

![A guard, cleaver in hand](../screenshots/first_fight_butcher_blurred.png)

Every attack is two rolls: your aim, then the enemy's dodge. [Post 4](04-always-hit.md) fixes both. We checked that without opening the game, and [post 5](05-testing-outside-the-game.md) shows how to build the test yourself.

## An arm

![The game saying my Knight lost her left arm](../screenshots/lost_arm_blurred.png)

Blocking damage doesn't stop this, so the plugin needed a second switch. [Post 1](01-god-mode.md) is where the plugin starts, and it explains why.

## A nail

![Stepping on a rusty nail](../screenshots/rusty_nail.png)

One step on this gives you bleeding and an infected leg.

![The status screen: four state icons, with no number beside any of them](../screenshots/lost_arm_status.png)

The status screen shows an icon for each and no number. [Post 9](09-how-bad-is-it.md) has the numbers. Bleeding and poison stop at 1 Body. The leg is on a hidden counter, and it kills at 7.

## A saw

![The Bonesaw in my bag](../screenshots/rusy_bonesaw.png)

The game's own cure. It removes the infection by removing the leg, and it leaves you bleeding.

## The numbers

![The plugin's inspector panel, with the infected leg at 5 of 7](../screenshots/inspector_new.png)

The plugin has a panel that puts it all in one place: Body, Mind, Hunger, every state, and the one number the game hides, how far the infection has got. Here it's at 5 of 7.

## The dark

![A whole room lit, with a guard standing up the corridor on the right](../screenshots/fearless.png)

The dark is one black sheet laid over a lit room, and F11 takes it away. [Post 10](10-fearless-and-sated.md) explains it, and why the dark still costs Mind with the lights on.

## The map

![The map open beside my Knight, showing the floor of a whole level with a square for every fight, way out and item](../screenshots/map_view.png)

A level is a grid of tiles and a list of events, and the game holds both in memory while I stand on it. Tab draws them: the floor, the ways out, the fights and the finds. [Post 11](11-drawing-the-map.md) builds the map, and explains why the first try was missing a door.

## A name

![After a won fight, the message box reads "2 was victorious!"](../screenshots/2_was_victorious.png)

I typed `\v[121]` as my name, and after a fight the game printed a 2 where the name goes. No plugin does that. A second name, six letters long, stops the game with an error. [Post 12](12-can-a-name-break-it.md) follows a typed name through the game's code, to see how much a player can break with the keyboard alone.

## A save

![A message box at the bottom of a black screen reads "Code in the save file made this line. 6 x 7 = 42"](../screenshots/save_code.png)

A save file holds more than my place and my items. It holds the steps of whatever event was running, and the game carries on from them. We added one step to a copy of my own save, and the game ran it. [Post 13](13-can-a-save-run-code.md) explains why, and has a script that checks a save before you load it.

## Where to start

- For the cheats: posts 1 to 4, in order, then posts 10 and 11. Post 1 has the setup, and what to back up first.
- To test things without playing: post 5.
- For answers about the game: posts 6 to 9. Their scripts run on the setup from post 5.
- To see what the keyboard alone can do: post 12.
- Before you load a save from someone else: post 13.
