# Never missing in Fear & Hunger

Two of the switches in the plugin from post 1 are for fights. Press F9 and your attacks can't miss or be dodged. Press F1 and they do ten times the damage. Both hook into the same function in the game.

## Two rolls per attack

Every attack, skill and item goes through one function, `apply`. Before any damage, it rolls twice:

```js
result.missed = (result.used && Math.random() >= this.itemHit(target));
result.evaded = (!result.missed && Math.random() < this.itemEva(target));
```

The first roll is your aim. The second is the enemy's dodge. Fail either and the attack does nothing.

`Math.random()` gives a number from 0 up to, but never reaching, 1. `itemHit` and `itemEva` are the two chances it's compared with.

Those chances come from the game's data. Every playable character starts with a 97% hit rate, and most enemies dodge 5%.

Heads are different. Each body part is its own enemy in the data: "Guard [torso]", "Guard [head]". Most heads dodge 55% of physical attacks, and a few dodge 85%. Swing at a 55% head and you land about 44% of the time.

## Setting the chances

We leave `Math.random` alone, because the game uses it for everything. We wrap the two chances instead:

```js
function sureHit(action, target) {
    return S.hit && action.subject().isActor() && target.isEnemy();
}

var _itemHit = Game_Action.prototype.itemHit;
Game_Action.prototype.itemHit = function (target) {
    return sureHit(this, target) ? 1 : _itemHit.call(this, target);
};
```

`itemEva` gets the same wrapper and returns 0.

A hit chance of 1 can't fail, because the roll never reaches 1. A dodge chance of 0 can't succeed, because the roll is never below 0.

`sureHit` limits this to your party acting on an enemy. Enemies swinging at you roll as before.

## Damage x10

A few lines further down, `apply` asks `makeDamageValue` how much the hit does. We wrap that too:

```js
var value = _makeDamageValue.call(this, target, critical);
if (S.damage && value > 0 && this.subject().isActor() && target.isEnemy()) {
    value *= DAMAGE_MULTIPLIER;
}
return value;
```

The game works out the damage as normal and we multiply its answer. `DAMAGE_MULTIPLIER` is 10. Healing is negative damage, so `value > 0` leaves it alone.

There's a ceiling. One of the game's own plugins caps every hit at 9,999, and it does that after our wrapper has run. Ten times a big hit stops there.

## Checking it

We ran the game's battle code outside the game (post 5 shows how) and replayed about 59,000 attacks with the same random numbers, switches off and then on. Off, 8,789 missed or were dodged. On, none did.

In that test the Mercenary's scimitar did around 250 to a guard's torso, which has 1,300 health. Times ten, one hit is enough.

## What to expect

Nine enemies have a dodge chance of 100% or more, so a physical attack can never land on them. Always hit lands anyway. Those fights weren't written for that, so they may not play out as intended.

It only covers those two rolls. A skill's chance to inflict a state is a separate roll, and so are the coin flips from post 2.
