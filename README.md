<h1 align="center">Neon Band</h1>

<p align="center">An animated status band for Claude Code: what Claude is doing, how much of your limits is left, and what it costs, in a neon city at night.</p>

<p align="center"><b>Version 1.3.0</b> · <a href="#changelog">What changed</a></p>

<p align="center">
  <img src="docs/demo.webp" width="900" alt="A window with a neon city at night as its background: moon, drifting clouds, a tower crane and a skyline in a pink glow. The view moves in on the band above the prompt while Claude works through a four-step plan. The girl talks, the crab reads, types and hammers, three baby crabs join it while three agents run, and the bars for limits, context, cache and Codex fill up.">
</p>

<p align="center"><sub>Recorded from the mod itself, with sample data.</sub></p>

Neon Band is a mod (plugin) for [Claude Code](https://claude.com/claude-code). It sits above the prompt in the desktop app. In the terminal, in VS Code and on the phone you get the same numbers as one line of text.

## Install

Run these two commands in Claude Code, one after the other:

```
/plugin marketplace add kuroamescript/neon-band
```

```
/plugin install neon-band@neon-band
```

Then start a new session.

## What it shows

- **Topic, plan and current step.** One blossom per plan step, filled when it is done, and below it what Claude is doing right now, such as `reading theme.ts`.
- **5-hour and weekly limit.** The white mark in the weekly bar is the level you would be at with even use. Below it is a forecast for the reset, or the time you will run out.
- **Context.** How full the chat is. The band warns you from 80%.
- **Cache.** How long the prompt cache stays warm. After that, your next message reads the whole chat again and uses up more of your limit.
- **Codex limit.** Only if you use the [Codex plugin](https://github.com/openai/codex-plugin-cc): how much of your Codex limit is used and when it resets. With two limit windows, the fuller one is shown.
- **Cost.** For the session and for the current turn, updated while Claude works.
- **Two characters.** The girl talks while Claude works and starts to sweat when a limit runs low. The crab has its own animation for thinking, reading, writing, running commands, errors and success. You can click it.
- **A night city for the whole window.** The city of the band continues behind the conversation: clouds drift by, windows light up and go dark, and now and then a shooting star crosses the sky. You can turn it off or use your own drawing.
- **Running agents.** A baby crab joins the crab for every agent that is running, five at most. The exact number is in the speech bubble.

If you also use [Ponytail](https://github.com/DietrichGebert/ponytail), the band shows its warnings and gets three buttons: Review, Audit and Board. Without Ponytail those are simply not there.

## Settings

Change them with `/plugin configure neon-band@neon-band`, then restart Claude Code.

| Setting | Default | What it does |
|---|---|---|
| Language | `auto` | English or German. `auto` follows your system language. |
| Animations | on | Off: everything stands still, which also saves power. "Reduce motion" in your system settings does the same. |
| Neon Night theme | on | The night city behind the conversation, with indigo surfaces and cyan accents. In light mode the city lies in a pale lavender haze. Off: the app keeps its own theme and you only get the band. |
| Keep the Neon Night theme | off | On: other color mods cannot replace the Neon Night theme. |
| Codex limit | on | The Codex bar below the cache. It only appears if the Codex plugin is installed and turned on. |
| Topic by Haiku | on | See [Privacy](#privacy). |

## Your own pictures

```
/neon-band avatar ~/Pictures/me.png
/neon-band panel ~/Pictures/city.webp
/neon-band background ~/Pictures/drawing.svg
```

- `avatar` replaces the portrait and `panel` the city behind the band. Both take PNG, JPG, WebP, GIF or SVG files up to 85 KB.
- `background` replaces the night city in the window. The app only allows SVG drawings without photos there, up to 110 KB. `/neon-band background none` keeps the colors and hides the city.
- Leave out the file to get the built-in picture back.

## Privacy

To name the topic, the band sends each new message (the first 2,500 characters) to Claude Haiku through your own Claude account. That counts towards your usage. Turn off **Topic by Haiku** and nothing is sent; the band then shows the first line of your first message.

If you use the Codex plugin, the band starts the Codex program on your computer to ask for your limit, every two minutes at most. Codex gets the number from OpenAI with its own sign-in; the band never sees your sign-in, and none of your messages are sent. Turn off **Codex limit** and Codex is not asked.

Everything else stays on your computer. The mod saves the last limits, the paths of your own pictures, and the topic and cache time of each chat. Topic and cache time are deleted after 30 days without activity.

## Good to know

- Built and used on Linux with the Claude desktop app and Claude Code 2.1.358. The code covers macOS and Windows, but nobody has tried it there yet. Reports are welcome in the [issues](https://github.com/kuroamescript/neon-band/issues).
- Costs are the estimate Claude Code itself reports.
- After you switch accounts, an idle chat may show the old limits until its next answer.

## Changelog

**1.3.0** (2026-12-27)

- New: a bar below the cache shows how much of your Codex limit is used, if you use the Codex plugin. You can turn it off.
- The night city behind the window is redrawn, with a tower crane, lit windows, haze between the houses and softer clouds.
- Fixed: a dark block behind the band and the prompt could cut off the city.
- Fixed: a darker stripe behind the conversation.
- New demo clip.

**1.2.0** (2026-12-26)

- New: the night city of the band now fills the whole window and replaces the cherry blossoms, with matching colors for light and dark mode.
- New: a still version of the city for apps that cannot show the animated one.
- The two Sakura settings are now called "Neon Night theme" and "Keep the Neon Night theme". Your choices stay as they are.
- New demo clip.

**1.1.1** (2026-12-26)

- Fixed: a baby crab could stay hidden behind the big crab when it stopped right after turning around.

**1.1.0** (2026-12-25)

- New: a baby crab for every running agent, five at most, and the exact number in the speech bubble.
- New demo clip.

**1.0.0** (2026-12-25)

- First public release.

`claude plugin list` shows the version you have. To update, run these in a terminal and start a new session:

```sh
claude plugin marketplace update neon-band
claude plugin update neon-band@neon-band
```

## Development

```sh
git clone https://github.com/kuroamescript/neon-band.git
cd neon-band
claude plugin validate .
claude plugin test .
```

`hooks/register.tsx` connects the band to Claude Code. `logic.ts`, `scene.ts` and `crab.ts` draw the band, `sky.ts` draws the city behind the window from the shapes in `city.ts`, `look.ts` holds the colors, `texts.ts` holds every visible text in both languages, and `images.ts` holds the artwork.

## License and artwork

The code is released under the [MIT License](LICENSE), with two exceptions:

- **Artwork.** The girl is fan art of Nazuna Nanakusa from *Call of the Night* (*Yofukashi no Uta*) by Kotoyama, published by Shogakukan. The character belongs to its owners. The artwork in `hooks/images.ts`, `hooks/city.ts` and `docs/demo.webp` is not covered by the MIT License. If you are a rights holder and want it removed, please open an issue.
- **`hooks/make-colors.js`** and its type file come from Claude Code's kit for color mods.

This is an unofficial fan project. It is not affiliated with or endorsed by Anthropic, Kotoyama or Shogakukan.
