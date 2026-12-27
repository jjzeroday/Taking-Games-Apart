# Can a save file run code?

Post 12 ended on a loose end: a save that someone else sends you is a different way in. This is that post.

In June 2026 the maker of this game's engine told players not to load saves from people they can't trust. A public advisory, CVE-2026-56137, says why. A save built for the purpose can make an RPG Maker MV game run commands on the PC. The advisory offers no fix, only that advice.

So we added one step to a copy of one of my own saves, and I loaded it:

![A message box at the bottom of a black screen reads "Code in the save file made this line. 6 x 7 = 42"](../screenshots/save_code.png)

The game worked out 6 x 7 because a save file told it to. This post is about why that works, and how to check a save before you load it.

The FHX tab in the corner is our plugin. It was installed, but it plays no part here. All the code quoted from the game is the game's own.

## The rule

Post 12 kept to the keyboard. Here the attacker is whoever made a file the player was handed.

Everything was done on my own copy, with my own saves. The proof is a line of text and, once, a calculator. The engine's maker already knows, and the advisory is public. So this post shows why the hole is there and how to check a save for it. It does not show how to build one.

## What a save is

When I save, the game writes ten of its objects out as text. Two of the ten:

```js
    contents.map          = $gameMap;
    contents.player       = $gamePlayer;
```

Loading is the same thing backwards:

```js
    $gameMap           = contents.map;
    $gamePlayer        = contents.player;
```

Whatever the file says the map is, that is the map. Nothing checks it on the way in. The text even says what kind of thing each object is, and the loader takes its word:

```js
            var constructor = window[value['@']];
            if (constructor) {
                value = this._resetPrototype(value, constructor.prototype);
            }
```

## A save holds steps

Everything that happens in this game is an event: a list of steps such as show this text, give that item, move the player. The map in a save includes its events. An event that was partway through its list is saved with the whole list and its place in it.

My test save is from the very start of a run, where the game asks `Save your character info before starting the game?` That question is an event of its own, eleven steps long:

```
 0  show text
 1      Save your character info before starting the game?
 2  choices: Yes, No
 3  if Yes
 4      open the save screen
 5      end of Yes            <- the save stops here
 6  if No
 7      end of No
 8  end of the choices
 9  move the player to map 74
10  end
```

I said yes, so the save was made at step 4. The file holds all eleven steps, and a marker at step 5.

After loading, an event like this one is asked to carry on, once a frame:

```js
Game_Event.prototype.updateParallel = function() {
    if (this._interpreter) {
        if (!this._interpreter.isRunning()) {
            this._interpreter.setup(this.list(), this._eventId);
        }
        this._interpreter.update();
    }
};
```

`this.list()` is the game's own copy of the steps. It is only fetched when nothing is running. An event that comes out of a save is already running, on the list the save gave it. The game never compares the two.

A start-of-run save holds 8 lists of steps, 18 steps in all. One of my later saves holds 325 lists and 17,271 steps.

## One line of text

So we added a step. A copy of that save got one more "show text" step at the marker, and nothing else changed. I put the copy in the slot and chose Continue:

![A message box in the middle of a black screen reads "This line is not in the game. It came from the save file."](../screenshots/save_line.png)

The game has no such line. It showed it anyway.

## One line of code

Text is only text. But one kind of step is a script, and this is how the engine carries it out:

```js
Game_Interpreter.prototype.command355 = function() {
    var script = this.currentCommand().parameters[0] + '\n';
    while (this.nextEventCode() === 655) {
        this._index++;
        script += this.currentCommand().parameters[0] + '\n';
    }
    eval(script);
    return true;
};
```

`eval` runs text as code. The game's own data uses this step 4,227 times.

The second copy got a script step in place of the text step. It adds two lines to the message box, and the second is worked out as `6 * 7`. The file holds the sum and not the answer. That is the picture at the top: the 42 was made by the game, on the say-so of a save.

## How far it goes

Three more ways in worked in our test bench. We haven't tried them in the real game.

- A plugin command in the list. The game obeys it like one of its own.
- A script step in the route a character is walking. The engine runs it with `eval(params[0]);`
- Two settings that the message plugin runs as code whenever it sizes its window. This is the first:

```js
    var rows = eval(this._messageRows) || eval(Yanfly.Param.MSGDefaultRows);
```

Post 12 sorted findings by how far they reach, and put code that reaches the PC at the top. It also said why that step is short here: the game's code is allowed to read and write files, which is how it saves. That is what the advisory describes. It covers engine versions up to 1.6.3, and this game runs 1.6.0.

- The advisory: https://jvn.jp/en/jp/JVN69681784/
- The maker's notice: https://rpgmakerofficial.com/en/news/4188/

So I tried one more copy, on my own PC. Its step asked Windows to open the calculator:

![The game's message box reads "The save file asked Windows to open the calculator." and the Windows calculator is open beside it](../screenshots/save_calc.png)

It opened. A save file started a program on my PC, which is what the advisory says can happen. The calculator is harmless, and it is as far as we went. How that step is written is the one thing this post leaves out.

## Reading a save without loading it

The advice is not to load a save you can't trust. A script can help you decide. It can read the save as plain text and compare it with the game's own data.

This one doesn't build on `game.js` from post 5. It never starts the game's code at all. Next to the others, a file called `save-check.js`:

```js
const fs = require('fs');
const path = require('path');
const www = process.argv[2];
const LZString = require(path.join(www, 'js/libs/lz-string.js'));

// A save is text, compressed. Read as plain data, nothing in it can run.
const save = JSON.parse(LZString.decompressFromBase64(fs.readFileSync(process.argv[3], 'utf8')));

// The game numbers every object ("@c"), wraps every list ("@a"), and writes an
// object it has already written as a pointer ("@r"). plain() undoes all three.
const byNumber = {};
(function index(v) {
    if (!v || typeof v !== 'object') return;
    if (v['@c']) byNumber[v['@c']] = v;
    Object.keys(v).forEach(k => index(v[k]));
})(save);
function plain(v) {
    if (!v || typeof v !== 'object') return v;
    if (v['@r']) return plain(byNumber[v['@r']]);
    if (v['@a'] || Array.isArray(v)) return (v['@a'] || v).map(plain);
    const out = {};
    Object.keys(v).filter(k => k[0] !== '@').forEach(k => { out[k] = plain(v[k]); });
    return out;
}
```

Once it is unpacked, a save is ordinary text. The game adds three kinds of marker, and `plain` takes them out, so that a list from the save looks like the same list in the data.

Next it walks the whole save and collects everything that holds steps:

```js
// Everything in the save that holds steps: an event that was running, and a
// route a character was walking. Also the kind each object claims to be.
const held = [], maps = new Set([save.map._mapId]), kinds = new Set();
(function find(v, where) {
    if (!v || typeof v !== 'object') return;
    if (v['@']) kinds.add(v['@']);
    if (v._list) { held.push({ where: where, steps: plain(v._list) }); maps.add(v._mapId); }
    ['_moveRoute', '_originalMoveRoute'].forEach(function (k) {
        if (v[k]) held.push({ where: where + '.' + k, steps: plain(v[k]).list });
    });
    Object.keys(v).forEach(k => find(v[k], k[0] === '@' ? where : (where ? where + '.' : '') + k));
})(save, '');
```

Then it collects the same things from the game:

```js
// The same things in the game's own data: the events of the maps the save names,
// and the common events. A whole list is known, and so is each step in it.
const lists = new Set(), steps = new Set();
function learn(list) {
    lists.add(JSON.stringify(list));
    list.forEach(function (step) {
        steps.add(JSON.stringify(step));
        if (step.code === 205) learn(step.parameters[1].list);
    });
}
const data = file => JSON.parse(fs.readFileSync(path.join(www, 'data', file), 'utf8'));
data('CommonEvents.json').filter(Boolean).forEach(event => learn(event.list));
maps.forEach(function (id) {
    if (!id) return;
    data('Map' + String(id).padStart(3, '0') + '.json').events.filter(Boolean).forEach(function (event) {
        event.pages.forEach(function (page) { learn(page.list); learn(page.moveRoute.list); });
    });
});
```

And it compares them:

```js
// Compare. A list the game doesn't have is printed with the steps that are new.
let odd = 0;
const count = held.reduce((sum, h) => sum + h.steps.length, 0);
console.log(held.length + ' lists of steps, ' + count + ' steps in all');
held.forEach(function (h) {
    if (lists.has(JSON.stringify(h.steps))) return;
    odd++;
    console.log(h.where + ': ' + h.steps.length + ' steps, not a list the game has');
    h.steps.forEach(function (step, i) {
        if (!steps.has(JSON.stringify(step))) console.log('    step ' + i + ' is new: ' + step.code + ' ' + JSON.stringify(step.parameters).slice(0, 110));
    });
});

// Two settings that the message plugin runs as code, and kinds the game doesn't save.
['_messageRows', '_messageWidth'].forEach(function (k) {
    const v = save.system[k];
    if (v !== undefined && !/^\d+$/.test(v)) { odd++; console.log('system.' + k + ' is not a number: ' + JSON.stringify(v).slice(0, 110)); }
});
kinds.forEach(function (kind) {
    if (!/^Game_/.test(kind)) { odd++; console.log('an object claims to be a ' + kind); }
});
console.log(odd ? 'To look at before you load this save: ' + odd : 'Every list is the game\'s own. Nothing odd found.');
```

```
node save-check.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www" "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www\save\file6.rpgsave"
```

That is my later save:

```
325 lists of steps, 17271 steps in all
Every list is the game's own. Nothing odd found.
```

And this is the copy from the picture at the top:

```
8 lists of steps, 19 steps in all
map._events.4._interpreter: 12 steps, not a list the game has
    step 5 is new: 355 ["$gameMessage.add('Code in the save file made this line.'); $gameMessage.add('6 x 7 = ' + (6 * 7));"]
To look at before you load this save: 1
```

It names the event, counts one step too many, and prints the step the game doesn't have.

## Checking it

Each copy differs from my save by its one step. We took the step back out and compared. What was left was my save, to the letter.

Before I loaded any copy, the test bench from post 5 did. It loaded the file the way the game does and ran a few frames. My own save moved the player to map 74. Each copy showed its box first, then did the same. For the calculator copy, the bench only wrote the request down and started nothing.

All three pictures are from the real game.

The checker passed six of my saves and flagged the seventh, which is one of the copies. Then we broke copies of a save on purpose, six ways: a plugin command, two steps swapped, a script step in an event inside an event, a script in a route, a setting that isn't a number, and an object of a made-up kind. It flagged all six. A setting that is a number went through, as it should.

## What it can't tell you

- That a clean save is safe. The checker knows the ways in that we found. A save holds thousands of other values, and plugins read some of them.
- How far the other three ways get in the real game. They ran in the test bench only.
- How the advisory's finder did it. The advisory doesn't say, and our way in may not be theirs.
- Anything about another game. Other RPG Maker games have other plugins, with other settings worth checking.
- Whether a flagged save is hostile. A save from another version of the game will differ too, and so might an event carried over from another map. If the checker stops with an error, treat that as a no.

## Your turn

- Run it on each of your own saves. The number of lists grows as a run goes on.
- Add a line that prints `held[0].where` and `held[0].steps`, and read what your save was in the middle of.
- In the last block, print every step of an odd list, not only the new ones. A step that has moved is worth seeing too.
- If someone sends you a save, run this before the game does.
