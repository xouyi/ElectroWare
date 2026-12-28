# Landing page media

Every picture and clip under `public/landing` is a capture of the running app. Regenerate them after the interface changes.

```sh
bun run generate
bun scripts/landing/serve.mjs &                                      # serves .output/public on port 3499
BASE=http://localhost:3499 bun scripts/landing/capture.mjs           # everything, about 15 minutes
BASE=http://localhost:3499 bun scripts/landing/capture.mjs hero phone # only these jobs
```

Needs `ffmpeg`, ImageMagick (`magick`) and a headless Chromium: the one Playwright caches, or `CHROME=/path/to/chrome`.
`BASE` changes the server address and `TMP_DIR` keeps the raw frames.

| Job | Output | Shows |
| :-- | :-- | :-- |
| `hero` | `hero-{mode}` clip | The kitbot example being wired |
| `place`, `wire`, `check`, `guide` | `{job}-{lang}-{mode}` clips | The four steps |
| `phone` | `phone-{lang}-{mode}.webp`, `phone-wide-{lang}-{mode}.webp` | A phone held upright (the guide) and sideways (the editor) |
| `stills` | `share`, `menu`, `splice`, `multi`, `zones`, `swerve` | The feature pictures |
| `rules` | `rules-{mode}.webp` | The circuit under the rule numbers; prints the pin positions `LandingRules.vue` uses |
| `systemcore` | `systemcore-{mode}.webp` | The Systemcore example |
| `parts` | `parts/{device}.webp` | Thumbnails of the catalog; run it after adding a part |
| `og` | `og.jpg` | The share image |

`{lang}` is `tr` or `en`, `{mode}` is `dark` or `light`. Clips are WebM and MP4 with a WebP poster.

`verify.mjs` checks a production build at six widths in both themes and languages:

```sh
bun run generate
bun scripts/landing/serve.mjs &              # serves .output/public on port 3499
BASE=http://localhost:3499 bun scripts/landing/verify.mjs
```
