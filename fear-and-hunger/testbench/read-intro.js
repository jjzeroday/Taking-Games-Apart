// Prints the intro's choices and what each one gives (blog post 6).
// It only reads the game's data files, so it does not need game.js.
//
// Usage: node read-intro.js "<path to the game>\www"
'use strict';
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
