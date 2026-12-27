# Walking through walls in Fear & Hunger

Fear & Hunger has ten doors that tell you they're locked from the other side.

![My Knight at a barred door, with the game saying it is locked from the other side](../screenshots/locked_door.png)

Five of them let you try to force it, which is a fight against iron bars with 800 health. I'd rather walk through, so the plugin from post 1 has a no-clip switch. Press Insert and walls stop mattering.

![My Knight standing inside a wall, next to the gate](../screenshots/noclip_in_wall.png)

The first version was one line. This post is about what else that line changed, and why we replaced it.

## The game already has the switch

Every character on the map has a flag called "through", the player included. The game uses it all the time: about a quarter of its event pages have it ticked.

Every step anyone takes is decided by one function. Trimmed down:

```js
Game_CharacterBase.prototype.canPass = function(x, y, d) {
    if (!$gameMap.isValid(x2, y2)) return false;                  // off the map
    if (this.isThrough() || this.isDebugThrough()) return true;   // through: stop checking
    if (!this.isMapPassable(x, y, d)) return false;               // walls
    if (this.isCollidedWithCharacters(x2, y2)) return false;      // other characters
    return true;
};
```

With the flag on, the wall check never runs. (`isDebugThrough` is the developer's version: hold Ctrl while testing a game in the editor.)

So the first version of no-clip was this:

```js
$gamePlayer.setThrough(true);
```

## What still stops you

The edge of the map. That check comes first, so there's no walking off into nothing.

Anything you step on still fires too. Floor exits, and everything else that triggers when you stand on it, run when you finish a step on their tile. That code never looks at the flag.

## The door is a character

Look at the last check in `canPass`. Through skips other characters, not only walls.

That's what gets you past the door. To the game it's a character standing in the doorway. Press the action button and it asks one thing. Cut down to the lines that matter:

```text
111 [6,-1,2]                                    IF the player is facing down
  401 ["You unlocked the door."]
411                                             ELSE
  401 ["The door is locked from the other side."]
```

So "the other side" is only the way you're facing. Walk through, turn no-clip off, turn round and press the button, and the game unlocks it for you. With no-clip still on you can't turn round. You walk back onto the door instead.

## It skips enemies too

Enemies are characters as well. Most fights start with an enemy walking into you. Of the 2,338 map event pages that start a battle, 1,669 work that way. The enemy's step is blocked by you, and the blocked step is what starts the fight. With through on you block nothing, so the enemy walks straight through you.

It works the other way round too. Some exits trigger when you bump into them. Now you don't bump. You walk through the exit without using it. Face it and press the action button instead.

One odd exception: stand inside a wall and an enemy can catch you again. Its step is blocked by the wall, and the game then checks who is standing on that tile.

## The catch: it got saved

That flag belongs to the game, not to the plugin. It lives on the player, and a save file stores the whole player. Save with no-clip on, and the save has it on.

Load that save later and you walk through walls while the menu says no-clip is off. Removing the plugin wouldn't fix the save either.

The game also kept undoing it. Loading a save swaps in a different player object, and in the Caverns the game switches the flag on for three steps, then off again. The first version had to set it again every frame.

## The fix: change the answer, not the flag

The game never reads the flag directly. It always asks `isThrough()`. So we wrap that, the same way god mode wraps damage:

```js
var _isThrough = Game_Player.prototype.isThrough;
Game_Player.prototype.isThrough = function () {
    return S.noclip || _isThrough.call(this);
};
```

Now the plugin never writes the flag. There's nothing to save and nothing to put back, and the game's own use of it in the Caverns is left alone.

One warning survives: turn no-clip off while you're standing on floor. Do it inside a wall and you're stuck there until you turn it back on.

## Fast walk, while we're here

Speed is a small number, and each step up doubles it. Fast walk adds one for the player:

```js
if (S.fast && typeof $gamePlayer !== 'undefined' && this === $gamePlayer) s += 1;
```

It's a wrapper too, so there's nothing to clean up when you turn it off.
