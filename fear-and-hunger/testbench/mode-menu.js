// Builds the game-mode menu the way the game does, for a name typed at the start (blog post 8).
// Prints the four options and says which ones can't be picked.
//
// Usage: node mode-menu.js "<path to the game>\www" "<name>"
'use strict';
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
