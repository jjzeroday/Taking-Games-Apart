// What bleeding, poison and an infected leg do, played through the game's own code (blog post 9).
// Prints the Body left after one turn of each, then the infection count room by room.
//
// Usage: node ailments.js "<path to the game>\www"
'use strict';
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
