# Drawing a map of Fear & Hunger

Post 10 turned the lights on. The screen still shows 17 tiles by 13, and the first level is 80 by 81. So I asked two things. How does the game put a level together? And can we draw the whole of it?

We can. Press Tab and the plugin draws the level I'm standing on: grey for floor, and a square for each thing the level holds. A way out, a fight, something to pick up.

![The map open beside my Knight: the grey floor of a whole level, dotted with red, blue and yellow squares](../screenshots/map_view.png)

That's Level 3 - Basement: 10 fights, 4 ways out and 23 things to find. The white square with the ring is me. Full light is off in that picture, and the map doesn't care.

We built it twice: first as text, in a script short enough to read here, then in the plugin.

## A grid and a list

A level is one file. `Map001.json` is 80 by 81 tiles and 328 events. An event is anything that does something: a door, a guard, a crate.

Which file you get is rolled. The event that asks for a game mode in post 8 does it, before it asks:

```text
122 [121,121,0,2,1,4]         RanLevel1_1 = a random number from 1 to 4
```

That page has sixteen rolls like this one, for sixteen parts of the dungeon, and eight of them can only come up 1. The way in reads the first and sends you to `level1_A`, B, C or D. So the game has four first levels, and each run gets one.

## Floor

Post 3 quoted the function behind every step, and the line in it that checks walls. That line calls this:

```js
Game_CharacterBase.prototype.isMapPassable = function(x, y, d) {
    var x2 = $gameMap.roundXWithDirection(x, d);
    var y2 = $gameMap.roundYWithDirection(y, d);
    var d2 = this.reverseDir(d);
    return $gameMap.isPassable(x, y, d) && $gameMap.isPassable(x2, y2, d2);
};
```

`d` is a direction: 2 down, 4 left, 6 right, 8 up. A step needs two open edges, the one you leave by and the one you arrive by.

No-clip skipped that question. A map asks it of every tile, four times. A tile where any step can start is floor.

This builds on `game.js` from post 5. Next to it, a file called `map-text.js`. It puts a level in memory and asks:

```js
const fs = require('fs');
const path = require('path');
const { sandbox, run } = require('./game.js');
const { $gameMap, $gamePlayer } = sandbox;

// Put the level in memory, as the game does when you walk into it.
const id = Number(process.argv[3] || 1);
const file = path.join(process.argv[2], 'data', 'Map' + String(id).padStart(3, '0') + '.json');
sandbox.$dataMap = run('JSON.parse')(fs.readFileSync(file, 'utf8'));
$gameMap.setup(id);

// Floor: a tile the game lets you take a step from.
function isFloor(x, y) {
    return [2, 4, 6, 8].some(function (d) {
        const x2 = $gameMap.roundXWithDirection(x, d), y2 = $gameMap.roundYWithDirection(y, d);
        return $gameMap.isValid(x2, y2) && $gamePlayer.isMapPassable(x, y, d);
    });
}
const rows = [];
for (let y = 0; y < $gameMap.height(); y++) {
    rows.push([]);
    for (let x = 0; x < $gameMap.width(); x++) rows[y].push(isFloor(x, y) ? '.' : ' ');
}
```

`isValid` stops a step that would leave the grid.

## What an event does

An event has pages, and a page is a list of numbered steps like the ones above. Three kinds matter here. 201 moves the player. 301 starts a fight. 126, 127 and 128 hand over an item, a weapon or armour.

```js
// What one page of an event does, from the numbers of its steps.
function mark(page) {
    if (page.list.some(step => step.code === 301)) return '!';   // start a fight
    if (page.list.some(step => step.code === 201)) return '>';   // move the player
    const gives = step => step.code >= 126 && step.code <= 128 && step.parameters[1] === 0;
    return page.list.some(gives) ? '$' : '';                     // item, weapon or armour
}
```

An event is only ever on one page: the last one whose conditions hold. `event.page()` is that page, so the map follows the game. Search the kitchen table and it moves to a page that gives nothing, and its mark goes.

## The door was missing

The first print of level 1 had four ways out, side by side: the way back out. The double door on the right, which leads further in, wasn't there. Here it is, cut down:

```text
page 1, started by pressing it
  205 [0,{...}]               swing the door open. The last step of that: switch 2door_1 on
page 2, needs switch 2door_1, started by stepping on it
  117 [104]                   call Room_CHANGE
  201 [0,4,8,26,0,0]          move the player to map 4, level1_2_A
```

A shut door leads nowhere. Opening it turns a switch on, the event moves to page 2, and page 2 is the way out. So the script also looks at the pages an event isn't on, and prints `+` where one of them would move you:

```js
// Triggers 0, 1 and 2 are pages you start: press it, step on it, bump into it.
$gameMap.events().forEach(function (event) {
    const now = event.page();
    let letter = now && now.trigger < 3 ? mark(now) : '';
    const later = event.event().pages.some(page => page !== now && page.trigger < 2 && mark(page) === '>');
    if (!letter && later) letter = '+';
    if (letter) rows[event.y][event.x] = letter;
});

console.log($gameMap.displayName() + ', ' + $gameMap.width() + ' by ' + $gameMap.height());
const text = rows.map(row => row.join('').replace(/ +$/, '')).join('\n');
console.log(text.replace(/^\n+/, '').trimEnd());   // without the empty rows above and below
```

```text
node map-text.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www" 1
```

```text
Level 1 - Entrance, 80 by 81
                                 .
                               ...$
                             .....$
                        ..........
                       ....  ......
                             ......
                               .            ...
                               .            ....
                               .           ......
                            .....!.        ......
                           ......!..       ......
                            ....!...       ......
                                 ...       ......
                                 ...         ..
                                 ...         .!
                                 ...         ..
                                 ...         ..                     ++
                                 ...         ..                     .. $
                                 ...       ...... .                .....
                 .         .     ...  .............                ....$
                 .         .     ..... ............                ...$
             .   ... .. ...........................                ...
             ...!..................................                ...$
             ..     ..........................................$......
             $$                   ..            ..............$........
                                  ..             ..                 ....
                                  ..             ..
                                  ..             ..
                                  ..            ...
                                  ..            ...
                                  ..             ..
                               $$....            ..      ..
      $$                       ........         ...   .......
      ....                     ........         ...   .    .!..
      .....                        ..           .!.   .     ...
      ....             $           ..            ..   .     ...
         .                     ........          ..  ....  .....
         .                 $      ..             ..... ..  ........
         .$                       ..             ..          ......
      $$...                       ..             ..           .....
      ....$    .        ......    .................           .....
      ....$$$  .        ......    .................           .....
      .......  .......................       ...
      ................................       ..
      .......   .................$$.         ..
      .......           .!!!!.  .$$.         ..
      .......            ....   ....         ...
                         ....     .
                         ....
                         >>>>


                               $
```

`>` is the way back out. `++` on the right is the door, and it leads to the courtyard. `!` is a fight and `$` is something to pick up.

## Three in the walls

Look at the last line: a `$` under the way out, with no floor near it. Two more stand alone left of the middle. All three are real events with real items, where nothing can walk.

The plugin leaves those out. It keeps an event only if the game would let you start it: from its own tile, from the tile in front, or across a counter. Those are the engine's rules for the action button, and about 190 events like these three fail them.

One kind stays even inside a wall: a way out you step on. Some doors walk you through the wall and onto one.

## In the plugin

The plugin asks the same two questions of the running game and draws the answers. Tab opens the map, and so does "Show map" on the panel.

It also follows loot tables. 31 of level 1's 56 finds have no item of their own: they call a shared event such as `RANDOM MINOR ITEM`, which rolls one. So the script prints 28 `$` and the plugin shows 56. Three fewer for the walls, 31 more for the tables.

Put the mouse on a mark and it says what's there:

```text
(26, 69) Leads to: Fortress
(68, 36) Closed now. Leads to: level1_2_A
(7, 52) Can give: Wheat flour, Dried meat, Egg x3
(32, 67) Can give: random minor item
```

Blue is a way out, and hollow blue is one that's shut. Red is a fight, yellow a find, purple a ritual circle, green a save point. The white square is you. The plugin looks four times a second, so an enemy that walks takes its mark along.

Why Tab? The game lets you type your character's name, so a letter key was out. The engine knows Tab and gives it no job. Shift+Tab is Steam's, and the plugin leaves it alone.

## Checking it

`map-check.js` in the `testbench` folder checks the plugin's map on all 169 levels, with the game's own code as the judge:

- Floor: all 753,637 tiles, against the game's step test.
- Reach: the player stands beside each event, and the game's button code says what would start.
- Marks: each of the 10,567 events you can start is played, with every answer to its questions and every way its fight can end. What happened has to be what the mark said.
- Shut ways out: each one's conditions are met, and its mark has to turn solid.

```text
node map-check.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www"
```

It takes about twenty seconds and ends with `ALL CHECKS PASSED`. In a new game the 169 levels hold 865 ways out, 135 shut ones, 500 fights, 2,283 finds, 60 circle tiles and 3 save points.

And in the real game, Tab brings it up.

## What it can't tell you

What you'll get. A mark lists everything its event can do, on any branch. One guard on level 1 reads `Fight: Guard1. Leads to: level3_A, level3_B, inside_flesh`, and the map doesn't say which or why.

What starts by itself. A page that runs without you gets no mark.

Proper names. A step that moves you holds a map number, and `level1_2_A` is the game's own name for that map. The title also gives away which of the four entrances you rolled.

## Your turn

- Run the script with 29, 51 and 183 at the end. Those are the other three entrances. 183 is the wide one, 110 tiles across.
- In `mark`, swap the 301 line and the 201 line. Two `!` on level 1 turn into `>`: guards whose event can also move you.
- Delete ` && step.parameters[1] === 0`. Level 1 goes from 28 `$` to 51. The new ones take something from you: a Tinderbox, a Small key, a Lucky coin.
