<a id="top"></a>

<div align="center">
  <img src="./docs/img/banner.svg" alt="Interior: a private gallery for rooms you love" width="100%"/>
</div>

# Interior

**Drop in pictures of rooms you love. Claude sorts them; you wander through them.**
Glass cards spiral around a glass spine with coral growing off it, on your own computer and on your phone.

![Node 23.6+](https://img.shields.io/badge/node-23.6%2B-376e6f?style=flat-square&labelColor=0a1117)
![React 19](https://img.shields.io/badge/react-19-da7b93?style=flat-square&labelColor=0a1117)
![three.js](https://img.shields.io/badge/three.js-custom%20shaders-376e6f?style=flat-square&labelColor=0a1117)
![API key: not needed](https://img.shields.io/badge/API%20key-not%20needed-da7b93?style=flat-square&labelColor=0a1117)

**[Quick start](#quick-start)** · [Look around](#look-around) · [On your phone](#on-your-phone) · [Organise](#organise) · [How it works](#how-it-works) · [Privacy](#privacy) · [Development](#development)

<div align="center">
  <img src="./docs/img/spiral.webp" alt="The spiral: a wide glass card reading Evening Light in front, more glass cards turning away around a glass spine with pink and teal coral" width="100%"/>
</div>

<div align="center">

| **8 rooms** | **500+ pictures** | **10 at a time** | **0 API keys** |
|:---:|:---:|:---:|:---:|
| to start with; rename, add or merge them | in one spiral, tested with 520 | sorted in the background while you browse | it uses the Claude plan you already have |

</div>

> [!NOTE]
> The lettered glass cards in these screenshots are samples from the app's demo mode. Your own photos go in their place. No real library is shown here, and none is in this repository.

## Quick start

You need [Node](https://nodejs.org) 23.6 or newer, and [Claude Code](https://claude.com/claude-code) signed in with a Claude plan.

**1. Get it**

```sh
git clone https://github.com/Lucialululu/interior-AI.git
cd interior-AI
npm install
```

**2. Choose a passcode**, 6 characters or more, in `.env`:

```sh
cp .env.example .env
```

**3. Start it**

```sh
npm start
```

It prints an address for this computer, and an address with a QR code for your phone. Open one, choose **Upload an image**, and drop in some pictures: JPEG, PNG, WebP or HEIC.

> [!TIP]
> Just curious? Run `npm run dev` and open <http://localhost:5173/?demo>. It shows sample cards, and needs no passcode, pictures or Claude.

## Look around

<table>
  <tr>
    <td width="50%"><img src="./docs/img/rooms.webp" alt="The list of rooms, with small glass cards wrapped around the spine"/></td>
    <td width="50%"><img src="./docs/img/picture.webp" alt="One picture, large, with its room, style, materials and colours beside it"/></td>
  </tr>
  <tr>
    <td><b>Pick a room.</b> Point at one and its pictures wrap around the spine. Choose it to fly in.</td>
    <td><b>Open a picture.</b> In the spiral every card is wide and filled by its photo; opened, you see the whole photo, with its room, tags and colours beside it. Edit or delete it there.</td>
  </tr>
  <tr>
    <td><img src="./docs/img/grid.webp" alt="All pictures in a plain grid"/></td>
    <td><img src="./docs/img/phone.webp" alt="The spiral and an open picture on a phone"/></td>
  </tr>
  <tr>
    <td><b>Prefer it plain?</b> The four squares in the menu switch to a grid. You also get it where 3D does not work.</td>
    <td><b>Take it with you.</b> The same gallery on your phone, uploads from the photo library included.</td>
  </tr>
</table>

| To | Do this |
|---|---|
| Move along the spine | scroll, drag, or use the arrow keys |
| Open the front picture | click it, or press Tab until **Open** appears, then Enter |
| Close it again | Escape, **Close**, or scroll on |
| Add pictures | drop them anywhere in the window |
| Erase deleted pictures | **Empty trash**, under the list of rooms |

If movement is not smooth, the app lowers its own detail after a few seconds. If your system asks for reduced motion, the camera flights become simple fades.

<div align="right"><a href="#top">Back to top ↑</a></div>

## On your phone

1. Connect the phone to the same Wi-Fi as the computer.
2. Scan the QR code that `npm start` prints.
3. Enter the passcode once.
4. For an icon on the home screen, use Share, then **Add to Home Screen**.

> [!IMPORTANT]
> If the page does not load, the computer's firewall is probably blocking it. On a Mac, choose **Allow** when asked whether `node` may accept incoming connections, or allow it in System Settings, Network, Firewall, Options.

**Away from home**, use a private network such as [Tailscale](https://tailscale.com). Install it on both devices, sign in to the same account, and open `http://<computer's Tailscale name>:8787`.

> [!WARNING]
> Do not open a port on your router or use a public tunnel. At home the connection is plain HTTP, so only use it on a network you trust.

## Organise

Living room, bedroom, dining room, kitchen, shelves, office, bathroom, and misc for the rest. Change a picture's room in the app, or do more from the terminal:

```sh
npm run gallery -- status                              # counts, and anything waiting
npm run gallery -- images shelves                      # what is in a room
npm run gallery -- add "Hallway" "Entrances, stairs"   # a new room; Claude reads the description
npm run gallery -- merge "Office" "Misc"               # move everything over, remove the first
npm run gallery -- import ~/Pictures/rooms             # add a whole folder
npm run gallery -- empty-trash --yes                   # erase deleted pictures for good
npm run gallery -- help                                # everything else
```

Or open Claude Code in this folder and just ask:

> *What do I have most of?*
>
> *Move the toy shelves to Misc.*

Changes appear in the open app at once.

> [!TIP]
> What you move by hand is never moved back, and Claude learns from your ten latest corrections.

<div align="right"><a href="#top">Back to top ↑</a></div>

## How it works

```mermaid
flowchart LR
  A([Your pictures]) --> B[Server<br/>on your computer]
  B --> C[(Originals, three sizes,<br/>colours, database)]
  B --> D[Queue<br/>up to 10 at a time]
  D --> E{{Claude Code<br/>your plan}}
  E -- room, title, tags --> F[Check the answer]
  F --> C
  C --> G([Spiral])
  C --> H([Grid])
```

- **Uploading never waits for sorting.** A picture can be looked at as soon as it is stored.
- **Unsure means Misc.** If Claude is less than half sure, the picture goes there for you to decide.
- **Claude away? Nothing is lost.** If it is missing, signed out or over its limit, pictures wait and are sorted later.

> [!NOTE]
> No API key is ever used. The server removes `ANTHROPIC_API_KEY` before it starts Claude, so sorting cannot be billed to an API account. If the server cannot find Claude Code, set `CLAUDE_PATH` in `.env`.

## Privacy

- Pictures, database and backups stay in `data/library/`, which git ignores.
- To sort a picture, Claude sees a copy of at most 1024 pixels, along with your room names, descriptions and counts, and the titles in your latest corrections. Nothing else leaves your computer.
- While sorting, Claude can read that batch of pictures and nothing else: no shell, no editing, no web.
- Deleted pictures move to `data/library/files/trash/` until you choose **Empty trash**. That erases the gallery's copies for good; the file you uploaded from, in Downloads or on your phone, is never touched.
- Other devices need your passcode.

> [!CAUTION]
> `data/library/` is the only copy of your gallery. To back it up, stop the app and copy that folder somewhere safe. Never commit it.

## Development

```sh
npm run dev         # http://localhost:5173, on this computer only
npm run typecheck
npm run build
```

| Add to the address | For |
|---|---|
| `?demo` | sample cards instead of your library |
| `?tune` | a panel with the visual settings |
| `?quality=0` to `4` | holding one level of detail |

| Folder | What is in it |
|---|---|
| [`src/`](src/) | the app: React, three.js, GSAP and custom shaders |
| [`server/`](server/) | server, sorting queue and command-line tool |
| [`.claude/skills/gallery/`](.claude/skills/gallery/) | how Claude Code should handle the gallery |
| [`scripts/`](scripts/) | builds the vertebra model and the font |

The mood owes a lot to [Active Theory](https://activetheory.net/work); none of their code or assets are used. Fonts and models are listed in [CREDITS.md](CREDITS.md).

<div align="right"><a href="#top">Back to top ↑</a></div>
