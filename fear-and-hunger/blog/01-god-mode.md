# Cheating at Fear & Hunger so I can actually explore it

Fear & Hunger kills you a lot. I wanted to poke around the dungeon without losing a leg every five minutes, so I wrote a small plugin. It's offline and single player, so the only game I'm spoiling is my own.

## First, what is this game made of?

The install folder has a `www` directory, `nw.dll` and a `package.json`. That means RPG Maker MV. The game logic is plain JavaScript, and the items, events and variables are JSON files.

So there was no need for Cheat Engine or memory scanning. We could read how the game works and add our own file to it.

## Adding a plugin

MV loads whatever is listed in `js/plugins.js`. We put our file in `js/plugins/` and added one entry at the end of that list, after backing up the original.

Loading last matters, because we can wrap functions the game already has. The pattern is the same every time:

```js
var _gainHp = Game_Actor.prototype.gainHp;          // keep the original
Game_Actor.prototype.gainHp = function (value) {    // replace it
    if (S.god && value < 0) return;                 // swallow damage
    _gainHp.call(this, value);                      // otherwise, business as usual
};
```

## Health isn't enough

With damage blocked, I went back in. A few fights later my health bar was full and I was missing an arm.

![The game telling me my Knight lost her left arm](../screenshots/lost_arm_blurred.png)

In a fight, a lost arm or leg isn't damage. It arrives as a "state", like poison or bleeding. `States.json` lists them with ID numbers: 3 is arm cut, 14 is leg cut, 31 is headless.

So the plugin got a second switch, the injury guard, which refuses those states:

```js
var _addState = Game_Actor.prototype.addState;
Game_Actor.prototype.addState = function (stateId) {
    if (S.god && stateId === KNOCKOUT) return;
    if (S.injury && injuryStates.indexOf(stateId) >= 0) return;
    _addState.call(this, stateId);
};
```

That covers fights. On the map the game sometimes skips the state and sets one of its own flags directly, `knight_arm1` for example. Some traps do that, and so does losing certain fights. The guard doesn't see those, and it can't give back a limb that's already gone.

Knockout is a state too. The game's events apply it directly in 190 places, with no damage involved, so god mode refuses that one itself.

## Hunger was the weird one

![The game's status screen, with Hunger, Body and Mind](../screenshots/status_hunger_body_mind.png)

I expected a "hunger" stat. Reading the events, the game appears to use the character's EXP for it. So the hunger lock just refuses to let EXP go down:

```js
if (S.hunger && exp < this.currentExp()) return;
```

Fear lives in MP, which the game calls Mind. Our first guess was that it goes up as you get scared, so the first fear lock refused increases. That was backwards. The game's darkness event takes Mind away, 1 point at a time, and the warnings start when you're down to 50. So the lock refuses decreases:

```js
if (S.fear && mp < this.mp) mp = this.mp;
```

Drink still brings Mind back with the lock on, and a spell cast in a fight still costs it. Spells the game charges for on the map, like Necromancy on a corpse, come out free. That cost arrives the same way the darkness does, and the lock can't tell them apart.

We checked both locks by playing the game's own events: a hunger tick, a small meal, a tick of darkness and an enemy's Pure fear attack. That's `locks-check.js` in the `testbench` folder, which post 5 explains. The plugin also has a live inspector showing Body (HP), Mind (MP), Hunger and states, so you can watch the numbers yourself.

## A menu, because hotkeys are easy to forget

The game runs in a browser engine, so the menu is just HTML drawn over the top. One catch: the game listens to the whole page, so turning the mouse wheel over the panel would scroll the game's own lists as well. We stop those events at the panel.

```js
node.addEventListener(type, function (e) { e.stopPropagation(); });
```

## What I took from it

Most of the work was reading, not writing. Once you know where a game keeps a number, changing it is a few lines.

Back up your files first, and keep this to offline games.
