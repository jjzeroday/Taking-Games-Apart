# How bad are bleeding, poison and an infected leg in Fear & Hunger

My Knight was bleeding, poisoned and had an infected leg, all at once. I knew the leg could kill me. What I didn't know was how long I had, or whether the game keeps a number for any of the three. So we went looking for one.

## Two of them are a fixed drain

`States.json` lists every state. Here are two of them, cut down to the number, the name and the traits:

```text
5   Bleeding        traits [{"code":22,"dataId":7,"value":-0.03}]
17  Poisoned        traits [{"code":22,"dataId":7,"value":-0.1}]
```

Code 22 with dataId 7 is health regeneration. A minus turns it into a drain: bleeding takes 3% of your full Body and poison takes 10%. Neither has a level. You have the state or you don't.

The engine collects at the end of a turn. In a fight that's every turn. On the map it's every 20th step. This is the sum, in `rpg_objects.js`:

```js
var value = Math.floor(this.mhp * this.hrg);
value = Math.max(value, -this.maxSlipDamage());
```

`hrg` adds up every state you have, so both together take 13 of 100. The second line is a cap, and this is the cap:

```js
return $dataSystem.optSlipDeath ? this.hp : Math.max(this.hp - 1, 0);
```

`optSlipDeath` is a setting in `System.json`, and this game has it off. So the drain can take everything but your last point. Poison and bleeding leave you standing at 1 Body, where the next hit kills you.

Bleeding costs a little more than that. On 127 of the 169 maps an event called `bleeding` runs every 500 frames, a bit over 8 seconds. It takes 1 Body from the character you play and moves a blood splat under your feet. It can't take the last point either.

There is a variable named `bleeding`, which sounded like the number I wanted. It only counts 1, 2, 3 and round again, to pick which splat to move.

## The leg has a counter

Infection is different. The state itself is empty:

```text
55  Infection leg   traits []
```

The work is done by common event 192, `Infection_SYSTEM`. This is the Knight's part:

```text
111 [4,3,6,55]            IF the Knight has Infection leg
  122 [243,243,1,0,1]     variable 243 + 1
411                       ELSE
  122 [243,243,0,0,0]     variable 243 = 0
```

`System.json` names variable 243 `Knight_infection_leg`. Ten characters each have one for the leg and one for the arm. Further down, the event tests the count against three numbers:

```text
111 [1,243,0,3,0]         IF it is 3: a warning pops up
111 [1,243,0,6,0]         IF it is 6: a second warning
111 [1,243,0,7,0]         IF it is 7: you die
```

Only one thing in the game runs event 192: another common event, `Room_CHANGE`, which map events call as they send you somewhere else. So the count is in room changes, and the seventh one with the infection is the last. For the character you play, that's game over. A companion dies and leaves the party.

The two warnings are all the game shows you. The first says the infection is looking bad. The second says you feel terrible, and after it the next room change that counts kills you. For every character but the Mercenary, the first leg warning says "arm". That's a copy-paste slip in the game's data.

The `ELSE` is the cure. Once the state is gone, the next room change puts the count back to 0.

## Checking it

This builds on `game.js` from post 5. Next to it, a file called `ailments.js`:

```js
const { sandbox } = require('./game.js');
const { $gameParty, $gameVariables, $gameSwitches, $gameMessage, $dataCommonEvents, Game_Interpreter } = sandbox;

const BLEEDING = 5, POISONED = 17, INFECTION_LEG = 55;
const hero = $gameParty.members()[0];   // the Mercenary

// One turn: what the engine runs on every 20th step and at the end of a battle turn.
function turn(states, body) {
    hero.recoverAll();
    hero.setHp(body);
    states.forEach(id => hero.addState(id));
    hero.onTurnEnd();
    return body + ' Body -> ' + hero.hp;
}
console.log('Bleeding   ' + turn([BLEEDING], 100));
console.log('Poisoned   ' + turn([POISONED], 100));
console.log('Both       ' + turn([BLEEDING, POISONED], 100));
console.log('Both       ' + turn([BLEEDING, POISONED], 5));

// The warnings are pop-up lines, and there is no screen here. Note that one came.
let warned = false;
Game_Interpreter.prototype.pluginCommand = function (command) {
    if (command === 'GabText') warned = true;
};

// Event 192 is what a room change runs. Play it until it ends or opens a text box.
function changeRoom() {
    const interpreter = new Game_Interpreter();
    interpreter.setup($dataCommonEvents[192].list, 0);
    for (let steps = 0; steps < 10000 && interpreter.isRunning() && !$gameMessage.isBusy(); steps++) {
        interpreter.update();
    }
}

$gameSwitches.setValue(246, true);      // MERCENARY SELECT: the character we play
hero.recoverAll();
hero.addState(INFECTION_LEG);
for (let room = 1; room <= 7; room++) {
    warned = false;
    changeRoom();
    // variable 241 is Merc_infection_leg
    console.log('Room change ' + room + ': count ' + $gameVariables.value(241) + (warned ? ', and a warning pops up' : ''));
}
console.log($gameMessage.allText());
```

`onTurnEnd` is the engine function behind both the 20th step and the battle turn, so the first half calls it directly. The second half hands event 192 to `Game_Interpreter`, as post 8 did with the menu pages, once for each room change.

```text
node ailments.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www"
```

```text
Bleeding   100 Body -> 97
Poisoned   100 Body -> 90
Both       100 Body -> 87
Both       5 Body -> 1
Room change 1: count 1
Room change 2: count 2
Room change 3: count 3, and a warning pops up
Room change 4: count 4
Room change 5: count 5
Room change 6: count 6, and a warning pops up
Room change 7: count 7, and a warning pops up
You died because of your infected wound.
```

The fourth line is the cap at work. 13 would take 5 Body to nothing, and it stops at 1.

## What cures them

`Items.json` has an item for each:

- Cloth fragment removes bleeding.
- White vial removes poison.
- Green herb removes an infection, leg or arm.
- A Bonesaw removes one too, by taking the limb. It leaves you bleeding.

The plugin's "Heal party now" removes all three states. And since the game never shows the count, the inspector does now:

![The inspector: losing 13 Body every 20 steps, infected leg at 3 of 7](../screenshots/image1.png)

That's my Knight in the real game, with both numbers from this post on screen. The tag turns bright red at 6.

## What it can't tell you

Which moves count. 841 of the 2,239 event pages that move you somewhere call `Room_CHANGE`, so fewer than half do. We didn't work out which ones don't.

The picture above is from the real game. The rest was played outside it, and I didn't wait for 7.

## Your turn

- Change `POISONED = 17` to `90`. That's Toxic, and the second line ends at 80.
- Change the `5` in the fourth `turn` line to `10`. It still ends at 1.
- Change `INFECTION_LEG = 55` to `56`, and `241` to `230`. That's the arm, and it counts the same way.
- Add `sandbox.FHX.state.injury = true;` under the `const hero` line. The injury guard refuses all three states, so Body doesn't move and the count stays at 0.
