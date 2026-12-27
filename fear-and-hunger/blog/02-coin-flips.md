# Winning every coin flip in Fear & Hunger

Lots of chests and traps in Fear & Hunger come down to heads or tails. I wanted to always win. (Post 1 covers how the plugin is set up.)

![The game asking for heads or tails](../screenshots/heads_or_tails.png)

## How the flip works

Events are JSON lists of numbered commands. Searching them for "HEADS" turns up the same thing again and again. Simplified:

```text
122 [14,14,0,2,1,2]        set variable 14 to a random number, 1 or 2
102 [["HEADS","TAILS"]]    ask the player
402 [0,"HEADS"]            the player chose heads
111 [1,14,0,1,0]           is variable 14 equal to 1?
```

The part that surprised me: the number is rolled **before** you're asked. Your call is only compared with it afterwards.

That gives us a gap. After you choose, and before the comparison, we change the roll. Command `402` is where your choice is handled, so we wrap it.

## The catch: two kinds of flip

Some events compare the roll with your call: heads wants 1, tails wants 2.

Others save your call in variable 357, and then 1 simply means you won. Set it to 2 because you said "tails" and you'd lose. We tell them apart by looking at the next command:

```js
var next = this._list[this._index + 1];
var storesCall = next && next.code === 122 && next.parameters[0] === 357;
$gameVariables.setValue(14, storesCall || call === 'HEADS' ? 1 : 2);
```

We can't just freeze variable 14, because the game reuses it for other random rolls.

## Infinite coins and items

Using an item is the game calling `gainItem` with a negative amount. Refuse that and nothing runs out:

```js
if (S.items && amount < 0 && DataManager.isItem(item)) return;
```

The `isItem` check leaves weapons and armour alone. Equipping a sword also "removes" it from your bag, so blocking that would copy your gear.

This covers silver coins and lucky coins, since both are ordinary items. If you have none, the menu has a button that hands you ten of each:

```js
$gameParty.gainItem($dataItems[59], 10);  // Silver coin
$gameParty.gainItem($dataItems[201], 10); // Lucky coin
```

One side effect: anything else the game tries to take from your item bag stays there too, quest items included. Turn it off when you're not using it.
