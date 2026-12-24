# Interior

A private gallery for pictures of interiors. Glass cards spiral around a glass spine; new pictures are sorted into rooms in the background by Claude, using your own Claude plan. Everything stays on your computer, except that Claude sees a reduced copy of each picture while sorting it.

## Start

Needs [Node](https://nodejs.org) 23.6 or newer, and [Claude Code](https://claude.com/claude-code) signed in with a Claude plan.

```sh
npm install
cp .env.example .env    # then choose a passcode in .env
npm start
```

`npm start` prints the address for this computer, and an address and QR code for your phone.

No API key is needed, and one is never used: the server removes `ANTHROPIC_API_KEY` before it starts Claude. If Claude is missing, signed out or over its limit, pictures wait and are sorted later. If the server cannot find Claude Code, set `CLAUDE_PATH` in `.env`.

## On your phone

1. Connect the phone to the same Wi-Fi and scan the QR code.
2. Enter the passcode once.
3. For an icon on the home screen, use Share, then Add to Home Screen.

If the page does not load, the computer's firewall is probably blocking it. On a Mac, choose **Allow** when asked whether `node` may accept incoming connections, or allow it in System Settings, Network, Firewall, Options.

**Away from home**, use a private network such as [Tailscale](https://tailscale.com): install it on both devices, sign in to the same account, and open `http://<computer's Tailscale name>:8787`. Do not open a port on your router or use a public tunnel. The connection at home is plain HTTP, so only use it on a network you trust.

## Looking around

Scroll, drag or use the arrow keys to move along the spine; click the front picture to open it. The small squares in the menu switch to a plain grid, which is also what you get where 3D does not work. If the picture is not moving smoothly, the app lowers its own detail after a few seconds.

## Organising

```sh
npm run gallery -- help
```

lists, moves, renames and merges. Changes appear in the open app at once. Or open Claude Code in this folder and ask, for example "what do I have most of?" or "move the toy shelves to Misc". What you move by hand is never moved back, and Claude learns from your latest corrections.

## Where things are

| | |
|---|---|
| `data/library/` | your pictures, the database, backups and a trash folder; never committed |
| `server/` | server, sorting queue and command-line tool |
| `src/` | the app |
| `.claude/skills/gallery/` | how Claude Code should handle the gallery |

To back everything up, stop the app and copy `data/library/`.

## Development

`npm run dev` opens the app at http://localhost:5173, on this computer only. Add `?tune` for the visual settings panel, `?demo` for drawn stand-in pictures, or `?quality=0` to `4` to hold one level of detail. Credits are in [CREDITS.md](CREDITS.md).
