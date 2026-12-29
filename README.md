# ElectroWare

Draw your FRC robot's electrical system in the browser, check it against the electrical rules for the 2027 season, and follow a step-by-step
build guide on your phone next to the robot. No login, no server. English and Turkish.

[Türkçe](#türkçe)

![The swerve chassis example in ElectroWare](docs/screenshot.jpg)

## Features

- **Canvas**: drag parts from the palette, click pin to pin, add corners, reshape wires, subsystem zones and notes,
  undo/redo, right-click menu on everything, keyboard shortcuts (press `?`). Paired wiring (off by default, `P` or
  Settings) also draws the matching − / CANL wire.
- **Templates**: a swerve module, the power core, a PhotonVision set or radio with PoE, wired among themselves, from
  one click in the palette.
- **Brushed motors**: a CIM runs from a SPARK MAX (outputs A and B) or a Talon FXS (any two outputs).
- **Multi-select**: Shift+click or Shift+drag, copy/paste (also between tabs), duplicate, align and distribute, so one
  swerve module becomes four.
- **Virtual wires**: net-label style. Tick *Virtual wire* on a wire (or right-click it), or right-click a zone or a
  selection and make every wire leaving it virtual: each end shows a short stub and a tag naming the other end
  (hover for a dashed line, double-click to jump there). Electrically nothing changes; the parts list counts the
  right-angle distance between the pins. Or press `V` (or the chip above the zoom bar) before or while drawing: the
  wires drawn from then on are virtual, with no corners to click. Zoomed out, the tags give way to one readable
  chip per part.
- **Isolate**: select parts or a zone and press `I` (or right-click): they, their wires, the parts at the other
  ends (through splices) and their zone stay bright, the rest is dimmed. Shift+click adds or removes parts, new parts
  join in, `Esc` or `I` again leaves. A view only: not saved, shared or exported.
- **Splicing**: cut a wire and put a WAGO 221 on it, or end a new wire on an existing one. A click while drawing, a drag from a
  pin, or a dragged end of the selected wire let go on another wire splices it there, by the same rules as joining two pins.
- **Check**: main power path, PDH / PDP 2.0 / MPM channel protection and wire gauge (R609-R624), Systemcore, radio (12 V input and/or a passive
  PoE injector) and RSL power,
  Ethernet, CAN chains including a CANivore, a PhotonVision setup (5 V buck converter, Raspberry Pi 5, Orange Pi 5 or
  Jetson Orin Nano, USB camera), pneumatics (one compressor on a PCM or PH, its pressure switch or analog sensor, one valve coil per channel, 12 V / 24 V
  match; R505, R621, R715, R806, R812) and servos (power only from a Servo Hub, a Servo Power Module or a goBILDA injector, never from the Systemcore; R506, R712), plus good-practice advice. One click fits suggested fuses.
- **Season**: every project is checked for 2027; a project saved for 2026 opens and is checked the same way. What FIRST has
  announced is tagged `2027 preview`: Systemcore as the only controller, at most 18 motors, the newly approved parts.
  Rules whose 2027 text is not out keep their number, marked `(2026)`, until the manual comes out on 2027-01-09. Announced
  changes a drawing cannot show (no relays, no original Talon or Victor SP…) are listed above the findings and on the
  printed checklist.
- **Build guide**: ordered assembly steps with strip lengths where the vendor gives them, tick boxes, print and
  Markdown download.
- **Export**: PNG, SVG, print/PDF, parts list with wire lengths (CSV), all under **Export**; the project (JSON) under **File**.
- **Subsystem sheets (PDF)**: a printout to hold while wiring one mechanism, A4 landscape. An overview with contents,
  one page per zone (its parts, the power distribution board and controller, every wire drawn, with a wire table), a
  core power and control page, and an electrical checklist to tick by pen. The page footer needs Chrome or Edge 131+.
- **Connections**: a table of every part with its CAN ID, the channel and fuse that feed it, and where each of its
  wires goes; search it, click a part to find it on the canvas. A legend on the canvas names the wire colours.
  - **Power** tab: each fed channel with its fuse, thinnest wire, parts and known steady draw.
  - **CAN** tab: each bus as a chain with IDs, termination and branches.
  - **Cut list** tab: every wire with its cut length, totals per gauge and colour, WAGOs and ring terminals (CSV).
- **Battery**: enter each motor's supply current limit and see the estimated battery voltage, whether the robot browns
  out (below 6.75 V), and the wires that lose the most. It takes every running motor at its limit at once; breaker,
  connector and motor phase losses are not included.
- **Wire labels (PDF)**: two cut-out labels per wire, one for each end, naming both pins, the gauge, the protecting
  channel and the CAN ID. A4 portrait.
- **Settings**: paired wiring, language, dark or light theme, metric or inch.
- **Examples**: a kitbot, a swerve chassis, a pneumatic robot and a full competition robot under **Examples**; the same four are files in `examples/en/` and `examples/tr/`
  (open with **File → Open…**; regenerate with `bun scripts/build-examples.ts`).

It is a study and planning tool: the inspectors and the current game manual have the last word.

## Quick start

Needs [Bun](https://bun.sh) and Node 22.

```bash
bun install
bun run dev        # development server
bun test           # catalog, engine, project and language tests
bun run typecheck
bun run generate   # static site in .output/public
```

Stack: Nuxt 4 (`ssr: false`), Vue 3, strict TypeScript, ElfUI, Tailwind CSS v4, Vue Flow. The project and settings are
kept in `localStorage`. `patches/` holds a Bun patch for `@xouyi/elfui` (a type fix), applied on install.

## Where projects are kept

The open project is saved as you work, and the last 8 are listed under **File → Recent projects**. They live in this
browser's `localStorage` only: clearing site data removes them, and another browser or computer does not see them.
Empty projects and untouched examples are not listed. For a real backup use **File → Project (JSON)**.

## Without a connection

Open the simulator once with a connection; a message says when it is ready. From then on it opens offline in that browser
(about 3 MB: the app and the part pictures, not the landing page's videos). On an iPhone or iPad the home screen app
keeps its own copy: after adding it, open it once from its icon while online. A newer version is announced and loads
when you press Reload. `modules/offline/` writes the service worker (`sw.js`) during a build; `bun run dev` has none.

## Sharing and phones

**File → Share** copies a link that carries the whole project in the URL fragment (`#p=...`), so nothing is sent to a
server. Opening it asks first; the project already in that browser stays under Recent projects. Very large projects make long links
that some apps cut; send the JSON file instead.

On a touch screen Share opens the system share sheet instead of copying.

A phone held **sideways** runs the whole editor by touch: tap a pin and then another to wire, pinch to zoom, press and
hold for the menu. Held **upright** it shows the build guide read-only: open a share link and work through the steps next
to the robot. Added to the home screen, the app opens the simulator full screen; on Android it then stays in landscape.

## Layers

Dependencies point one way: app -> engine -> catalog.

- `shared/catalog/` — pure device data. One file per device in `devices/`: size in grid cells, ports (kind,
  position, accepted AWG range), fuse slots, internal connections, printed labels. `types.ts` documents every field.
- `shared/engine/` — pure TypeScript validation. `nets.ts` builds electrical nets from wires and internal
  connections, `power.ts` traces each power distribution channel to its loads, `estimate.ts` estimates battery sag and wire loss, `rules/` holds the power and CAN
  rules, `validate.ts` runs them and returns findings. `fixtures.ts` has a reference robot that passes every rule.
- `shared/*.ts` — project model and parsing (`project.ts`), orthogonal wire routing and editing (`route.ts`,
  `routeAll.ts` with the layout metrics, `wireEdit.ts`, `splice.ts`), group move/copy/paste/align (`group.ts`), undo history, parts list and CSV (`bom.ts`), build guide
  (`guide.ts`, `guideFocus.ts`), UI languages (`i18n.ts`), share links (`share.ts`), storage migration, recent projects (`recent.ts`) and length units; also pure and tested with `bun test`.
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
     (`/devices/<id>.webp`);
   - `ports`: `id`, `label` (and `shortLabel` when long), `kind`, `x` / `y` in cells inside the footprint, and where
     it applies `group` (a channel's + and −), `awg` (accepted range) and `maxWires`. Pair ids as `pos` / `neg`,
     `can_h…` / `can_l…`;
   - `description` (what it is) and `hint` (how it is wired) in Turkish, plus `descriptionEn` and `hintEn`, at most
     240 characters each;
   - optional `abbr` or `shortName` (at most 12 characters), `role`, `legalUntil` (last legal season), `brushed`,
     `slots` (fused channels), `internal`
     (connected terminals), `supply` (volts), `canTermination`.

   Also add the maker to `shared/catalog/vendors.ts`, and either a row in the guide's `FACTS` table
   (`shared/guide.ts`: strip length and action per pin, with a source) or an entry with a reason in `NO_END_FACT`
   (`shared/catalog/devices.test.ts`).
2. **The image.** `scripts/device-image.sh <render.png> <id> [W H]` writes `public/devices/<id>.webp` (cut out on a
   transparent background, long side capped at 1024 px); with the footprint `W H` it pads it to that aspect ratio.
3. **Calibrate the pins.** `bun scripts/device-preview.ts <id>` writes `.preview/<id>.svg` (and `.png` with
   ImageMagick) with ports and labels over the image; adjust coordinates until they sit on the connectors.
4. **Test.** `bun test`. For every catalog device it checks the footprint and pin spacing, pairs and groups, labels
   that never overlap, the image and its aspect ratio, texts and vendor, the guide fact, fuse slots, and builds a
   minimal robot around the part (powered, fused, CAN chained and terminated) that must pass validation and work with
   the guide, parts list, splicing, copy/paste and save. A part that cannot pass goes into `SMOKE_EXCEPTIONS` with
   the reason.

## Türkçe

ElectroWare, FRC robotunun elektrik tesisatını tarayıcıda çizmeni, 2027 sezonunun elektrik kurallarına göre denetlemeni ve robotun
başında telefondan adım adım kurulum rehberini izlemeni sağlar. Giriş ve sunucu yok; arayüz Türkçe ve İngilizce
(**Ayarlar**'dan değişir).

- **Tuval**: parçayı soldan sürükle, uçtan uca tıkla, köşe ekle, alan ve not çiz. Her şeyde sağ tık menüsü var,
  kısayollar için `?`. "Çift kablo" kapalı başlar; `P` ile ya da Ayarlar'dan açınca + kablosunun yanında − (CANH'ın
  yanında CANL) de çizilir.
- **Hazır gruplar**: swerve modülü, güç çekirdeği, PhotonVision seti ya da radyo + PoE, kendi aralarındaki kablolarıyla
  parça listesinden tek tıkla gelir.
- **Fırçalı motor**: CIM, SPARK MAX (A ve B çıkışı) ya da Talon FXS (herhangi iki çıkış) ile sürülür.
- **Sanal kablo**: kabloyu seçip *Sanal kablo*'yu işaretle ya da bir alana/seçime sağ tıklayıp dışarı çıkan kabloları
  sanal yap. Yol çizilmez; iki uçta karşı ucu söyleyen birer etiket durur (üzerine gel: kesik çizgi, çift tıkla: oraya
  git). Elektriksel olarak aynı kablodur.
- **İzole et**: parça ya da alan seçip `I`'ya bas (ya da sağ tıkla): onlar, kabloları ve karşı uçlar parlak kalır,
  gerisi karartılır. Shift+tık ekler/çıkarır, `Esc` çıkar. Yalnız görünümdür; kaydedilmez, dışa aktarılmaz.
- **Doğrula**: sigorta, kesit, güç yolu, CAN zinciri gibi kuralları denetler. PhotonVision düzeni de çizilebilir: 5V buck dönüştürücü, Raspberry Pi 5, Orange Pi 5 ya da
  Jetson Orin Nano ve USB kamera. Pnömatikte (PCM ya da REV PH, kompresör, basınç şalteri, valfler) ve
  servolarda (Servo Hub, Servo Power Module, goBILDA enjektörü; Systemcore servo beslemez) kim neyi besleyebilir, onu da denetler. Radyo gücü 12V girişinden ve/veya pasif PoE enjektöründen denetlenir.
- **Sezon**: her proje 2027'ye göre denetlenir; 2026 için kaydedilmiş projeler de açılır ve aynı biçimde denetlenir.
  FIRST'ün duyurdukları `2027 önizlemesi` diye işaretlenir: tek yasal kontrolcü Systemcore, en çok 18 motor, yeni onaylanan
  parçalar. 2027 metni henüz çıkmayan kurallar `(2026)` işaretiyle geçerli sayılır. Kesin kılavuz 9 Ocak 2027'de.
- **Akü**: her motorun besleme akım sınırını gir; tahmini akü gerilimini, robotun brownout yaşayıp yaşamayacağını
  (6,75 V altı) ve en çok kaybettiren kabloları gösterir. Çalışan bütün motorları aynı anda sınırda sayar; sigorta,
  konnektör ve motor fazı kayıpları dahil değildir.
- **Rehber**: montajı sırayla anlatır; yazdırılır ya da Markdown olarak indirilir.
- **Son projeler**: son 8 proje yalnız bu tarayıcıda saklanır (**Dosya** menüsü); gerçek yedek için proje (JSON)
  dosyasını indir.
- **Dosya**: yeni proje, aç, proje (JSON), paylaş, son projeler. **Örnekler**: hazır robotlar. **Dışa aktar**: PNG/SVG, yazdır, malzeme listesi (CSV).
- **Paylaşım**: "Dosya → Paylaş" tüm projeyi bağlantının içine koyar; dokunmatik ekranda sistemin paylaşım menüsü açılır.
- **Telefon**: **yan** tutunca editörün tamamı parmakla çalışır (uca dokunup hedef uca dokunarak kablo, iki parmakla
  yakınlaştırma, basılı tutunca menü). **Dik** tutunca kurulum rehberi salt okunur görünür. Ana ekrana eklenirse
  simülatör tam ekran açılır; Android'de yatay kalır.
- **İnternetsiz**: simülatörü bağlantı varken bir kez aç; hazır olunca haber verir, sonra o tarayıcıda bağlantı olmadan da
  açılır. iPhone ve iPad'de ana ekrana ekledikten sonra simgesinden bir kez internetliyken aç. Yeni sürüm çıkınca "Yenile"
  düğmesi gelir.

Çalıştırmak için: `bun install`, sonra `bun run dev`. Yeni parça eklemek için yukarıdaki "Adding a part" bölümüne bak.
Bu bir çalışma ve planlama aracıdır; son söz güncel oyun kılavuzunun ve teknik kontrol görevlilerinindir.

## Licence / Lisans

The code and the project's own illustrations are under the [MIT licence](LICENSE). It does **not** cover the
manufacturers' product photos and renders under `public/devices/`, nor their trademarks: see the table below.

MIT lisansı kodu ve projenin kendi çizimlerini kapsar; üreticilere ait ürün fotoğraflarını, renderları ve markaları
kapsamaz.

## Image sources

The device pictures under `public/devices/` come from the sources below; the header comment of each
`shared/catalog/devices/<id>.ts` file lists the exact pages. Product photos, renders, drawings and trademarks belong to
their manufacturers. ElectroWare is an independent project and is not affiliated with, endorsed by or sponsored by any
of these manufacturers or by *FIRST*.

| Device (image) | Source | Kind |
| :--- | :--- | :--- |
| 12V SLA Battery + SB50 (`battery.webp`) | MK ES17-12 datasheet (hosted by REV), WPILib | Own illustration |
| 120A Main Circuit Breaker (`main_breaker.webp`) | Bussmann Series 180 datasheet | Own illustration |
| REV Power Distribution Hub (`pdh.webp`) | REV Robotics product photo (REV-11-1850) | Vendor photo, markings removed |
| CTRE Power Distribution Panel 2.0 (`pdp2.webp`) | CTR Electronics product page photos | Own illustration |
| Thrifty PowerHub (`thrifty_powerhub.webp`) | The Thrifty Bot TTB-0375 drawing and product photo | Own illustration |
| REV Mini Power Module (`mpm.webp`) | REV Robotics product photo (REV-11-1956) | Vendor photo, markings removed |
| CTRE Voltage Regulator Module (`vrm.webp`) | CTR Electronics VRM User's Guide, section 1 photo | Vendor photo, printed text removed |
| roboRIO 2.0 (`roborio.webp`) | NI roboRIO 2.0 user manual figures and product photo | Illustration based on the vendor photo |
| Limelight Systemcore (`systemcore.webp`) | Limelight Vision STEP model (`SYSTEMCORE_SIMPLIFIED_STEP`) | Render from vendor CAD, logos removed |
| Vivid-Hosting VH-109 Radio (`radio.webp`) | Vivid-Hosting STEP model | Render from vendor CAD |
| Vivid-Hosting VH-109 Radio V2 (`radio_v2.webp`) | WestCoast Products renders | Own illustration |
| WCP PoE Injector Cable (`poe_injector.webp`) | None (no drawing published) | Own illustration |
| Robot Signal Light (`rsl.webp`) | WPILib Allen-Bradley RSL photo | Drawn from the photo, lens recoloured |
| CTRE CANivore (`canivore.webp`) | CTR Electronics CANivore User's Guide, section 1.1 photo | Vendor photo, printing removed |
| Kraken X60 (`kraken_x60.webp`) | WestCoast Products rear-end render | Vendor render, markings removed |
| Kraken X44 (`kraken_x44.webp`) | WestCoast Products wiring-page render | Vendor render |
| SPARK MAX (`spark_max.webp`) | REV Robotics power connection figure | Vendor figure, text removed |
| SPARK Lite (`spark_lite.webp`) | REV Robotics REV-11-3350 drawing | Own illustration |
| SPARK Flex (`spark_flex.webp`) | REV Robotics product photo (REV-11-2159) | Vendor photo, wire stubs removed |
| NEO Brushless Motor V1.1 (`neo.webp`) | REV Robotics dimensions and product photo | Own illustration |
| NEO 550 (`neo_550.webp`) | REV Robotics STEP model (REV-21-1651) | Render from vendor CAD |
| NEO Vortex (`neo_vortex.webp`) | REV Robotics STEP model (Vortex + SPARK Flex) | Render from vendor CAD |
| CANcoder (`cancoder.webp`) | CTRE CANcoder User's Guide (outline drawing and housing photo) | Illustration based on the vendor photo |
| Pigeon 2.0 (`pigeon2.webp`) | CTRE Pigeon 2.0 User's Guide (drawing and product photo) | Illustration based on the vendor photo |
| navX2-MXP (`navx2.webp`) | AndyMark product photo (am-3060c) | Own illustration |
| navX3-CAN (`navx3.webp`) | AndyMark product photo (am-5806) | Own illustration |
| REV Through Bore Encoder (`through_bore_encoder.webp`) | REV Robotics product photo (REV-11-3174) | Vendor photo, markings removed |
| Limelight 4 (`limelight_4.webp`) | Limelight drawing | Own illustration |
| Brainboxes SW-005 Ethernet Switch (`network_switch.webp`) | Brainboxes front product photo | Vendor photo |
| WAGO 221 connectors (`wago*.webp`) | WAGO product-page gallery renders | Vendor render |
| 120 Ω CAN Terminator (`can_terminator.webp`) | REV Robotics CAN terminator top-view photo | Vendor photo, cropped |
| MZ80 (`mz80.webp`) | E18-D80NK instruction guide | Own illustration |
| REV Magnetic Limit Switch (`rev_magnetic_limit.webp`) | REV drawing | Own illustration |
| Mechanical limit switch (`limit_switch.webp`) | Generic micro switch | Own illustration |
| IR break beam pair (`ir_break_beam.webp`) | Adafruit product pages | Own illustration |
| CTRE CANrange (`canrange.webp`) | CTR Electronics CANrange User's Guide | Own illustration |
| LaserCAN (`lasercan.webp`) | Grapple Robotics dimensions drawing | Own illustration |
| LED strip (`led_strip.webp`) | Generic WS2812B strip | Own illustration |
| CTRE CANdle (`candle.webp`) | CTR Electronics CANdle User's Guide | Own illustration |
| Redux Zinc-V (`zinc_v.webp`) | Redux Zinc-V documentation | Own illustration |
| Raspberry Pi 5 (`raspberry_pi_5.webp`) | Raspberry Pi documentation | Own illustration |
| Orange Pi 5 (`orange_pi_5.webp`) | Orange Pi wiki | Own illustration |
| Jetson Orin Nano (`jetson_orin_nano.webp`) | NVIDIA Jetson Orin Nano Developer Kit User Guide | Own illustration |
| Arducam OV9281 (`arducam_ov9281.webp`) | Arducam B0332 reseller listing | Own illustration |
| REV Color Sensor V3 (`rev_color_v3.webp`) | REV datasheet | Own illustration |
| CTRE Talon FXS (`talon_fxs.webp`) | CTR Electronics Talon FXS User's Guide | Own illustration |
| CTRE Minion (`minion.webp`) | Published body size | Own illustration |
| AndyMark Koors40 CAN (`koors40_can.webp`) | AndyMark product photo | Own illustration |
| CIM Motor (`cim.webp`) | CIM motor drawing (dimensions) | Own illustration |
| CTRE Pneumatics Control Module (`pcm.webp`) | WPILib 2017 control system photo, CTRE PCM User's Guide | Own illustration |
| REV Pneumatic Hub (`ph.webp`) | WPILib Pneumatic Hub wiring diagram | Own illustration |
| VIAIR 90C Compressor (`compressor.webp`) | Published body size | Own illustration |
| Nason Pressure Switch (`pressure_switch.webp`) | AndyMark product page, WPILib wiring diagram | Own illustration |
| REV Analog Pressure Sensor (`rev_pressure_sensor.webp`) | REV Robotics product photo (REV-11-1107) | Own illustration |
| Solenoid valves (`solenoid_*.webp`) | Generic valves | Own illustration |
| REV Smart Robot Servo (`servo.webp`) | Published body size | Own illustration |
| goBILDA 6V Servo Power Injector (`servo_injector.webp`) | goBILDA drawing and product photo (3125-0001-0001) | Own illustration |
| REV Servo Hub (`servo_hub.webp`) | REV Robotics product render (REV-11-1855) | Own illustration |
| REV Servo Power Module (`servo_power_module.webp`) | REV Robotics product photos (REV-11-1144) | Own illustration |
