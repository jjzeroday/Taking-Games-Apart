# Which character is strongest in Fear & Hunger

Four characters, one dungeon. I wanted to know if one of them is simply the strongest. We measured it with the game's own battle code.

## Same person, different clothes

Take the gear off and three of the four are the same person: 100 health, 100 mind, 30 attack, a 97% hit chance and a 5% dodge. The Outlander is the exception, with 40 attack.

In normal play those numbers never grow, because nobody levels up. Post 1 found that the game uses the experience number as its hunger meter. You start with 156. It ticks down as you get hungry, and you die at 57. Food pushes it back up, but the food event checks first:

```text
111 [1,27,0,157,1]     would this food take HUNGER to 157 or more?
122 [106,106,2,0,1]    then give one point less, and check again
```

Level 3 starts at 157 experience. Food can't get you there, and no enemy gives any.

## Two formulas

Your basic attack, from `Skills.json`:

```text
a.atk * 4 - b.def * 2
```

`a` is the attacker and `b` is the target. Each point of attack is worth four damage, so the Outlander's extra 10 is 40 more on every hit.

![A guard, cleaver in hand, facing my Knight](../screenshots/first_fight_butcher_blurred.png)

The guard's cleaver is a skill called Hack. This is its whole formula:

```text
35
```

No attack and no defence, only a number. The game has 153 skills with a damage or healing formula, and 149 of them are a plain number like this. The other four are the basic attack.

So the defence number on your armour does nothing against a cleaver. What protects you is a second set of numbers on each piece: one multiplier per damage type. Plate mail takes slashing damage ×0.65, the Eagle crest shield ×0.8 and Leg guards ×0.9. Together that's ×0.47.

## Measuring it

This builds on `game.js` from post 5. Next to it, a file called `compare.js`. First the outfits the intro can leave you in:

```js
const { sandbox, run } = require('./game.js');
const { $gameActors, $gameParty, $gameTroop, $dataWeapons, $dataArmors, Game_Enemy, Game_Action } = sandbox;

// name, actor number, then what they wear: weapon, shield, head, body, accessory
const LOADOUTS = [
    ['Mercenary',         1, ['Scimitar', null, null, 'Leather vest', null]],
    ['Knight, rear',      3, ['Long sword', 'Eagle crest shield', null, 'Plate mail', 'Leg guards']],
    ['Knight, spearhead', 3, ['Iron spear', null, null, 'Iron cuirass', 'Arm guards']],
    ['Dark Priest',       4, ['Short sword', null, null, "High priest's robe", null]],
    ['Outlander, bow',    5, ['Short bow', null, null, 'Fur armor', null]],
    ['Outlander, axe',    5, ['Axe', 'Wooden buckler', null, 'Fur armor', null]]
];

function dress(actorId, gear) {
    const actor = $gameActors.actor(actorId);
    actor.clearEquipments();
    gear.forEach(function (name, slot) {
        const list = slot === 0 ? $dataWeapons : $dataArmors;
        if (name) actor.forceChangeEquip(slot, list.find(item => item && item.name === name));
    });
    return actor;
}
```

Then the fixed dice from post 5, the two enemies, and one function that swings 5,000 times:

```js
let seed = 1;
run('Math').random = function () {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

const torso = new Game_Enemy(1, 0, 0);     // Guard [torso]
const cleaver = new Game_Enemy(4, 0, 0);   // Guard [left arm], the one holding the cleaver
$gameTroop._enemies.push(torso, cleaver);
$gameParty.onBattleStart();
$gameTroop.onBattleStart();

const SWINGS = 5000;
function measure(attacker, target, skillId) {
    let total = 0, landed = 0;
    seed = 1;                                // the same dice for everyone
    for (let i = 0; i < SWINGS; i++) {
        target.recoverAll();
        target.clearDamagePopup();
        const action = new Game_Action(attacker);
        if (skillId) action.setSkill(skillId); else action.setAttack();
        action.apply(target);
        if (target.result().isHit()) { landed++; total += target.result().hpDamage; }
    }
    return { perHit: total / landed, perSwing: total / SWINGS };
}
```

`seed = 1` at the top of `measure` is the important line. Every outfit meets exactly the same rolls, so the gear is the only difference.

Last, the loop that prints the table:

```js
for (const [name, actorId, gear] of LOADOUTS) {
    const hero = dress(actorId, gear);
    const dealt = measure(hero, torso, 0);
    const taken = measure(cleaver, hero, 3);   // skill 3 is Hack
    console.log(name.padEnd(18) +
        ' hits for ' + dealt.perHit.toFixed(0) +
        ', kills in ' + (torso.mhp / dealt.perSwing).toFixed(1) + ' swings' +
        ', takes ' + taken.perHit.toFixed(0));
}
```

Run it the same way as the others. It takes about ten seconds:

```text
Mercenary          hits for 260, kills in 5.4 swings, takes 32
Knight, rear       hits for 300, kills in 4.7 swings, takes 16
Knight, spearhead  hits for 291, kills in 4.9 swings, takes 21
Dark Priest        hits for 175, kills in 8.1 swings, takes 33
Outlander, bow     hits for 195, kills in 7.2 swings, takes 32
Outlander, axe     hits for 308, kills in 4.6 swings, takes 30
```

"Hits for" is the average hit on the guard's torso, which has 1,300 health. "Kills in" counts the misses too. "Takes" is the average cleaver hit.

## The answer

The Knight. She takes half of what anyone else takes, and only the axe out-hits her.

The Outlander with the axe hits hardest, but his armour stops almost nothing. The Dark Priest is last at both.

The Knight's two outfits are close. Taking the rear is tougher. The spearhead's Arm guards make her immune to arm cuts, and losing an arm is the cleaver's other effect.

## Later on

Starting gear gets replaced, and three of them can wear the same things: 36 of the game's 42 weapons and every piece of armour but one, which nobody can wear. So the Mercenary, the Knight and the Outlander end up level, apart from the Outlander's 40 extra damage a hit.

The Dark Priest doesn't. He can use 22 of the weapons and no heavy armour. The best weapon he can hold has 92 attack. For the others it's 120.

What he gets instead is the affinity from post 6. Pray to Gro-goroth in the intro and the skill table will sell him Pyromancy trick, then Hurting, for one Lesser soul each. Hurting is a flat 350, which never missed in our test, for 40 of his 100 mind. The others can learn the same spells once they raise their own affinity.

## What it can't tell you

This is one swing at a time against the first guard. No whole fight ran, and nobody used a skill or had a party. "Strongest" here only means fighting, so the Mercenary's lockpicking and stealing don't show up at all.

## Your turn

- Change enemy `4` to `7` and skill `3` to `4`. That's the guard's stinger, 45 piercing damage.
- In `measure(hero, torso, 0)`, change the `0` to `12`. That's Hurting. Everyone hits for 350, whatever they're holding.
- `forceChangeEquip` checks whether a class may wear something, and quietly drops it if not. Put `'Plate mail'` in the Dark Priest's row in place of the robe. He ends up with no body armour, and takes 35.
