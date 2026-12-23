# ElectroWare

ElectroWare is a browser-based FRC robot electrical wiring simulator. Place parts on a 16px grid, wire them, run a rule
check against the electrical rules of the FRC 2026 game manual, and export the diagram (PNG, SVG, print/PDF), the
project (JSON) or a bill of materials (CSV). No login and no server: a static Nuxt 4 app (`ssr: false`) that keeps
the current project and settings in `localStorage`. The interface is in Turkish.

Stack: Bun, Nuxt 4, Vue 3, TypeScript (strict), ElfUI, Tailwind CSS v4, Vue Flow.

- **Rule check** ("Doğrula"): battery and main power path, PD channel protection and wire gauge (R609-R624), roboRIO,
  radio and RSL power (R615-R617, R709), Ethernet (R703), CAN chains per bus including a CANivore (R717), plus
  good-practice checks the manual does not state (marked `iyi-uygulama`). "Önerilen sigortaları tak" fills every wired,
  empty channel with the largest fuse or breaker the rules allow.
- **Build guide** ("Rehber"): ordered assembly steps for the current project, one item lit on the canvas at a time,
  with tick boxes, print and Markdown download. "Sonraki" / "Önceki" (and the left / right arrow keys when nothing is
  selected) walk item by item and cross into the next step only after its last item; "Adım n / m" opens a step list. Strip lengths appear only where a vendor page gives them.
- **Canvas**: click-to-wire with corners, paired +/- and CAN H/L wires, wire reshaping, a list to pick from where wires
  overlap, subsystem zones and free notes, undo/redo, keyboard shortcuts ("Kısayollar").
- **Right-click menu**: on a part or a selection (copy, cut, duplicate, rotate, align, "Alan içine al", delete), on a wire
  (add corner, reset route, colour and gauge, splice, branch, delete), on a zone (rename, colour, select its parts,
  delete), on a note (edit, colour, duplicate, delete) and on empty canvas (paste at the pointer, add zone or note,
  select all, fit). Every action is one undo step. While a wire is being drawn right-click still cancels.
- **Splicing**: "Ek yap" (menu or wire inspector) cuts a wire where you click and puts the smallest 3-conductor WAGO 221
  that takes the wire's gauge and fuse current on the cut (221-413, or 221-613 above 32 A); both halves keep colour,
  gauge and their corners, and the third port stays free for a branch. "Çifte ek yap" splices a +/- or CAN H/L pair with two
  connectors side by side. "Buradan kablo çek" splices and starts a wire from the free port. While drawing, a
  click on a compatible wire ends the new wire on a splice (the tag says "ek yap: WAGO 221-…" first). Deleting a
  connector that joins exactly two wires of one kind joins them back into one wire. 6 AWG leads and Ethernet cannot be
  spliced.
- **Abbreviations**: parts with a name the community shortens carry it (`abbr` in the catalog: PDH, MPM, VRM, RSL, RIO). It
  is used on the canvas tag, in the guide and in wire info, shown as a chip in the palette and found by search; the CSV
  keeps full names.
- **Multi-select**: Shift/Ctrl+click, Shift+drag a box on empty canvas, Shift+click a zone name, Ctrl+A. A selected
  group drags as one (wires inside it keep their shape), arrow keys nudge it (Shift: 4 cells), Delete removes it.
  Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+D copy, cut, paste at the pointer and duplicate parts with their wires and settings;
  copies get no CAN id (the rule check asks for one) and a numbered label counts on ("Kraken 1" -> "Kraken 2"). The
  copy also goes to the system clipboard, so another tab can paste it. The inspector aligns and distributes a group;
  parts wired to each other inside the selection move as one block, so pasted modules line up as modules.
- **Bill of materials** ("Dışa Aktar → Malzeme listesi (CSV)"): parts with maker, fuses and breakers, wires per colour
  and gauge with estimated length, and totals per gauge. Semicolon-separated UTF-8 with BOM for Turkish Excel. Lengths
  follow the routed paths (a 16 px grid cell is about 8 mm) plus 10 cm per wire for stripping and slack; the print
  sheet shows the totals per gauge. The build guide shows no wire lengths.
- **Settings** ("Ayarlar"): length unit (mm or inch). Themes: ElfUI `nova` (dark, default) and `seaelf` (light); the sun / moon button in the header switches.
- **Examples**: "Yeni → Örnek: Swerve şasi" and "Örnek: Shooter ve intake" (`shared/engine/fixtures.ts`); more
  projects to open with "Aç" are in `examples/*.json`.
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
- `shared/*.ts` — project model and parsing (`project.ts`), orthogonal wire routing and editing (`route.ts`,
  `routeAll.ts` with the layout metrics, `wireEdit.ts`, `splice.ts`), group move/copy/paste/align (`group.ts`), undo history, parts list and CSV (`bom.ts`), build guide
  (`guide.ts`, `guideFocus.ts`), storage migration and length units; also pure and tested with `bun test`.
- `app/` — the Nuxt app: the canvas (`SimCanvas`, `DeviceNode`, `WireEdge`), part palette, inspector,
  findings panel, guide panel, zones and notes, export and print sheet. Project state lives in `app/composables/useProject.ts`.

Code under `shared/` uses relative imports only, so `bun test` runs it without Nuxt.

## Adding a part

One new file plus one image; the tests pick it up by themselves.

1. **The file.** Create `shared/catalog/devices/<id>.ts` exporting a `DeviceDef` and register it in
   `shared/catalog/index.ts`. Start it with comments listing the official source URLs (manufacturer documentation or
   the FRC manual) for every port, its position and polarity; leave out what no official source confirms.
   `shared/catalog/types.ts` documents the fields:
   - `id`, `name`, `category` (`power`, `control`, `motor`, `sensor`), `width` / `height` in grid cells, `image`
     (`/devices/<id>.png`);
   - `ports`: `id`, `label` (and `shortLabel` when long), `kind`, `x` / `y` in cells inside the footprint, and where
     it applies `group` (a channel's + and −), `awg` (accepted range) and `maxWires`. Pair ids as `pos` / `neg`,
     `can_h…` / `can_l…`;
   - `description` (what it is) and `hint` (how it is wired) in Turkish, plus `descriptionEn` and `hintEn`, at most
     240 characters each;
   - optional `abbr` or `shortName` (at most 12 characters), `role`, `slots` (fused channels), `internal`
     (connected terminals), `supply` (volts), `canTermination`.

   Also add the maker to `shared/catalog/vendors.ts`, and either a row in the guide's `FACTS` table
   (`shared/guide.ts`: strip length and action per pin, with a source) or an entry with a reason in `NO_END_FACT`
   (`shared/catalog/devices.test.ts`).
2. **The image.** `scripts/device-image.sh <render.png> <id> [W H]` writes `public/devices/<id>.png` (cut out on a
   transparent background, long side capped at 1024 px); with the footprint `W H` it pads it to that aspect ratio.
3. **Calibrate the pins.** `bun scripts/device-preview.ts <id>` writes `.preview/<id>.svg` (and `.png` with
   ImageMagick) with ports and labels over the image; adjust coordinates until they sit on the connectors.
4. **Test.** `bun test`. For every catalog device it checks the footprint and pin spacing, pairs and groups, labels
   that never overlap, the image and its aspect ratio, texts and vendor, the guide fact, fuse slots, and builds a
   minimal robot around the part (powered, fused, CAN chained and terminated) that must pass validation and work with
   the guide, parts list, splicing, copy/paste and save. A part that cannot pass goes into `SMOKE_EXCEPTIONS` with
   the reason.

## Image sources

The device pictures under `public/devices/` come from the sources below; the header comment of each
`shared/catalog/devices/<id>.ts` file lists the exact pages. Product photos, renders, drawings and trademarks belong to
their manufacturers. ElectroWare is an independent project and is not affiliated with, endorsed by or sponsored by any
of these manufacturers or by *FIRST*.

| Device (image) | Source | Kind |
| :--- | :--- | :--- |
| 12V SLA Battery + SB50 (`battery.png`) | MK ES17-12 datasheet (hosted by REV), WPILib | Own illustration |
| 120A Main Circuit Breaker (`main_breaker.png`) | Bussmann Series 180 datasheet | Own illustration |
| REV Power Distribution Hub (`pdh.png`) | REV Robotics product photo (REV-11-1850) | Vendor photo, markings removed |
| REV Mini Power Module (`mpm.png`) | REV Robotics product photo (REV-11-1956) | Vendor photo, markings removed |
| CTRE Voltage Regulator Module (`vrm.png`) | CTR Electronics VRM User's Guide, section 1 photo | Vendor photo, printed text removed |
| roboRIO 2.0 (`roborio.png`) | NI roboRIO 2.0 user manual figures and product photo | Illustration based on the vendor photo |
| Vivid-Hosting VH-109 Radio (`radio.png`) | Vivid-Hosting STEP model | Render from vendor CAD |
| Robot Signal Light (`rsl.png`) | WPILib Allen-Bradley RSL photo | Drawn from the photo, lens recoloured |
| CTRE CANivore (`canivore.png`) | CTR Electronics CANivore User's Guide, section 1.1 photo | Vendor photo, printing removed |
| Kraken X60 (`kraken_x60.png`) | WestCoast Products rear-end render | Vendor render, markings removed |
| Kraken X44 (`kraken_x44.png`) | WestCoast Products wiring-page render | Vendor render |
| SPARK MAX (`spark_max.png`) | REV Robotics power connection figure | Vendor figure, text removed |
| SPARK Flex (`spark_flex.png`) | REV Robotics product photo (REV-11-2159) | Vendor photo, wire stubs removed |
| NEO Brushless Motor V1.1 (`neo.png`) | REV Robotics dimensions and product photo | Own illustration |
| NEO 550 (`neo_550.png`) | REV Robotics STEP model (REV-21-1651) | Render from vendor CAD |
| NEO Vortex (`neo_vortex.png`) | REV Robotics STEP model (Vortex + SPARK Flex) | Render from vendor CAD |
| CANcoder (`cancoder.png`) | CTRE CANcoder User's Guide (outline drawing and housing photo) | Illustration based on the vendor photo |
| Pigeon 2.0 (`pigeon2.png`) | CTRE Pigeon 2.0 User's Guide (drawing and product photo) | Illustration based on the vendor photo |
| REV Through Bore Encoder (`through_bore_encoder.png`) | REV Robotics product photo (REV-11-3174) | Vendor photo, markings removed |
| Limelight 4 (`limelight_4.png`) | Limelight drawing | Own illustration |
| Brainboxes SW-005 Ethernet Switch (`network_switch.png`) | Brainboxes front product photo | Vendor photo |
| WAGO 221 connectors (`wago*.png`) | WAGO product-page gallery renders | Vendor render |
| 120 Ω CAN Terminator (`can_terminator.png`) | REV Robotics CAN terminator top-view photo | Vendor photo, cropped |
