// Loads Fear & Hunger's own code into Node: the engine, the plugins the game
// has switched on, the data, and a new game. No window, graphics or sound.
// Nothing in the game's folder is changed.
//
// Use it from another script:   const { sandbox, run, failed } = require('./game.js');
// and start that script with:   node yourscript.js "<path to the game>\www"
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const www = process.argv[2];
if (!www) throw new Error('Add the path to the game\'s www folder, in quotes, after the script name.');

// A stand-in that says yes to everything: any property, any call, any "new".
function standIn() {
    return new Proxy(function () {}, {
        get: (target, key) => key in target ? target[key] : standIn(),
        apply: () => standIn(),
        construct: () => standIn()
    });
}

// Everything the game's code can see. It expects a browser, so it gets stand-ins.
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
sandbox.window = sandbox;
vm.createContext(sandbox);

function run(code) {
    return vm.runInContext(code, sandbox);
}
function runFile(file) {
    const code = fs.readFileSync(path.join(www, file), 'utf8');
    return vm.runInContext(code, sandbox, { filename: file });
}

// 1. The engine, in the order the game's index.html lists it.
['rpg_core', 'rpg_managers', 'rpg_objects', 'rpg_scenes', 'rpg_sprites', 'rpg_windows']
    .forEach(name => runFile('js/' + name + '.js'));

// 2. The plugins. The game's own list decides which ones and in what order.
//    A browser carries on when one script crashes, so we do too, and keep the error.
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

// 3. The data: actors, enemies, skills, items. It is parsed inside the sandbox,
//    because the game adds its own methods to arrays and outside arrays lack them.
const parse = run('JSON.parse');
sandbox.DataManager._databaseFiles.forEach(function (file) {
    const text = fs.readFileSync(path.join(www, 'data', file.src), 'utf8');
    sandbox[file.name] = parse(text);
    sandbox.DataManager.onLoad(sandbox[file.name]);
});
sandbox.ImageManager.isReady = () => true;   // one plugin waits for pictures; none are coming
if (!sandbox.DataManager.isDatabaseLoaded()) throw new Error('the database did not load');

// 4. A new game: the party, the switches, the variables.
sandbox.DataManager.createGameObjects();
sandbox.$gameParty.setupStartingMembers();

module.exports = { sandbox, run, failed };
