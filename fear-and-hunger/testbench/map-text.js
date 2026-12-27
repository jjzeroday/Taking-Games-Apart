// Prints one level as text: the floor, and what its events do (blog post 11).
// > moves you somewhere, + will once it is open, ! starts a fight, $ hands something over.
//
// Usage: node map-text.js "<path to the game>\www" 1
'use strict';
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

// What one page of an event does, from the numbers of its steps.
function mark(page) {
    if (page.list.some(step => step.code === 301)) return '!';   // start a fight
    if (page.list.some(step => step.code === 201)) return '>';   // move the player
    const gives = step => step.code >= 126 && step.code <= 128 && step.parameters[1] === 0;
    return page.list.some(gives) ? '$' : '';                     // item, weapon or armour
}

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
