# ElectroWare

ElectroWare is a browser-based FRC robot electrical wiring simulator. Place parts on a 16px grid, wire them, run a basic rule
check against the FRC 2026 robot rules, and export the diagram (PNG, SVG, print/PDF) or the project (JSON).
No login and no server: a static Nuxt 4 app (`ssr: false`) that keeps the current project in `localStorage`.

Stack: Bun, Nuxt 4, Vue 3, TypeScript (strict), ElfUI (`nova` theme), Tailwind CSS v4, Vue Flow.

- Theme: ElfUI `nova` (dark) by default, with the optional light `elfwood` theme selectable in the app.
- "Yeni → Örnek: Swerve şasi" loads a built-in swerve chassis example (`swerveRobot()` in `shared/engine/fixtures.ts`).
- `patches/` holds a Bun patch for `@xouyi/elfui` (a type fix in its Nuxt module), applied on `bun install`.

## Commands

```bash
bun install
bun run dev        # development server
bun test           # catalog, engine and project tests
bun run typecheck
bun run generate   # static build into .output/public
```

## Layers

Dependencies point one way: app -> engine -> catalog.

- `shared/catalog/` — pure device data. One file per device in `devices/`: size in grid cells, ports (kind,
  position, accepted AWG range), fuse slots, internal connections, printed labels. `types.ts` documents every field.
- `shared/engine/` — pure TypeScript validation. `nets.ts` builds electrical nets from wires and internal
  connections, `power.ts` traces each power distribution channel to its loads, `rules/` holds the power and CAN
  rules, `validate.ts` runs them and returns findings. `fixtures.ts` has a reference robot that passes every rule.
- `shared/project.ts`, `shared/route.ts`, `shared/history.ts`, `shared/bom.ts` — project model and parsing,
  orthogonal wire routing, undo history and parts list; also pure and tested with `bun test`.
- `app/` — the Nuxt app: the canvas (`SimCanvas`, `DeviceNode`, `WireEdge`), part palette, inspector,
  findings panel, export and print sheet. Project state lives in `app/composables/useProject.ts`.

Code under `shared/` uses relative imports only, so `bun test` runs it without Nuxt.

## Adding a device

1. Create `shared/catalog/devices/<id>.ts` exporting a `DeviceDef`, and register it in `shared/catalog/index.ts`.
   Start the file with comments listing the official source URLs (manufacturer documentation or the FRC manual)
   that confirm every port, its position and polarity. Leave out pins and devices that no official source confirms.
   Give it a Turkish `description` (what it is) and `hint` (how it is wired), each at most 240 characters; the
   inspector shows both.
2. Add the image: `scripts/device-image.sh <render.png> <id> [W H]` writes `public/devices/<id>.png` (cut out onto
   a transparent background, long side capped at 1024px). With the catalog width and height in cells (`W H`) it also
   trims the device and pads it to that aspect ratio. Point the device's `image` field at it. Without an image the
   device renders as a plain labelled body.
3. Calibrate the pins: `bun scripts/device-preview.ts <id>` writes `.preview/<id>.svg` (and `.png` when
   ImageMagick is installed) with the catalog ports and labels drawn over the image. Adjust port coordinates
   until they sit on the connectors.
4. Run `bun test`. The catalog tests check that port ids are unique, ports and labels lie inside the body, fuse
   slots have both terminals and internal groups reference real ports. Add an engine test when the device brings
   a new rule or role.
