# Testing cheats without opening Fear & Hunger

Post 4 said we replayed about 59,000 attacks to check Always hit. That many can't be played by hand. We ran the game's battle code on its own, with no window and no fight on screen.

This post builds a small version you can type out yourself: two files, about 95 lines. You need the game installed and [Node.js](https://nodejs.org), a program that runs JavaScript without a browser.

## The game is a web page

Open the game's `www` folder and look at `index.html`. It's a list of JavaScript files: some libraries, six engine files, then `plugins.js` and `main.js`. The game is a web page inside its own small browser.

Node can run the same files. Make a folder, and in it a file called `game.js`:

```js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const www = process.argv[2];
if (!www) throw new Error('Add the path to the game\'s www folder, in quotes, after the script name.');

const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);

function run(code) {
    return vm.runInContext(code, sandbox);
}
function runFile(file) {
    const code = fs.readFileSync(path.join(www, file), 'utf8');
    return vm.runInContext(code, sandbox, { filename: file });
}

['rpg_core', 'rpg_managers', 'rpg_objects', 'rpg_scenes', 'rpg_sprites', 'rpg_windows']
    .forEach(name => runFile('js/' + name + '.js'));
```

The `sandbox` is everything the game's code can see. So far that's only `console`. Run it with your own path to the game:

```powershell
node game.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www"
```

```text
js/rpg_core.js:625
Point.prototype = Object.create(PIXI.Point.prototype);
                                ^

ReferenceError: PIXI is not defined
```

That's the game's own code running, and asking for its graphics library.

## Stand-ins

We aren't drawing anything, so the game doesn't need real graphics. It needs something that won't crash when asked. This says yes to everything: any property, any call, any `new`.

```js
function standIn() {
    return new Proxy(function () {}, {
        get: (target, key) => key in target ? target[key] : standIn(),
        apply: () => standIn(),
        construct: () => standIn()
    });
}
```

Give the game one for `PIXI`, run again, and it asks for the next thing, and then the next. Put `standIn` near the top of the file, then replace the `const sandbox = { console };` line with the full list:

```js
const sandbox = {
    console,
    performance,
    PIXI: standIn(),             // the graphics library
    document: standIn(),         // the page
    Image: standIn(),            // pictures
    XMLHttpRequest: standIn(),   // file downloads
    require: standIn(),          // the Steam plugin asks for Steam's library
    setInterval: () => 0,        // our own plugin starts a timer for its panel
    setTimeout: () => 0,         // and two more when a switch shows its message
    clearTimeout: () => {},
    navigator: { userAgent: '' },   // the game asks "are you a phone?"
    location: { search: '' }        // and "were you started in test mode?"
};
```

The last two get real answers on purpose. A stand-in says yes to everything, and that includes "are you a phone?" and "test mode?". We tried it, and the game believed both.

## Plugins

`main.js` does two things: it loads the plugins, then starts the first screen. We do the first and skip the second. Add to `game.js`:

```js
runFile('js/plugins.js');
const failed = [];
sandbox.PluginManager.loadScript = function (name) {
    const file = 'js/plugins/' + name;
    sandbox.document.currentScript = { src: file };   // some plugins look up their own file name
    try {
        runFile(file);
    } catch (e) {
        failed.push(name + ': ' + e.message);
    }
};
sandbox.PluginManager.setup(sandbox.$plugins);
```

`plugins.js` is the game's list of plugins: each one's settings, and whether it's switched on. `PluginManager.setup` is the game's own function, so the game decides what loads and in what order. That includes our plugin, once it's installed.

We replace one step. In a browser, `loadScript` adds a script tag to the page. Here it runs the file.

A browser carries on when one script crashes, so the `try` does the same and keeps the error. Always print that list. One of the game's own plugins is on it, and it crashes in the real game too: it asks for its settings under the wrong name. The first time, our own plugin was on it as well. It starts a timer, and `setInterval` had no stand-in yet. Without the list we'd have tested a game with a half-loaded cheat and not known.

## Data and a new game

Add the last part of `game.js`:

```js
const parse = run('JSON.parse');
sandbox.DataManager._databaseFiles.forEach(function (file) {
    const text = fs.readFileSync(path.join(www, 'data', file.src), 'utf8');
    sandbox[file.name] = parse(text);
    sandbox.DataManager.onLoad(sandbox[file.name]);
});
sandbox.ImageManager.isReady = () => true;   // one plugin waits for pictures; none are coming
if (!sandbox.DataManager.isDatabaseLoaded()) throw new Error('the database did not load');

sandbox.DataManager.createGameObjects();
sandbox.$gameParty.setupStartingMembers();

module.exports = { sandbox, run, failed };
```

- `_databaseFiles` is the game's own list: actors, enemies, skills, items and the rest.
- We use the sandbox's `JSON.parse`, not Node's. The game adds its own methods to arrays, like `contains`, and arrays made outside the sandbox don't have them.
- `isDatabaseLoaded` does more than answer. Plugins hook into it to read their settings out of the data. One of them also waits there for pictures to load, which is what the `isReady` line is for.
- The two lines after it are part of what New Game does: create the party, the switches and the variables.

## One attack

A second file next to the first, `attack.js`:

```js
const { sandbox, run, failed } = require('./game.js');
const { $gameParty, $gameTroop, Game_Enemy, Game_Action, FHX } = sandbox;

console.log('plugins that crashed while loading:', failed);

const hero = $gameParty.members()[0];
const enemy = new Game_Enemy(1, 0, 0);   // enemy 1 in the data: Guard [torso]
$gameTroop._enemies.push(enemy);
$gameParty.onBattleStart();
$gameTroop.onBattleStart();

function attack() {
    enemy.recoverAll();
    enemy.clearDamagePopup();   // in the game, the enemy's picture empties this every frame
    const action = new Game_Action(hero);
    action.setAttack();
    action.apply(enemy);
    return enemy.result();
}

console.log(hero.name() + ' attacks ' + enemy.name() + ' (' + enemy.mhp + ' health)');
for (let i = 0; i < 10; i++) {
    const r = attack();
    console.log(r.missed ? 'miss' : r.evaded ? 'dodge' : 'hit for ' + r.hpDamage);
}
```

`apply` is the function from post 4, the one with the two rolls. `recoverAll` heals the guard between swings. Run `attack.js` the same way as before:

```text
plugins that crashed while loading: [ "physical_attack_animation.js: Unexpected identifier 'Object'" ]
Mercenary attacks Guard [torso] (1300 health)
hit for 232
hit for 701
hit for 238
hit for 198
dodge
```

That's five of the ten lines. Yours will differ, because the dice are still real. The 700 is a critical hit.

## Fixed dice

Add to `attack.js`:

```js
let seed = 1;
run('Math').random = function () {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

let off = 0, on = 0;
for (let i = 0; i < 10000; i++) {
    const start = seed;   // remember where the dice are

    FHX.state.hit = false;
    if (attack().isHit()) off++;

    seed = start;         // rewind them
    FHX.state.hit = true;
    if (attack().isHit()) on++;
}
console.log('Always hit off:', off, 'of 10000 landed');
console.log('Always hit on: ', on, 'of 10000 landed');
```

`Math.random` is the game's dice. We swap in a recipe that gives the same numbers every time from the same start. `run('Math')` fetches the sandbox's own `Math`, the one the game uses.

`FHX.state.hit` is the switch F9 flips. Each attack happens twice: remember where the dice are, attack with the switch off, rewind, attack with it on. The cheat is the only difference between the two.

```text
Always hit off: 9184 of 10000 landed
Always hit on:  10000 of 10000 landed
```

The dice are fixed, so you should get these exact numbers. They match post 4: a 97% hit rate against a 5% dodge lands about 92% of the time.

## What it can't tell you

No fight ran. `apply` is one function. Turn order, animations and the game's scripted battle events never happened, and every stand-in is a small lie. This shows the rule does what we meant. It can't show that a real fight still works, so play one too.

## Your turn

Three changes to try:

- Change enemy `1` to `2`. That's the guard's head, which dodges 55%.
- Set `FHX.state.damage = true` and watch the hits.
- Call `hero.gainHp(-30)` and print `hero.hp`, with `FHX.state.god` off and then on.

To find any enemy's number:

```js
sandbox.$dataEnemies.findIndex(e => e && e.name === 'Guard [head]')
```

The finished files are in the `testbench` folder next to the plugin. The checks behind the earlier posts are there too, and run the same way:

- `godmode-check.js` for god mode and the injury guard, from post 1.
- `locks-check.js` for the hunger lock and the fear lock, also from post 1.
- `noclip-check.js` for no-clip and fast walk, from post 3. It tries every step on every map.
- `battle-check.js` for the Always hit numbers in post 4.
