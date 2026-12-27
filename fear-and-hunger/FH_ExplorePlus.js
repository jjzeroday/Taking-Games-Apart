//=============================================================================
// FH_ExplorePlus.js
//=============================================================================
/*:
 * @plugindesc v1.12 Offline single-player explore/research aid: god mode, injury
 * guard, hunger lock, fear lock, no-clip, fast walk, full light, a live state
 * inspector and a map of the level.
 * @author local
 *
 * @param Start God Mode
 * @desc Start with god mode on (true/false).
 * @default false
 *
 * @param Start Injury Guard
 * @desc Start with the injury guard on (true/false).
 * @default false
 *
 * @param Start Hunger Lock
 * @desc Start with the hunger lock on (true/false).
 * @default false
 *
 * @param Start Fear Lock
 * @desc Start with the fear lock on (true/false).
 * @default false
 *
 * @param Protected States
 * @desc State IDs the injury guard blocks/removes (comma separated). Knockout
 * (1) is always handled by god mode instead, whether or not it is listed.
 * 1=Knockout 3=Arm cut 4=Anus bleed 5=Bleeding 14=Leg cut 17=Poisoned
 * 19=Fracture 31=Headless 55/56=Infection 75=Burns 81=Acid 88=Burning 90=Toxic
 * @default 1,3,4,5,14,17,19,31,55,56,75,81,88,90
 *
 * @help
 * Hotkeys (in game):
 *   F6        Toggle god mode    (no HP loss, no knockout; HP restored)
 *   F8        Toggle injury guard (limb cuts in a fight and other harmful
 *             states blocked, and those states removed when you switch it
 *             on; see "Limbs" below for what it does not cover)
 *   F7        Toggle hunger lock (hunger can no longer get worse)
 *   F10       Toggle fear lock   (fear can no longer lower Mind; skills
 *             used in a fight or from the menu still cost Mind)
 *   Insert    Toggle no-clip (walk through walls)
 *   PageUp    Toggle fast walk
 *   Delete    Toggle always win coin flips
 *   PageDown  Toggle infinite items
 *   F9        Toggle always hit (your attacks can't miss or be dodged)
 *   F1        Toggle damage x10 (your damage to enemies)
 *   F11       Toggle full light (the map's darkness is not drawn)
 *   Home      Heal party now (Body and Mind full, harmful states removed)
 *   Tab       Show/hide the map of the level you are on
 *   End       Show/hide the GUI panel (or click FHX in the top-left corner)
 *
 * Inspector ("Show inspector" in the panel): one card per party member with
 * Body, Mind and Hunger as the game's own menu shows them, then every state.
 * A red state is one "Heal party now" removes. An infection shows its count
 * out of 7, the room change it kills on. Poison and bleeding show as one
 * line: the Body the next 20 steps (or battle turn) will take. Hover a state
 * for its id, or the name for the actor id and raw EXP. FHX.dump() prints it
 * all as text.
 *
 * Under the party is a Gods card. It shows each god's level, which the game
 * shows only as rings on the Hexen table, and the prayer count that the game
 * never shows: a count that reaches 3 gives one level, once for each god.
 * Then the five ritual circles with the god each one belongs to, and the
 * other places that count as a prayer. Hover a god for what its levels open,
 * or a circle for what a prayer there would do.
 *
 * Map (Tab, or "Show map" in the panel): the level you are on, drawn from
 * what the game has in memory. Grey is floor you can walk on. A mark is an
 * event you can press or walk into: a way out, a fight, something that hands
 * you an item, a ritual circle or a save point. Each is read from the page
 * the event is on now, so a chest you have emptied drops off the map and an
 * enemy that walks is shown where it stands. A hollow mark is a way out that
 * is closed now, such as a shut door: it turns solid when it opens. Hover a
 * mark for what it does. The names are the game's own working names for its
 * maps and enemy groups.
 * Shift+Tab is left alone, because Steam uses it. FHX.map() gives the same
 * thing as data.
 *
 * Console API (if you can open a dev console): window.FHX
 *   FHX.god(true|false) FHX.injury(..) FHX.hunger(..) FHX.fear(..)
 *   FHX.noclip(..) FHX.fast(..) FHX.light(..)
 *   FHX.heal()  FHX.dump()  FHX.map()  FHX.setVar(id,v)  FHX.setSwitch(id,bool)
 *
 * Limbs: in a fight the game cuts a limb with a state (3 or 14), and one of
 * its events then turns that state into a switch such as knight_arm1. The
 * injury guard refuses the state, so the limb is kept. It does not touch the
 * switches: a limb lost before the guard was on stays lost, and so does one
 * that a map event takes directly (some traps, and losing certain fights).
 *
 * Fear lock: it refuses every drop in Mind that the game makes through its
 * "change Mind" step. The darkness uses that step, and so do spells the game
 * charges for on the map, such as Necromancy on a corpse. Those are free
 * while the lock is on.
 *
 * Notes: Written for an offline single-player game. The hunger and fear
 * mappings were inferred from the game's data files; use the inspector (End)
 * to confirm what changes on your copy.
 */

(function () {
    'use strict';

    var params = PluginManager.parameters('FH_ExplorePlus');
    var bool = function (v) { return String(v).trim().toLowerCase() === 'true'; };

    var protectedStates = String(params['Protected States'] || '')
        .split(',').map(function (s) { return Number(s.trim()); })
        .filter(function (n) { return n > 0; });

    // Knockout is the engine's death state. It is how "no health left" is
    // recorded, so it belongs to god mode and not to the injury guard.
    var KNOCKOUT = 1;
    var injuryStates = protectedStates.filter(function (id) { return id !== KNOCKOUT; });

    var S = {
        god:    bool(params['Start God Mode']),
        injury: bool(params['Start Injury Guard']),
        hunger: bool(params['Start Hunger Lock']),
        fear:   bool(params['Start Fear Lock']),
        noclip: false,
        fast:   false,
        light:  false,
        coin:   false,
        items:  false,
        hit:    false,
        damage: false,
        info:   false,
        map:    false
    };

    //-------------------------------------------------------------------------
    // Helpers
    //-------------------------------------------------------------------------
    function inGame() { return typeof $gameParty !== 'undefined' && $gameParty && $gameActors; }

    // Full health for the party. Raising HP above zero also lifts knockout.
    // Mind is left alone here: god mode uses this, and god mode is health only.
    function restoreHp() {
        if (!inGame()) return;
        $gameParty.members().forEach(function (a) {
            a.setHp(a.mhp);
            a.refresh();
        });
    }

    function clearInjuries() {
        if (!inGame()) return;
        $gameParty.members().forEach(function (a) {
            injuryStates.forEach(function (id) { a.removeState(id); });
        });
    }

    // Full Mind (MP) for the party. The game's own fear event switches the
    // paranoia off again once Mind is back above 25.
    function restoreMind() {
        if (!inGame()) return;
        $gameParty.members().forEach(function (a) { a.setMp(a.mmp); });
    }

    // Injuries go first: a fracture lowers the most Body you can have.
    function heal() {
        clearInjuries();
        restoreHp();
        restoreMind();
    }

    //-------------------------------------------------------------------------
    // God mode: block HP loss and knockout on party actors only
    //-------------------------------------------------------------------------
    var _gainHp = Game_Actor.prototype.gainHp;
    Game_Actor.prototype.gainHp = function (value) {
        if (S.god && value < 0) return;
        _gainHp.call(this, value);
    };

    var _setHp = Game_Actor.prototype.setHp;
    Game_Actor.prototype.setHp = function (hp) {
        if (S.god && hp < this.hp) hp = this.hp;
        _setHp.call(this, hp);
    };

    // The game can also apply knockout directly, without touching HP, so god
    // mode refuses that state too. Injury guard: a limb cut in a fight,
    // bleeding, poison and the like are states, not damage, and have their own
    // switch. A limb that a map event takes with a game switch is not a state,
    // and the guard does not see it.
    var _addState = Game_Actor.prototype.addState;
    Game_Actor.prototype.addState = function (stateId) {
        if (S.god && stateId === KNOCKOUT) return;
        if (S.injury && injuryStates.indexOf(stateId) >= 0) return;
        _addState.call(this, stateId);
    };

    //-------------------------------------------------------------------------
    // Hunger lock: hunger appears to be driven by actor EXP going down, so
    // refuse EXP decreases while the lock is on.
    //-------------------------------------------------------------------------
    var _changeExp = Game_Actor.prototype.changeExp;
    Game_Actor.prototype.changeExp = function (exp, show) {
        if (S.hunger && exp < this.currentExp()) return;
        _changeExp.call(this, exp, show);
    };

    //-------------------------------------------------------------------------
    // Fear lock: fear is MP, which the game calls Mind, going down. Darkness
    // takes 1 at a time, and the game warns you at 50, 35, 25, 15, 10 and 5.
    // So refuse MP decreases while the lock is on. Drink can still raise it,
    // and a skill used in a fight or from the menu still costs Mind: the engine
    // takes that without asking here. A cost the game takes through an event,
    // like Necromancy on the map, does come through here and is refused too.
    //-------------------------------------------------------------------------
    var _setMp = Game_Actor.prototype.setMp;
    Game_Actor.prototype.setMp = function (mp) {
        if (S.fear && mp < this.mp) mp = this.mp;
        _setMp.call(this, mp);
    };

    //-------------------------------------------------------------------------
    // Coin flips: always win
    // The game rolls variable 14 (1 or 2), then asks HEADS / TAILS. Right after
    // you choose, and before the game compares, we overwrite the roll.
    //-------------------------------------------------------------------------
    var _command402 = Game_Interpreter.prototype.command402;
    Game_Interpreter.prototype.command402 = function () {
        var picked = this._branch[this._indent] === this._params[0];
        var call = String(this._params[1]).toUpperCase();
        if (S.coin && picked && (call === 'HEADS' || call === 'TAILS')) {
            var next = this._list[this._index + 1];
            // Some events only store your call in variable 357, and 1 means "win".
            var storesCall = next && next.code === 122 && next.parameters[0] === 357;
            $gameVariables.setValue(14, storesCall || call === 'HEADS' ? 1 : 2);
        }
        return _command402.call(this);
    };

    //-------------------------------------------------------------------------
    // Always hit: your party's actions against enemies can't miss or be dodged.
    // The engine rolls a random number against these two chances.
    //-------------------------------------------------------------------------
    function sureHit(action, target) {
        return S.hit && action.subject().isActor() && target.isEnemy();
    }

    var _itemHit = Game_Action.prototype.itemHit;
    Game_Action.prototype.itemHit = function (target) {
        return sureHit(this, target) ? 1 : _itemHit.call(this, target);
    };

    var _itemEva = Game_Action.prototype.itemEva;
    Game_Action.prototype.itemEva = function (target) {
        return sureHit(this, target) ? 0 : _itemEva.call(this, target);
    };

    //-------------------------------------------------------------------------
    // Big damage: your party's damage to enemies is multiplied. Healing
    // (negative values) is left alone.
    //-------------------------------------------------------------------------
    var DAMAGE_MULTIPLIER = 10;

    var _makeDamageValue = Game_Action.prototype.makeDamageValue;
    Game_Action.prototype.makeDamageValue = function (target, critical) {
        var value = _makeDamageValue.call(this, target, critical);
        if (S.damage && value > 0 && this.subject().isActor() && target.isEnemy()) {
            value *= DAMAGE_MULTIPLIER;
        }
        return value;
    };

    //-------------------------------------------------------------------------
    // Infinite items: items are never used up (weapons and armour are left
    // alone, otherwise swapping equipment would duplicate them)
    //-------------------------------------------------------------------------
    var _gainItem = Game_Party.prototype.gainItem;
    Game_Party.prototype.gainItem = function (item, amount, includeEquip) {
        if (S.items && amount < 0 && DataManager.isItem(item)) return;
        _gainItem.call(this, item, amount, includeEquip);
    };

    function giveCoins() {
        if (!inGame()) return say('Load a game first');
        $gameParty.gainItem($dataItems[59], 10);  // Silver coin
        $gameParty.gainItem($dataItems[201], 10); // Lucky coin
        say('+10 silver coins, +10 lucky coins');
    }

    //-------------------------------------------------------------------------
    // No-clip: while it is on, the player answers "yes" whenever the game asks
    // whether it is "through". The game's own through flag is never written,
    // so no-clip cannot end up in a save file.
    //-------------------------------------------------------------------------
    var _isThrough = Game_Player.prototype.isThrough;
    Game_Player.prototype.isThrough = function () {
        return S.noclip || _isThrough.call(this);
    };

    //-------------------------------------------------------------------------
    // Fast walk
    //-------------------------------------------------------------------------
    var _realMoveSpeed = Game_CharacterBase.prototype.realMoveSpeed;
    Game_CharacterBase.prototype.realMoveSpeed = function () {
        var s = _realMoveSpeed.call(this);
        if (S.fast && typeof $gamePlayer !== 'undefined' && this === $gamePlayer) s += 1;
        return s;
    };

    //-------------------------------------------------------------------------
    // Full light: the game's lighting plugin darkens a map with one black
    // sprite, which it takes away and adds again every frame. While this is
    // on, the sprite is not added. Nothing the game saves is written, so the
    // darkness is back on the next frame after it is switched off.
    //-------------------------------------------------------------------------
    var _createLightmask = Spriteset_Map.prototype.createLightmask;
    if (_createLightmask) {
        Spriteset_Map.prototype.createLightmask = function () {
            _createLightmask.call(this);
            // The mask's class is private to the lighting plugin. Reach it
            // through the mask the game has just made.
            var mask = Object.getPrototypeOf(this._lightmask);
            if (mask._addSprite.fhxWrapped) return;
            var _addSprite = mask._addSprite;
            mask._addSprite = function () {
                if (S.light) return;
                _addSprite.apply(this, arguments);
            };
            mask._addSprite.fhxWrapped = true;
        };
    }

    //-------------------------------------------------------------------------
    // GUI: clickable DOM panel drawn over the game
    //-------------------------------------------------------------------------
    var TOGGLES = [
        ['god',    'God mode',    'F6',     117],
        ['injury', 'Injury guard', 'F8',    119],
        ['hunger', 'Hunger lock', 'F7',     118],
        ['fear',   'Fear lock',   'F10',    121],
        ['noclip', 'No-clip',     'Insert', 45],
        ['fast',   'Fast walk',   'PgUp',   33],
        ['light',  'Full light',  'F11',    122],
        ['coin',   'Win coin flips', 'Del',  46],
        ['items',  'Infinite items', 'PgDn', 34],
        ['hit',    'Always hit',  'F9',     120],
        ['damage', 'Damage x10',  'F1',     112]
    ];
    var ui = null, toastTimer = null;
    var Z_INDEX = 99999;

    function el(parent, css, text) {
        var d = document.createElement('div');
        d.style.cssText = css;
        if (text) d.textContent = text;
        parent.appendChild(d);
        return d;
    }

    // Divs rather than <button>s: they never take keyboard focus, so Enter and
    // Space keep going to the game.
    function button(parent, css, text, onClick) {
        var d = el(parent, 'cursor:pointer;padding:4px 8px;border-radius:3px;' + css, text);
        d.addEventListener('click', onClick);
        return d;
    }

    // Keep clicks and scrolling on the GUI from also reaching the game.
    function shield(node) {
        ['mousedown', 'wheel', 'touchstart'].forEach(function (type) {
            node.addEventListener(type, function (e) { e.stopPropagation(); });
        });
    }

    function buildUi() {
        if (ui) return;
        var base = 'position:fixed;z-index:' + Z_INDEX + ';font:13px/1.35 Consolas,monospace;' +
            'color:#eee;user-select:none;cursor:default;';

        var tab = button(document.body, base + 'left:6px;top:6px;background:rgba(0,0,0,.55);',
            'FHX', function () { togglePanel(); });
        // Tall enough that one inspector card fits under the buttons without scrolling.
        var panel = el(document.body, base + 'left:6px;top:36px;width:300px;max-height:calc(100vh - 62px);' +
            'overflow-y:auto;background:rgba(15,15,18,.93);border:1px solid #555;' +
            'border-radius:5px;padding:8px;display:none;');

        var rows = {};
        TOGGLES.forEach(function (t) {
            rows[t[0]] = button(panel, 'margin-bottom:4px;white-space:pre;', '',
                function () { set(t[0], undefined, t[1]); });
        });
        button(panel, 'margin-bottom:4px;background:#345;', 'Heal party now   (Home)',
            function () { heal(); say('Party healed'); });
        button(panel, 'margin-bottom:4px;background:#345;', 'Give 10 silver + 10 lucky coins', giveCoins);
        var infoButton = button(panel, 'background:#333;', '', function () {
            S.info = !S.info;
            render();
        });
        var mapButton = button(panel, 'margin-top:4px;background:#333;', '', toggleMap);
        var info = el(panel, '');
        el(panel, 'color:#888;font-size:11px;margin-top:6px;', 'End: show/hide this panel');

        var toast = el(document.body, base + 'right:8px;top:6px;background:rgba(0,0,0,.6);' +
            'padding:3px 8px;border-radius:3px;pointer-events:none;display:none;');

        shield(tab);
        shield(panel);
        ui = { tab: tab, panel: panel, rows: rows, infoButton: infoButton, info: info, toast: toast,
            mapButton: mapButton, map: buildMap(base) };
        render();
    }

    // When the engine starts, it sets the z-index of every element already on
    // the page to 0, and gives its own canvas 1. This file loads before that,
    // so the panel ended up behind the game's picture. Put ours back on top
    // once the engine has finished.
    function raiseUi() {
        if (!ui) return;
        [ui.tab, ui.panel, ui.toast, ui.map.box].forEach(function (node) { node.style.zIndex = Z_INDEX; });
    }

    var _graphicsInitialize = Graphics.initialize;
    Graphics.initialize = function () {
        _graphicsInitialize.apply(this, arguments);
        raiseUi();
    };

    function render() {
        if (!ui) return;
        TOGGLES.forEach(function (t) {
            var row = ui.rows[t[0]], on = S[t[0]];
            row.textContent = (on ? '[ON]  ' : '[off] ') + t[1] + '  (' + t[2] + ')';
            row.style.background = on ? '#2e6b3a' : '#333';
        });
        ui.infoButton.textContent = (S.info ? 'Hide' : 'Show') + ' inspector';
        ui.mapButton.textContent = (S.map ? 'Hide' : 'Show') + ' map  (Tab)';
        renderInspector();
        renderMap();
    }

    function togglePanel() {
        buildUi();
        ui.panel.style.display = ui.panel.style.display === 'none' ? 'block' : 'none';
        render();
    }

    function toggleMap() {
        buildUi();
        S.map = !S.map;
        render();
    }

    function say(msg) {
        buildUi();
        ui.toast.textContent = msg;
        ui.toast.style.display = 'block';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { ui.toast.style.display = 'none'; }, 2000);
    }

    function onOff(b) { return b ? 'ON' : 'off'; }

    //-------------------------------------------------------------------------
    // Inspector: one card per party member
    //-------------------------------------------------------------------------
    var NO_PARTY = 'Load or start a game to see the party.';

    // An infection is the one state with a number behind it. The game keeps a
    // count for each character and limb in these variables (actor id: variable
    // id), adds 1 on a room change while the state is on, and kills at 7.
    var INFECTION_DEATH = 7;
    var INFECTION_COUNTS = {
        55: { 1: 241, 2: 242, 3: 243, 4: 244, 5: 245, 6: 246, 7: 247, 8: 248, 9: 249, 11: 250 },  // leg
        56: { 1: 230, 2: 231, 3: 232, 4: 233, 5: 234, 6: 235, 7: 236, 8: 237, 9: 238, 11: 239 }   // arm
    };

    // null for a state, or a character, that the game keeps no count for.
    function infectionCount(actorId, stateId) {
        var variableId = (INFECTION_COUNTS[stateId] || {})[actorId];
        return variableId ? $gameVariables.value(variableId) : null;
    }

    // What the inspector shows, as plain data. Body and Mind are the game's own
    // names for HP and MP. Hunger is the number the game's menu prints: the
    // experience still missing for the next level.
    function partyInfo() {
        var every = $gameParty.inBattle() ? 'turn' : null;
        return $gameParty.members().map(function (a) {
            // Poison and bleeding: the engine's own sum for the next 20th step
            // or battle turn. It never takes the last point of Body, and god
            // mode blocks it like any other damage.
            var drain = S.god ? 0 : -Math.max(Math.floor(a.mhp * a.hrg), -a.maxSlipDamage());
            var bars = [
                { label: TextManager.hp, value: a.hp, max: a.mhp, color: '#b5423c' },
                { label: TextManager.mp, value: a.mp, max: a.mmp, color: '#3f73b8' }
            ];
            var span = a.nextLevelExp() - a.currentLevelExp();
            if (!a.isMaxLevel() && span > 0) {
                bars.push({ label: 'Hunger', value: a.nextRequiredExp(), max: span, color: '#b98a2c' });
            }
            return {
                id: a.actorId(),
                name: a.name(),
                job: a.currentClass().name,
                exp: a.currentExp(),
                level: a.level,
                bars: bars,
                drain: drain > 0 ? drain : 0,
                every: every || a.stepsForTurn() + ' steps',
                states: a.states().map(function (s) {
                    // "Heal party now" removes these: the injury guard's list, and knockout.
                    var healed = s.id === KNOCKOUT || injuryStates.indexOf(s.id) >= 0;
                    return { id: s.id, name: s.name, healed: healed, count: infectionCount(a.actorId(), s.id) };
                })
            };
        });
    }

    function drainText(p) {
        return 'Losing ' + p.drain + ' ' + TextManager.hp + ' every ' + p.every;
    }

    // The same thing as text, with the raw numbers, for FHX.dump().
    function inspectorText() {
        if (!inGame()) return NO_PARTY;
        return partyInfo().map(function (p) {
            var lines = [p.name + '  (' + p.job + ', actor ' + p.id + ', EXP ' + p.exp + ', Lv ' + p.level + ')'];
            p.bars.forEach(function (b) {
                lines.push('  ' + (b.label + '        ').slice(0, 8) + b.value + ' / ' + b.max);
            });
            if (p.drain) lines.push('  ' + drainText(p));
            if (p.states.length) {
                lines.push('  States  ' + p.states.map(function (s) {
                    return s.id + ' ' + s.name + (s.count === null ? '' : ' (' + s.count + ' of ' + INFECTION_DEATH + ')');
                }).join(', '));
            }
            return lines.join('\n');
        }).join('\n');
    }

    //-------------------------------------------------------------------------
    // Inspector: the gods
    //
    // The game keeps a level for each god and shows it only as rings on the
    // Hexen table. For the first three it also keeps a prayer count, which it
    // never shows. A count that reaches 3 gives one level, once for each god.
    //-------------------------------------------------------------------------
    var PRAYERS_FOR_A_LEVEL = 3;

    // level, prayers: variable ids. given: the switch the game turns on when
    // prayer has paid out its one level. opens: the skills each level opens at
    // the Hexen table, level 1 first.
    var GODS = [
        { name: 'Gro-goroth', level: 162, prayers: 35, given: 2169,
          opens: ['Blood golem, Pyromancy trick', 'Necromancy, Hurting', 'Black orb'] },
        { name: 'Sylvian', level: 163, prayers: 36, given: 2170,
          opens: ['Pheromones, Loving whispers', 'Healing whispers'] },
        { name: 'Alll-mer', level: 164, prayers: 37, given: 2172,
          opens: ['Blood portal'] },
        { name: 'God of the Depths', level: 165,
          opens: ['Mastery over insects, Needle worms', 'Locust swarm, Flock of crows'] }
    ];

    // The five ritual circles, each drawn on five tiles. owner: the switch that
    // marks the circle for each of the first three gods, in the order above.
    // closed: the switches that take the prayer menu away, because the circle
    // is used up or something was sacrificed on it. The game does not treat
    // the five tiles alike: a switch under `some` closes only the tiles listed
    // after it (0 to 4), and the other tiles still answer.
    var CIRCLE_TILES = 5;
    var CIRCLES = [
        { place: 'Level 1 - Entrance',  owner: [406, 407, 408],
          closed: [152, 154, 396, 397, 409, 856], some: { 478: [1] } },
        { place: 'Level 5 - Mines',     owner: [481, 480, 479],
          closed: [472, 473, 474, 475, 476, 857], some: { 477: [1] } },
        { place: 'Level 7 - Catacombs', owner: [490, 489, 488],
          closed: [482, 483, 484, 485, 486, 858], some: { 487: [1] } },
        { place: 'Grand library',       owner: [2054, 2055, 2053],
          closed: [2046, 2047, 2048, 2049, 2051], some: { 2050: [2, 3], 2052: [0, 1, 2] } },
        { place: 'Tower of Endless',    owner: [2454, 2453, 2452],
          closed: [2445, 2446, 2447, 2448, 2449], some: { 2450: [0, 1, 2, 4], 2451: [2, 3] } }
    ];

    // The other places that add 1 to a god's prayers, once each. used: the
    // switch the game turns on afterwards. free, after: what a prayer there
    // does before and after that. Two of the statues take prayers away once
    // they have been used.
    var SHRINES = [
        { name: 'Gro-goroth statue', place: 'Ma\'habre - Center square', used: 1396,
          free: 'Praying to Gro-goroth adds 1. Praying to another god takes 1 from that god.',
          after: 'Used. Praying to Gro-goroth here again takes 1 away.' },
        { name: 'Sylvian statue', place: 'Level 4 - Caverns', used: 1397,
          free: 'Praying to Sylvian adds 1. Praying to another god takes 1 from that god.',
          after: 'Used. Any prayer here now takes 1 from the god you name.' },
        { name: 'Alll-mer statue', place: 'Level 1 - Backyard', used: 2171,
          free: 'Praying to Alll-mer adds 1. Other prayers here do nothing.',
          after: 'Used. Nothing more happens here.' },
        { name: 'Nailed man', place: 'Level 1 - Inner hall', used: 2043,
          free: 'Sacrificing him adds 1 for Alll-mer.',
          after: 'Used.' }
    ];

    // The common event that the tiles of each circle call, circle 1 first.
    var CIRCLE_EVENTS = [48, 71, 72, 201, 233];

    // What the Gods card shows, as plain data.
    function godsInfo() {
        return {
            gods: GODS.map(function (g) {
                return {
                    name: g.name,
                    level: $gameVariables.value(g.level),
                    opens: g.opens,
                    // null for the god the game keeps no count for
                    prayers: g.prayers ? $gameVariables.value(g.prayers) : null,
                    given: g.given ? $gameSwitches.value(g.given) : false
                };
            }),
            circles: CIRCLES.map(function (c, i) {
                var owner = null;
                c.owner.forEach(function (id, n) { if ($gameSwitches.value(id)) owner = GODS[n].name; });
                var shut = {};
                Object.keys(c.some).forEach(function (id) {
                    if ($gameSwitches.value(Number(id))) c.some[id].forEach(function (tile) { shut[tile] = true; });
                });
                var all = c.closed.some(function (id) { return $gameSwitches.value(id); });
                return {
                    number: i + 1,
                    place: c.place,
                    owner: owner,
                    // how many of the five tiles no longer offer a prayer
                    shut: all ? CIRCLE_TILES : Object.keys(shut).length
                };
            }),
            shrines: SHRINES.map(function (s) {
                var used = $gameSwitches.value(s.used);
                return { name: s.name, place: s.place, used: used, does: used ? s.after : s.free };
            })
        };
    }

    // '' once a god has no higher level that opens anything.
    function nextLevelText(g) {
        var next = g.level >= 0 ? g.opens[g.level] : null;
        return next ? 'level ' + (g.level + 1) + ' opens ' + next : '';
    }

    // The same thing as text, for FHX.dump().
    function godsText() {
        var info = godsInfo();
        var lines = ['Gods'];
        info.gods.forEach(function (g) {
            var parts = ['level ' + g.level];
            if (g.given) parts.push('prayer level given');
            else if (g.prayers !== null) parts.push('prayers ' + g.prayers + ' of ' + PRAYERS_FOR_A_LEVEL);
            if (nextLevelText(g)) parts.push(nextLevelText(g));
            lines.push('  ' + g.name + '  ' + parts.join('; '));
        });
        lines.push('  Circles  ' + info.circles.map(function (c) {
            return c.number + ' ' + (c.owner || 'free') + (c.shut === CIRCLE_TILES ? ' (closed)' :
                c.shut ? ' (' + c.shut + ' of ' + CIRCLE_TILES + ' tiles closed)' : '');
        }).join(', '));
        lines.push('  Once each  ' + info.shrines.map(function (s) {
            return s.name + ' ' + (s.used ? 'used' : 'free');
        }).join(', '));
        return lines.join('\n');
    }

    function dumpText() {
        var party = inspectorText();
        return inGame() ? party + '\n' + godsText() : party;
    }

    function percent(value, max) {
        return max > 0 ? Math.max(0, Math.min(100, Math.round(100 * value / max))) : 0;
    }

    function card(parent, p) {
        var box = el(parent, 'margin-top:6px;padding:6px 8px 7px;background:#1b1d22;' +
            'border:1px solid #3a3d45;border-radius:4px;');

        var head = el(box, 'display:flex;align-items:baseline;margin-bottom:2px;');
        el(head, 'flex:1;color:#fff;font-weight:bold;white-space:nowrap;overflow:hidden;' +
            'text-overflow:ellipsis;', p.name);
        // A renamed character still shows what it is. The number is the actor id.
        el(head, 'margin-left:8px;color:#8a8f99;font-size:11px;white-space:nowrap;',
            (p.job !== p.name ? p.job + ' ' : '') + '#' + p.id);
        head.title = 'Actor ' + p.id + ', EXP ' + p.exp + ', level ' + p.level;

        p.bars.forEach(function (b) {
            var row = el(box, 'display:flex;align-items:center;margin-top:3px;font-size:12px;');
            el(row, 'width:50px;color:#aab;', b.label);
            var track = el(row, 'flex:1;height:8px;background:#383b42;border-radius:4px;overflow:hidden;');
            el(track, 'height:100%;background:' + b.color + ';width:' + percent(b.value, b.max) + '%;');
            el(row, 'width:66px;text-align:right;', b.value + ' / ' + b.max);
        });

        if (p.drain) {
            var drain = el(box, 'margin-top:5px;font-size:11px;color:#e39a8f;', drainText(p));
            drain.title = 'Poison and bleeding. They stop at 1 ' + TextManager.hp +
                '. Bleeding also takes 1 about every 8 seconds on most maps.';
        }

        if (!p.states.length) return;
        var tags = el(box, 'display:flex;flex-wrap:wrap;margin-top:4px;');
        p.states.forEach(function (s) {
            var counted = s.count !== null;
            // One short of the end: the next room change that counts is the last.
            var last = counted && s.count >= INFECTION_DEATH - 1;
            var tag = el(tags, 'margin:3px 4px 0 0;padding:1px 7px;border-radius:9px;font-size:11px;' +
                (last ? 'background:#c22f2f;color:#fff;font-weight:bold;' :
                    s.healed ? 'background:#5c2626;color:#ffd0d0;' : 'background:#34373f;color:#cdd3e0;'),
                s.name + (counted ? ' ' + s.count + '/' + INFECTION_DEATH : ''));
            tag.title = 'State ' + s.id + (s.healed ? ' (Heal party now removes it)' : '') +
                (counted ? '. Goes up 1 on a room change, and kills at ' + INFECTION_DEATH + '.' : '');
        });
    }

    var TAG = 'margin:3px 4px 0 0;padding:1px 7px;border-radius:9px;font-size:11px;';
    var TAG_PLAIN = 'background:#34373f;color:#cdd3e0;';
    var TAG_OFF = 'background:#2a2c32;color:#7d828c;';
    var TAG_DONE = TAG_OFF + 'text-decoration:line-through;';

    function godsCard(parent, info) {
        var box = el(parent, 'margin-top:6px;padding:6px 8px 7px;background:#1b1d22;' +
            'border:1px solid #3a3d45;border-radius:4px;');
        el(box, 'color:#fff;font-weight:bold;margin-bottom:2px;', 'Gods');

        info.gods.forEach(function (g) {
            var row = el(box, 'display:flex;align-items:baseline;margin-top:3px;font-size:12px;');
            el(row, 'flex:1;color:#aab;white-space:nowrap;', g.name);
            el(row, 'width:52px;', 'level ' + g.level);
            // Below zero is a prayer said to the wrong god at a circle or a statue.
            el(row, 'width:84px;text-align:right;white-space:nowrap;' +
                (g.given ? 'color:#7fbf8a;' : g.prayers < 0 ? 'color:#e39a8f;' : ''),
                g.given ? 'prayers done' : g.prayers === null ? '' : 'prayers ' + g.prayers + '/' + PRAYERS_FOR_A_LEVEL);
            row.title = 'At the Hexen table: ' + g.opens.map(function (skills, i) {
                return 'level ' + (i + 1) + ' opens ' + skills;
            }).join('; ') + '. ' +
                (g.given ? 'Prayer has given its one level. More prayers do nothing.' :
                    g.prayers === null ? 'Prayer does nothing for this god.' :
                        'Prayers give one level, at ' + PRAYERS_FOR_A_LEVEL + '.');
        });

        el(box, 'margin-top:6px;color:#8a8f99;font-size:11px;', 'Ritual circles');
        var circles = el(box, 'display:flex;flex-wrap:wrap;');
        info.circles.forEach(function (c) {
            var closed = c.shut === CIRCLE_TILES, left = CIRCLE_TILES - c.shut;
            var tag = el(circles, TAG + (closed ? TAG_OFF : c.owner ? 'background:#2f4a6b;color:#d6e6ff;' : TAG_PLAIN),
                c.number + ' ' + (closed ? 'closed' : (c.owner || 'free') + (c.shut ? ' (' + left + ' tiles left)' : '')));
            tag.title = c.place + '. ' +
                (closed ? 'Used up: no prayer is offered here any more.' :
                    (c.shut ? c.shut + ' of its ' + CIRCLE_TILES + ' tiles no longer offer a prayer. The others still do. ' : '') +
                    (c.owner ? 'Belongs to ' + c.owner + '. Praying to ' + c.owner + ' again does nothing. ' +
                        'Praying to another god takes 1 from both.' :
                        'Free: a prayer here adds 1 for that god.'));
        });

        el(box, 'margin-top:6px;color:#8a8f99;font-size:11px;', 'Also a prayer, once each');
        var shrines = el(box, 'display:flex;flex-wrap:wrap;');
        info.shrines.forEach(function (s) {
            var tag = el(shrines, TAG + (s.used ? TAG_DONE : TAG_PLAIN), s.name);
            tag.title = s.place + '. ' + s.does;
        });
    }

    function renderInspector() {
        var view = !S.info ? '' : inGame() ? partyInfo() : NO_PARTY;
        var gods = S.info && inGame() ? godsInfo() : null;
        var key = JSON.stringify([view, gods]);
        if (key === ui.infoKey) return;   // nothing changed: keep the cards, so a tooltip stays up
        ui.infoKey = key;
        ui.info.textContent = '';
        if (typeof view !== 'string') view.forEach(function (p) { card(ui.info, p); });
        else if (view) el(ui.info, 'margin-top:6px;color:#9aa;font-size:12px;', view);
        if (gods) godsCard(ui.info, gods);
    }

    // Live values while the inspector or the map is open (also during battles).
    setInterval(function () {
        if (!ui) return;
        if (S.info) renderInspector();
        if (S.map) renderMap();
    }, 250);

    //-------------------------------------------------------------------------
    // Map: the level you are standing on
    //
    // The game has no map screen. A level is a grid of tiles and a list of
    // events, and both are in memory while you are on it, so the map is drawn
    // from those. An event is read from the page the game has it on at this
    // moment, which is why an emptied chest or a beaten enemy drops off.
    //-------------------------------------------------------------------------
    // The engine's numbers for the event steps that matter here.
    var COMMON_EVENT = 117, GAIN_ITEM = 126, GAIN_WEAPON = 127, GAIN_ARMOR = 128,
        TRANSFER = 201, BATTLE = 301, SAVE_SCREEN = 352, GAME_OVER = 353;

    // kind, its name in the key, colour, drawn hollow. A later row is drawn
    // over an earlier one.
    var MARK_KINDS = [
        ['item',   'Item',           '#e3c044', false],
        ['save',   'Save',           '#6fcf7c', false],
        ['circle', 'Ritual circle',  '#b889f4', false],
        ['closed', 'Closed way out', '#58c4dd', true],
        ['exit',   'Way out',        '#58c4dd', false],
        ['fight',  'Fight',          '#e8554e', false]
    ];
    var MAP_GROUND = '#0c0d10';

    // How a page is started: 0 by pressing the button at it, 1 by stepping on
    // it, 2 by bumping into it. A page on 3 or 4 runs by itself.
    var STEP_ON = 1;
    var LEVEL_WITH_PLAYER = 1;   // a page's priority: "same as characters"
    var FLOOR = '1', WALL = '0';

    function onMap() { return inGame() && !!$dataMap && $gameMap.mapId() > 0; }

    // A step from one tile to the next needs both edges open: the one you
    // leave by and the one you arrive by. A tile is floor when at least one
    // step starts on it. The directions are the engine's: 2 down, 4 left,
    // 6 right, 8 up, and 10 minus a direction is the way back.
    function isFloor(x, y) {
        return [2, 4, 6, 8].some(function (d) {
            var x2 = $gameMap.roundXWithDirection(x, d), y2 = $gameMap.roundYWithDirection(y, d);
            return $gameMap.isValid(x2, y2) && $gameMap.isPassable(x, y, d) &&
                $gameMap.isPassable(x2, y2, 10 - d);
        });
    }

    // One string per row, FLOOR or WALL for each tile. Worked out again only
    // when the level changes or one of its tile-shaped events does: the game
    // counts those as tiles, so one of them can open or close a way.
    var floor = { key: '', rows: [] };

    function floorRows() {
        var key = JSON.stringify([$gameMap.mapId(), $gameMap.tilesetId(),
            ($gameMap.tileEvents || []).map(function (e) { return [e.x, e.y, e.tileId()]; })]);
        if (key !== floor.key) {
            floor.key = key;
            floor.rows = [];
            for (var y = 0; y < $gameMap.height(); y++) {
                var row = '';
                for (var x = 0; x < $gameMap.width(); x++) row += isFloor(x, y) ? FLOOR : WALL;
                floor.rows.push(row);
            }
        }
        return floor.rows;
    }

    function isGain(c) {
        return (c.code === GAIN_ITEM || c.code === GAIN_WEAPON || c.code === GAIN_ARMOR) &&
            c.parameters[1] === 0;   // 0 adds, 1 takes away
    }

    // [id, add or take, 0 for a fixed amount, the amount]
    function gainText(c) {
        var table = c.code === GAIN_ITEM ? $dataItems : c.code === GAIN_WEAPON ? $dataWeapons : $dataArmors;
        var p = c.parameters, item = table[p[0]];
        var name = item && item.name ? item.name : 'item ' + p[0];
        return p[2] === 0 && p[3] > 1 ? name + ' x' + p[3] : name;
    }

    // The game's random loot is in common events such as RANDOM MINOR ITEM,
    // which a chest calls. Any common event that hands over an item counts,
    // unless it also moves the player or ends the game: that one is a death,
    // not a find. id: the name to show.
    var lootEvents = null;

    function lootEvent(id) {
        if (!lootEvents) {
            lootEvents = {};
            $dataCommonEvents.forEach(function (ce) {
                if (!ce) return;
                var gives = ce.list.some(isGain);
                var leaves = ce.list.some(function (c) { return c.code === TRANSFER || c.code === GAME_OVER; });
                if (gives && !leaves) lootEvents[ce.id] = ce.name.replace(/_/g, ' ').toLowerCase();
            });
        }
        return lootEvents[id];
    }

    function mapName(id) {
        var info = $dataMapInfos[id];
        return info && info.name ? info.name : 'map ' + id;
    }

    function add(list, text) { if (list.indexOf(text) < 0) list.push(text); }

    // Where a "transfer player" step leads. [0 for a named place, map id, x, y]
    function exitName(p) {
        return p[0] !== 0 ? 'a place picked as you play' :
            p[1] === $gameMap.mapId() ? 'another part of this level' : mapName(p[1]);
    }

    // What pressing or walking into an event would do, read from the page it
    // is on now. null when it is none of the things the map shows.
    function markFor(event) {
        // On no page, erased, or on a page that runs by itself: nothing to walk up to.
        if (!event.isTriggerIn([0, 1, 2])) return null;
        var fights = [], exits = [], gives = [], circle = 0, save = false;
        event.list().forEach(function (c) {
            var p = c.parameters;
            if (c.code === BATTLE) {
                // [0 for a named group, its id]
                add(fights, p[0] === 0 && $dataTroops[p[1]] ? $dataTroops[p[1]].name : 'a group picked as you play');
            } else if (c.code === TRANSFER) {
                add(exits, exitName(p));
            } else if (isGain(c)) {
                add(gives, gainText(c));
            } else if (c.code === COMMON_EVENT) {
                if (CIRCLE_EVENTS.indexOf(p[0]) >= 0) circle = CIRCLE_EVENTS.indexOf(p[0]) + 1;
                else if (lootEvent(p[0])) add(gives, lootEvent(p[0]));
            } else if (c.code === SAVE_SCREEN) {
                save = true;
            }
        });
        var parts = [];
        if (fights.length) parts.push('Fight: ' + fights.join(', '));
        if (exits.length) parts.push('Leads to: ' + exits.join(', '));
        if (circle) parts.push('Ritual circle ' + circle);
        if (save) parts.push('Save point');
        if (gives.length) parts.push('Can give: ' + gives.join(', '));
        if (!parts.length) return null;
        return {
            id: event.eventId(),
            x: event.x,
            y: event.y,
            kind: fights.length ? 'fight' : exits.length ? 'exit' : circle ? 'circle' : save ? 'save' : 'item',
            fights: fights,
            exits: exits,
            gives: gives,
            circle: circle,
            save: save,
            text: parts.join('. ')
        };
    }

    // A way out that is closed now: the event is on a page that does none of
    // the above, or on no page, but it has another page that sends the
    // player somewhere when pressed or stepped on. A shut door is like this:
    // opening it turns a switch on, and only the page that needs that switch
    // leads anywhere. A page with a fight on it does not count:
    // that is an enemy dragging you off, not a door.
    // Returns the mark, and the page that leads somewhere.
    function closedExit(event) {
        var now = event.page(), exits = [], leads = null;
        event.event().pages.forEach(function (page) {
            if (page === now || page.trigger > STEP_ON) return;
            if (page.list.some(function (c) { return c.code === BATTLE; })) return;
            page.list.forEach(function (c) {
                if (c.code !== TRANSFER) return;
                add(exits, exitName(c.parameters));
                leads = leads || page;
            });
        });
        if (!leads) return null;
        return {
            page: leads,
            mark: {
                id: event.eventId(),
                x: event.x,
                y: event.y,
                kind: 'closed',
                fights: [],
                exits: exits,
                gives: [],
                circle: 0,
                save: false,
                text: 'Closed now. Leads to: ' + exits.join(', ')
            }
        };
    }

    function floorAt(rows, x, y) { return !!rows[y] && rows[y].charAt(x) === FLOOR; }

    // Would pressing the button towards this tile start an event that is on it?
    function answers(x, y) {
        return $gameMap.eventsXy(x, y).some(function (e) {
            return e.isNormalPriority() && e.isTriggerIn([0, 1, 2]) && e.list().length > 1;
        });
    }

    // Can the player set off an event at this spot, on this page? The game
    // keeps spare events out in the walls, and those are left off the map.
    // The engine's rules: an event level with the player is started from the
    // tile in front of it, or from one tile further back when the tile
    // between them is a counter with nothing on it that answers first. Any
    // other event is started by standing on it.
    function inReach(rows, x, y, page, leadsOut) {
        if (floorAt(rows, x, y)) return true;
        // The exception: a door can walk the player through a wall and onto
        // an event that starts when stepped on, and that event is the real
        // way out. So a way out of that kind is shown wherever it is.
        if (leadsOut && page.trigger === STEP_ON) return true;
        if (page.priorityType !== LEVEL_WITH_PLAYER) return false;
        return [2, 4, 6, 8].some(function (d) {
            var x1 = $gameMap.roundXWithDirection(x, d), y1 = $gameMap.roundYWithDirection(y, d);
            if (floorAt(rows, x1, y1)) return true;
            return $gameMap.isCounter(x1, y1) && !answers(x1, y1) &&
                floorAt(rows, $gameMap.roundXWithDirection(x1, d), $gameMap.roundYWithDirection(y1, d));
        });
    }

    // The map as plain data. FHX.map() returns this.
    function mapInfo() {
        var rows = floorRows(), marks = [];
        $gameMap.events().forEach(function (event) {
            var mark = markFor(event), page = event.page();
            if (!mark) {
                var closed = closedExit(event);
                if (!closed) return;
                mark = closed.mark;
                page = closed.page;
            }
            if (inReach(rows, event.x, event.y, page, mark.exits.length > 0)) marks.push(mark);
        });
        return {
            id: $gameMap.mapId(),
            name: mapName($gameMap.mapId()),
            title: $gameMap.displayName(),
            width: $gameMap.width(),
            height: $gameMap.height(),
            floor: rows,
            player: { x: $gamePlayer.x, y: $gamePlayer.y },
            marks: marks
        };
    }

    //-------------------------------------------------------------------------
    // Map: drawing it
    //-------------------------------------------------------------------------
    var NO_MAP = 'Load or start a game to see the map.';
    var MAP_HINT = 'Hover a mark to see what it is.';
    var MAP_MIN_WIDTH = 230;

    function buildMap(base) {
        var box = el(document.body, base + 'right:8px;top:36px;background:rgba(15,15,18,.93);' +
            'border:1px solid #555;border-radius:5px;padding:8px;display:none;');
        var title = el(box, 'color:#fff;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;');
        var canvas = document.createElement('canvas');
        canvas.style.cssText = 'display:block;margin:6px auto 0;';
        box.appendChild(canvas);
        var key = el(box, 'display:flex;flex-wrap:wrap;margin-top:4px;font-size:11px;color:#cdd3e0;');
        var hint = el(box, 'margin-top:5px;min-height:30px;font-size:11px;color:#9aa;white-space:normal;');
        // mouse: where the mouse is over the picture, so the line under it can
        // be written again when the map is redrawn with the mouse held still.
        var map = { box: box, title: title, canvas: canvas, key: key, hint: hint,
            info: null, view: null, tile: 0, drawn: '', mouse: null };
        canvas.addEventListener('mousemove', function (e) {
            map.mouse = [e.clientX, e.clientY];
            hint.textContent = hoverText();
        });
        canvas.addEventListener('mouseleave', function () {
            map.mouse = null;
            hint.textContent = hoverText();
        });
        shield(box);
        return map;
    }

    // Most levels use only the middle of their grid. This is the part with
    // anything in it: the floor, the marks and you, and one tile around them.
    function usedPart(info) {
        var x0 = info.player.x, x1 = x0, y0 = info.player.y, y1 = y0;
        function take(x, y) {
            x0 = Math.min(x0, x); x1 = Math.max(x1, x);
            y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        info.floor.forEach(function (row, y) {
            if (row.indexOf(FLOOR) < 0) return;
            take(row.indexOf(FLOOR), y);
            take(row.lastIndexOf(FLOOR), y);
        });
        info.marks.forEach(function (m) { take(m.x, m.y); });
        x0 = Math.max(0, x0 - 1); x1 = Math.min(info.width - 1, x1 + 1);
        y0 = Math.max(0, y0 - 1); y1 = Math.min(info.height - 1, y1 + 1);
        return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
    }

    // The tile size in pixels: as big as fits beside the panel, from 2 to 12.
    function tileSize(view) {
        var panelOpen = ui.panel.style.display !== 'none';
        var roomX = window.innerWidth - 40 - (panelOpen ? 320 : 0);
        var roomY = window.innerHeight - 170;   // the title, the key and two lines of text
        return Math.max(2, Math.min(12, Math.floor(Math.min(roomX / view.width, roomY / view.height))));
    }

    // A mark is a little smaller than its tile, so two side by side stay
    // apart, but never under 5 pixels.
    function markSize(tile) { return Math.max(tile - 2, 5); }

    function drawMap(info, view, tile) {
        var canvas = ui.map.canvas;
        canvas.width = view.width * tile;
        canvas.height = view.height * tile;
        var g = canvas.getContext('2d');
        g.fillStyle = MAP_GROUND;
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.translate(-view.x * tile, -view.y * tile);   // from here on, draw in the level's own tiles

        // One rectangle for each run of floor in a row.
        g.fillStyle = '#5a5f6b';
        info.floor.forEach(function (row, y) {
            var start = -1;
            for (var x = 0; x <= row.length; x++) {
                var isFloorTile = row.charAt(x) === FLOOR;
                if (isFloorTile && start < 0) start = x;
                if (!isFloorTile && start >= 0) {
                    g.fillRect(start * tile, y * tile, (x - start) * tile, tile);
                    start = -1;
                }
            }
        });

        // A square centred on its tile, with a dark edge so it shows on any ground.
        // A hollow one keeps only its rim.
        function square(x, y, size, colour, hollow) {
            var left = Math.round((x + 0.5) * tile - size / 2), top = Math.round((y + 0.5) * tile - size / 2);
            g.fillStyle = '#000';
            g.fillRect(left - 1, top - 1, size + 2, size + 2);
            g.fillStyle = colour;
            g.fillRect(left, top, size, size);
            if (!hollow) return;
            var rim = Math.max(1, Math.round(size / 4));
            g.fillStyle = MAP_GROUND;
            g.fillRect(left + rim, top + rim, size - 2 * rim, size - 2 * rim);
        }
        var size = markSize(tile);
        MARK_KINDS.forEach(function (kind) {
            info.marks.forEach(function (m) { if (m.kind === kind[0]) square(m.x, m.y, size, kind[2], kind[3]); });
        });

        // You: a white square with a ring round it, to find at a glance.
        square(info.player.x, info.player.y, size + 2, '#fff');
        g.strokeStyle = '#fff';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc((info.player.x + 0.5) * tile, (info.player.y + 0.5) * tile, size + 4, 0, 2 * Math.PI);
        g.stroke();
    }

    function keyEntry(colour, text, hollow) {
        var entry = el(ui.map.key, 'display:flex;align-items:center;margin:2px 10px 0 0;white-space:nowrap;');
        el(entry, 'margin-right:4px;' + (hollow ?
            'width:6px;height:6px;border:2px solid ' + colour + ';background:' + MAP_GROUND + ';' :
            'width:8px;height:8px;border:1px solid #000;background:' + colour + ';'));
        el(entry, '', text);
    }

    // What is under the mouse: the nearest mark within reach, and any other
    // mark on the same tile.
    function hoverText() {
        var map = ui.map;
        if (!map.info || !map.mouse) return MAP_HINT;
        var box = map.canvas.getBoundingClientRect();
        var x = (map.mouse[0] - box.left) / map.tile + map.view.x - 0.5;
        var y = (map.mouse[1] - box.top) / map.tile + map.view.y - 0.5;
        var reach = markSize(map.tile) / map.tile / 2 + 0.5;
        var best = null, bestGap = reach;
        map.info.marks.forEach(function (m) {
            var gap = Math.max(Math.abs(m.x - x), Math.abs(m.y - y));
            if (gap <= bestGap) { best = m; bestGap = gap; }
        });
        if (!best) return MAP_HINT;
        return '(' + best.x + ', ' + best.y + ') ' + map.info.marks.filter(function (m) {
            return m.x === best.x && m.y === best.y;
        }).map(function (m) { return m.text; }).join(' / ');
    }

    function renderMap() {
        var map = ui.map;
        map.box.style.display = S.map ? 'block' : 'none';
        if (!S.map) return;
        // Between two levels the game has the new tiles but still the old
        // events. Wait until the screen it is opening has started.
        var info = onMap() && SceneManager.isCurrentSceneStarted() ? mapInfo() : null;
        var view = info ? usedPart(info) : null;
        var tile = info ? tileSize(view) : 0;
        var drawn = JSON.stringify([info, tile]);
        if (drawn === map.drawn) return;   // nothing changed
        map.drawn = drawn;
        map.info = info;
        map.view = view;
        map.tile = tile;
        map.key.textContent = '';
        map.canvas.style.display = info ? 'block' : 'none';
        if (!info) {
            map.box.style.width = MAP_MIN_WIDTH + 'px';
            map.title.textContent = 'Map';
            map.hint.textContent = NO_MAP;
            return;
        }
        map.box.style.width = Math.max(view.width * tile, MAP_MIN_WIDTH) + 'px';
        // The name the level shows on screen, then the game's working name for it.
        map.title.textContent = info.title ? info.title + '  (' + info.name + ')' : info.name;
        map.title.title = 'Map ' + info.id + ', ' + info.width + ' by ' + info.height + ' tiles';
        drawMap(info, view, tile);
        keyEntry('#fff', 'You');
        MARK_KINDS.slice().reverse().forEach(function (kind) {
            var count = info.marks.filter(function (m) { return m.kind === kind[0]; }).length;
            if (count) keyEntry(kind[2], kind[1] + ' ' + count, kind[3]);
        });
        map.hint.textContent = hoverText();
    }

    //-------------------------------------------------------------------------
    // Toggles + hotkeys
    //-------------------------------------------------------------------------
    function set(name, value, label) {
        S[name] = (value === undefined) ? !S[name] : !!value;
        if (name === 'god' && S.god) restoreHp();
        if (name === 'injury' && S.injury) clearInjuries();
        say(label + ': ' + onOff(S[name]));
        render();
        return S[name];
    }

    // The engine listens for keys on the same page, and some of ours are its
    // keys too: Insert is its cancel and menu key, Page Down fast-forwards
    // text, and the game's WASD layout gives End, Home and Delete jobs as
    // well. So we listen in the capture phase, which runs before the engine's
    // listener, and stop a key of ours from going any further. Every other key
    // is left alone.
    var HOME = 36, END = 35, TAB = 9;

    document.addEventListener('keydown', function (e) {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.keyCode === TAB && e.shiftKey) return;   // Shift+Tab is Steam's overlay
        var toggle = TOGGLES.filter(function (t) { return t[3] === e.keyCode; })[0];
        if (!toggle && e.keyCode !== HOME && e.keyCode !== END && e.keyCode !== TAB) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;   // a held key acts once, and its repeats stay ours
        if (toggle) set(toggle[0], undefined, toggle[1]);
        else if (e.keyCode === HOME) { heal(); say('Party healed'); }
        else if (e.keyCode === TAB) toggleMap();
        else togglePanel();
    }, true);

    buildUi();

    //-------------------------------------------------------------------------
    // Console API
    //-------------------------------------------------------------------------
    window.FHX = {
        state: S,
        god:    function (v) { return set('god', v, 'God mode'); },
        injury: function (v) { return set('injury', v, 'Injury guard'); },
        hunger: function (v) { return set('hunger', v, 'Hunger lock'); },
        fear:   function (v) { return set('fear', v, 'Fear lock'); },
        noclip: function (v) { return set('noclip', v, 'No-clip'); },
        fast:   function (v) { return set('fast', v, 'Fast walk'); },
        light:  function (v) { return set('light', v, 'Full light'); },
        heal:   heal,
        coin:   function (v) { return set('coin', v, 'Win coin flips'); },
        items:  function (v) { return set('items', v, 'Infinite items'); },
        giveCoins: giveCoins,
        damage: function (v) { return set('damage', v, 'Damage x10'); },
        hit:    function (v) { return set('hit', v, 'Always hit'); },
        dump:   function () { var t = dumpText(); console.log(t); return t; },
        map:    function () { return onMap() ? mapInfo() : null; },
        setVar:    function (id, v) { $gameVariables.setValue(id, v); },
        setSwitch: function (id, v) { $gameSwitches.setValue(id, !!v); }
    };
})();
