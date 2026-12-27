# What unlocks "????" in Fear & Hunger

After you name your character, the game asks which mode you want. There are four lines. The last one reads `????`, it's greyed out, and it can't be picked. Something has to turn it on, so we read the event that draws the menu.

![The mode menu, with the fourth line greyed out](../screenshots/difficulty_selection.png)

## The menu hides it

The menu is in `www/data/Map010.json`, the map a new game starts on. Event 1, fifth page. These are the commands right before the question:

```text
111 [0,2839,0]                IF switch 2839 is on
411                           ELSE
  356 ["choice_text 4 ????"]
  356 ["disable_choice 4"]
102 [["Fear & Hunger","Terror & Starvation","Hard mode","[Dungeon Nights]"]]
```

So the fourth option has a real name: `[Dungeon Nights]`.

Code 356 is a plugin command. The first one swaps the text of option 4 for `????`. The second marks option 4 as disabled, and the engine answers a disabled option with a buzzer and nothing else.

Both only run when switch 2839 is off. `System.json` gives that switch a name: `SCHOOL_MODE`.

## The name turns it on

We searched every map, common event and battle in the game for a command that sets switch 2839. There are 12. All of them are two pages earlier in the same event, straight after the name screen:

```text
303 [1,10]                    the name screen: actor 1, ten letters at most
111 [4,1,1,"Schoolboy"]       IF actor 1's name is Schoolboy
  121 [2521,2521,0]           switch on: CAHARA SELECT
  121 [2839,2839,0]           switch on: SCHOOL_MODE
```

The same check follows for `Schoolgirl` and `Schoolkid`, and the whole block repeats for the other three characters. Three names, four characters, 12.

That's the unlock. **Name your character Schoolboy, Schoolgirl or Schoolkid.**

It has to be exact. This is how the engine compares names, in `rpg_objects.js`:

```js
result = (actor.name() === n);
```

`===` wants the same letters in the same case: a capital S, then small letters. `Schoolgirl` is ten letters, which is all the name screen allows.

Nothing remembers it either. A new game starts with every switch off, so you type the name each time.

## Checking it

This builds on `game.js` from post 5. Next to it, a file called `mode-menu.js`. It runs the name page and then the mode page, and prints the menu the game ends up with:

```js
const fs = require('fs');
const path = require('path');
const { sandbox, run } = require('./game.js');
const { $gameActors, $gameSwitches, $gameMessage, Game_Interpreter } = sandbox;

const name = process.argv[3] || 'Cahara';
const file = path.join(process.argv[2], 'data', 'Map010.json');
const pages = run('JSON.parse')(fs.readFileSync(file, 'utf8')).events[1].pages;

// The name screen can't open here, so typing a name becomes setting it.
Game_Interpreter.prototype.command303 = function () {
    $gameActors.actor(this._params[0]).setName(name);
    return true;
};

// Runs one page of the event until it ends or asks a question.
function play(page) {
    const interpreter = new Game_Interpreter();
    interpreter.setup(page.list, 1);
    for (let steps = 0; steps < 10000 && interpreter.isRunning() && !$gameMessage.isChoice(); steps++) {
        interpreter.update();
    }
}

$gameSwitches.setValue(246, true);   // MERCENARY SELECT: the character we picked
play(pages[2]);                      // the page that asks for a name
play(pages[4]);                      // the page that asks for a mode

console.log('Name: ' + name);
$gameMessage.choices().forEach(function (text, i) {
    console.log((i + 1) + '. ' + text + ($gameMessage.isChoiceDisabled(i) ? '   (can\'t be picked)' : ''));
});
```

`Game_Interpreter` is the part of the engine that runs event commands. We hand it the real pages, so the `IF` and the two plugin commands run exactly as they do in the game.

Run it with a name after the game folder:

```text
node mode-menu.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www" Cahara
```

```text
Name: Cahara
1. Fear & Hunger
2. Terror & Starvation
3. Hard mode
4. ????   (can't be picked)
```

And with `Schoolgirl`:

```text
Name: Schoolgirl
1. Fear & Hunger
2. Terror & Starvation
3. Hard mode
4. [Dungeon Nights]
```

`schoolgirl` with a small s stays locked.

Then I typed it into the real game:

![Typing Schoolgirl on the name screen](../screenshots/Schoolgirl.png)

![The mode menu, with Dungeon Nights where the question marks were](../screenshots/mode_unlocked.png)

## What it opens

Pick it and the game warns you to play the normal mode first. Go ahead anyway and it switches on hard mode, skips the "Play intro?" question and sends you to a map called `Under_dungeon`. There the name you typed is swapped back for the character's own.

That's why the name check sets a second switch. `CAHARA SELECT` records who you are playing after the name is gone. 485 event pages wait for one of those four switches, and 445 of them are on maps called `School_1` to `School_5`, `Prom` and `RESULTS`.

I went in:

![A classroom, and my Knight introducing herself as D'arce](../screenshots/Dungeon_nights_start.png)

That's `School_1`, and the name I typed is gone. We stopped reading here. What happens next is for playing.

## Your turn

- Try `Schoolboy` or `Schoolkid` in the real game. The fourth line should read `[Dungeon Nights]` for those too.
- Change `246` to `242`. That's the Knight, and the same three names work.
- The name page checks for a fourth name: `SET D`. It doesn't touch the menu. Point `read-intro.js` from post 6 at `Map010.json` and `events[1].pages[4]`, and look for `Set_D`.
