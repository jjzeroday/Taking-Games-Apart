# What the starting choices do in Fear & Hunger

Pick a character and the game asks about your past. Were you a pickpocket or a burglar? Did you run or fight? Some answers say what you got. Some say nothing. I wanted to know what every one of them does, so we read the event that asks them.

![The Knight's first question: dodge, or raise your buckler](../screenshots/intro_choices.png)

## One long event

All the questions are in one event, `STARTING EVENT`, on a map called `Fortress_intro`. That's the file `www/data/Map073.json`.

Post 2 showed that events are lists of numbered commands. Here is the Mercenary's first question, simplified:

```text
102 [["Become a pickpocket","Become a burglar","Lead a honest life"]]   ask the player
402 [0,"Become a pickpocket"]    the player chose the first
318 [0,1,0,70]                   actor 1 learns skill 70
402 [1,"Become a burglar"]
318 [0,1,0,72]                   actor 1 learns skill 72
402 [2,"Lead a honest life"]
126 [59,0,0,30]                  gain 30 of item 59
```

The numbers are positions in other files. Skill 70 in `Skills.json` is Steal and 72 is Lockpicking. Item 59 in `Items.json` is the Silver coin.

## A reader in forty lines

The event is 1,174 commands long, and most of them are story text. A short script can print only the ones that change something. It needs Node.js and the game, nothing else. Call it `read-intro.js`:

```js
const fs = require('fs');
const path = require('path');

const data = path.join(process.argv[2], 'data');
const load = file => JSON.parse(fs.readFileSync(path.join(data, file), 'utf8'));

const actors = load('Actors.json'), skills = load('Skills.json'), states = load('States.json');
const items = load('Items.json'), weapons = load('Weapons.json'), armors = load('Armors.json');
const system = load('System.json');   // the names of the switches and variables

function condition(p) {
    if (p[0] === 0) return system.switches[p[1]] + (p[2] === 0 ? ' is on' : ' is off');
    if (p[0] === 1) return system.variables[p[1]] + ' is ' + p[3];
    if (p[0] === 4) return actors[p[1]].name + ' is in the party';
    return 'something else';
}
const gain = (p, list) => (p[1] === 0 ? 'gain ' : 'lose ') + p[3] + ' ' + list[p[0]].name;

function describe(code, p) {
    switch (code) {
        case 102: return 'ASK';
        case 402: return '> ' + p[1];
        case 111: return 'IF ' + condition(p);
        case 411: return 'ELSE';
        case 121: return 'switch on: ' + system.switches[p[0]];
        case 122: return 'set ' + system.variables[p[0]] + ' to ' +
            (p[3] === 2 ? 'a random number, ' + p[4] + ' to ' + p[5] : p[4]);
        case 126: return gain(p, items);
        case 127: return gain(p, weapons);
        case 128: return gain(p, armors);
        case 313: return actors[p[1]].name + (p[2] === 0 ? ' gets ' : ' loses ') + states[p[3]].name;
        case 318: return actors[p[1]].name + (p[2] === 0 ? ' learns ' : ' forgets ') + skills[p[3]].name;
        case 319: return actors[p[0]].name + ' puts on ' + (p[1] === 1 ? weapons : armors)[p[2]].name;
    }
}

const intro = load('Map073.json').events[4].pages[1].list;
for (const command of intro) {
    const text = describe(command.code, command.parameters);
    if (text) console.log('  '.repeat(command.indent) + text);
}
```

- `describe` turns one command into a line. For text, sound and pictures it returns nothing, so they're skipped.
- `System.json` holds the names the developer gave the switches and variables. They explain a lot.
- `events[4].pages[1]` is event 4, second page. Counting starts at 0.

Run it with your own path to the game, and send the output to a file:

```powershell
node read-intro.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www" > intro.txt
```

That's 326 lines. The first half is the game rolling a random phobia for each character. The questions start at `IF MERCENARY SELECT is on`. Here is the Knight's last one:

```text
      ASK
      > Stock up on equipment
        gain 7 Tinderbox
        gain 1 Quill
        gain 1 Blue vial
      > Stock up on food
        gain 3 Dried meat
        gain 1 Moldy bread
        gain 1 Cheese
      > Rush straight after him
        IF dash_ok is on
          Knight learns Dash
          switch on: SKILL_sprint
```

## Rush can give you nothing

That `IF` is the first surprise. Rush teaches Dash only if a hidden switch, `dash_ok`, is on. One earlier answer turns it on, and it's always the one where you walk away:

- Knight: break ties with your family.
- Dark Priest: accept your defeat, then quietly leave the temple.
- Outlander: flee Vinland without touching anything.

Pick Rush without it and you get no skill, no items and no message. The Mercenary has no such check and always gets Dash.

## The coin

The Outlander can take souvenirs from Vinland instead of fleeing:

```text
    > Take souveniers from Vinland
      set coin_flip to a random number, 1 to 2
      ASK
      > HEADS
        IF coin_flip is 1
          gain 1 Soul stone
        ELSE
          gain 1 Soul stone
          Outlander gets Panophobia
```

You keep the Soul stone either way. Lose the flip and you also get Panophobia, a fear of everything.

Other flips in the game let you spend a Lucky coin to improve your odds. This one never checks for it, so it's a plain 50/50. The coin switch from post 2 does cover it.

Here's what Panophobia costs. Everyone starts with one random phobia out of six. In a fight against something you fear, you lose 50 points of dodge and take one and a half times the physical damage. Fear of ghosts counts against 4 enemy groups. Panophobia counts against 161.

## What the text says and what you get

The Knight's battle question says you get a Long sword, an Eagle crest shield, a Plate mail and Leg guards for taking the rear. You were already wearing the first three. Only the Leg guards are new.

The Knight also starts with both stances. The sparring question doesn't teach you one. It takes the other away:

```text
      > Quickly stepped aside and dodged it
        Knight learns Fast attack
        Knight forgets Defence stance
```

And the Mercenary's night at the brothel ends with "You also get an itch in your groin area..." That line is only text. You get the three drinks and nothing else.

## The full list

**Mercenary**

| Question | Pick | You get |
|---|---|---|
| Childhood | Pickpocket | Steal |
| | Burglar | Lockpicking |
| | Honest life | 30 Silver coins |
| The ambush | Abandon your comrades | Escape plan |
| | Fight to the last breath | 30 Silver coins |
| Last night | Go drinking | Wine vial, Bottle of whiskey, Ale |
| | Food | 3 Dried meat, Moldy bread, Cheese |
| | Healing items | Blue vial, 2 Cloth fragments |
| | Rush | Dash |

**Knight**

| Question | Pick | You get |
|---|---|---|
| Sparring | Dodge | Keep Fast attack, lose Defence stance |
| | Raise your buckler | Keep Defence stance, lose Fast attack |
| Family | Break ties | Nothing, but it unlocks Dash |
| | Stay a holy knight | 20 Silver coins |
| The battle | Take the rear | Leg guards. Attack 65, defence 86 |
| | Spearhead | Iron spear, Iron cuirass and Arm guards, in place of the sword, shield and plate mail. Attack 72, defence 56 |
| Stock up | Equipment | 7 Tinderboxes, Quill, Blue vial |
| | Food | 3 Dried meat, Moldy bread, Cheese |
| | Rush | Dash, if you broke ties |

**Dark Priest**

| Question | Pick | You get |
|---|---|---|
| The duel | Strike your dagger | Necromancy |
| | Accept your defeat | Mastery over insects, and the temple question |
| The temple | Set it on fire | Pyromancy trick |
| | Quietly leave | Alchemillia vol. 1, and it unlocks Dash |
| Prayer | Gro-goroth | Affinity 3 |
| | Sylvian | Affinity 2 |
| | Alll-Mer | Affinity 1 |
| | God of the Depths | Affinity 2 |
| Stock up | Magical items | Soul stone |
| | Intoxicants | Pipe, Opium powder |
| | Healing items | Blue vial, 2 Cloth fragments |
| | Rush | Dash, if you quietly left |

The Dark Priest also loses Needle worm as the questions begin.

**Outlander**

| Question | Pick | You get |
|---|---|---|
| Weapon | Bow & arrows | 5 Iron arrows for the Short bow. Attack 50, defence 36 |
| | Axe and shield | Axe and Wooden buckler, in place of the bow. Attack 76, defence 41 |
| At sea | Devour your comrades | Devour |
| | Don't give in | Bloodlust |
| Vinland | Take souvenirs | Soul stone, and the coin flip |
| | Flee | Nothing, but it unlocks Dash |
| Stock up | Equipment | 3 Iron arrows, Bear trap |
| | Food | Dried meat, Moldy bread, 3 Carrots |
| | Healing items | 4 Blue herbs, White vial, 2 Cloth fragments |
| | Rush | Dash, if you fled |

Three of those need a word:

- **Escape plan.** Running from most fights fails 1 time in 20, down from 1 in 10.
- **Affinity** is a number the skill table checks before it sells you a god's skills. Each prayer is enough for every skill of the god you chose.
- **Soul stone.** Use it on a dead enemy and it becomes a Lesser soul, which pays for one skill at that table.

## Checking it

Reading can be wrong, so we also played it. `intro-check.js` in the `testbench` folder uses the loader from post 5 to run the intro through the game's own event code, once for every combination of answers. That's 144 runs, plus the coin landing both ways.

Every run ended with exactly what the list above says. With the coin switch on, all 64 flips came out clean.

No screen was involved, so this checks the rules and not the scene. The name box and the save screen are skipped.

## Your turn

In the last lines of `read-intro.js`, change `Map073.json` to `Map010.json`, and `events[4].pages[1]` to `events[1].pages[4]`. That page is the mode menu and the "Play intro?" question. Under `> No` is the fixed kit you get for skipping the questions. The Mercenary's is Lockpicking and Escape plan.
