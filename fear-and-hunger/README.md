# Taking Fear & Hunger apart

A cheat plugin, a test bench and thirteen posts about [Fear & Hunger](https://store.steampowered.com/app/1002300/Fear__Hunger/), an offline single-player horror game by Miro Haverinen.

The game is for adults. The screenshots here show horror and blood, and nudity is blurred.

## Read

Start with [the overview](blog/00-start-here.md): a short picture tour with a link to each post.

## What's here

| | |
|---|---|
| [`blog/`](blog/) | The posts |
| [`FH_ExplorePlus.js`](FH_ExplorePlus.js) | The plugin |
| [`Install-FHExplore.ps1`](Install-FHExplore.ps1) | Puts the plugin into your game, and takes it out again |
| [`testbench/`](testbench/) | Scripts that run the game's own code in Node.js. [Post 5](blog/05-testing-outside-the-game.md) builds them step by step |
| [`screenshots/`](screenshots/) | Pictures from my own runs |

No game files are in this folder. You need your own copy of the game.

## Install the plugin

On Windows, in PowerShell, from this folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\Install-FHExplore.ps1
```

Windows won't run a downloaded script unless you ask like that. It covers this one run and changes no setting. The script is short, so read it first if you like.

It finds the game in your Steam libraries, keeps a copy of the game's `plugins.js` in a `backup` folder here, copies the plugin in and adds one line to that list. Then start the game and press End. If it can't find the game, tell it where:

```powershell
powershell -ExecutionPolicy Bypass -File .\Install-FHExplore.ps1 -GameDir "E:\Games\Fear & Hunger"
```

To take it out again:

```powershell
powershell -ExecutionPolicy Bypass -File .\Install-FHExplore.ps1 -Uninstall
```

That removes the plugin file and its one line, and leaves the rest of the list as it is. The copy in `backup` is there if you ever want the original file back by hand.

## Keys

| Key | What it does |
|---|---|
| End | Show or hide the plugin's panel |
| Home | Heal the party |
| Tab | Show or hide the map of the level you are on |
| F6 | God mode |
| F8 | Injury guard |
| F7 | Hunger lock |
| F10 | Fear lock |
| Insert | No-clip |
| Page Up | Fast walk |
| F11 | Full light |
| Delete | Win coin flips |
| Page Down | Infinite items |
| F9 | Always hit |
| F1 | Damage x10 |

Every switch is also a button on the panel.

The panel opens two views as well. The inspector shows the party's numbers, then each god's level and prayer count. The map draws the level you are on from what the game has in memory: the floor, the ways out, the fights and the things you can find. A hollow mark is a way out that is closed for now, such as a door you haven't opened yet.

## Run the test scripts

You need [Node.js](https://nodejs.org). Give each script the game's `www` folder:

```powershell
node testbench\attack.js "C:\Program Files (x86)\Steam\steamapps\common\Fear & Hunger\www"
```

## Not official

I have no connection to the game's makers. Fear & Hunger, with its art, text and names, belongs to its owner.
