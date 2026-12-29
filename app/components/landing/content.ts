import type { Lang } from '../../../shared/i18n'

interface Text { title: string; text: string }
interface Media extends Text { alt: string }

export interface Content {
  title: string
  description: string
  nav: { how: string; phone: string; tools: string; parts: string; rules: string; systemcore: string; label: string }
  language: string
  statement: string
  lead: string
  open: string
  example: string
  phoneNote: string
  phoneOpen: string
  credit: string
  github: string
  simulator: string
  pause: string
  play: string
  heroAlt: string
  /** Labels pinned to the parts in the hero picture. */
  heroTags: { rio: string; pdh: string; battery: string; breaker: string; motors: string }
  howTitle: string
  steps: Media[]
  phone: Media & { steps: Text[]; shareAlt: string; wideAlt: string }
  toolsTitle: string
  splice: Text & { before: string; after: string; beforeAlt: string; afterAlt: string }
  multi: Media
  zones: Media
  theme: Media & { dark: string; light: string; compare: string }
  export: Text & { formats: [format: string, text: string][] }
  partsTitle: string
  partsText: string
  partsHead: { part: string; terminals: string; gauge: string }
  categories: { power: string; control: string; motor: string; pneumatics: string; sensor: string; connection: string }
  rulesTitle: string
  rulesText: string
  rulesAlt: string
  ruleHead: { number: string; check: string }
  rules: [rule: string, text: string][]
  /** Facts and the legality sentence come from FIRST, WPILib and Limelight documents; keep them in step with the 2027 manual. */
  systemcore: Media & { legal: string; preview: string; open: string; specs: [name: string, text: string][] }
  limitsTitle: string
  limits: string[]
  ctaTitle: string
  ctaText: string
  ctaExample: string
  licence: string
}

export const content: Record<Lang, Content> = {
  tr: {
    title: 'ElectroWare: FRC robot elektrik kablolama simülatörü',
    description: 'FRC robotunun kablolamasını tarayıcıda çiz, 2027 sezonunun elektrik kurallarına göre denetle, adım adım rehberle robotta kur. Ücretsiz, hesap gerekmez.',
    nav: { how: 'Nasıl çalışır', phone: 'Telefonda', tools: 'Araçlar', parts: 'Parçalar', rules: 'Kurallar', systemcore: 'Systemcore', label: 'Sayfa bölümleri' },
    language: 'Dil',
    statement: 'Robotu önce ekranda kablola.',
    lead: 'ElectroWare, FRC robotları için ücretsiz bir kablolama simülatörü. Gerçek parçaları yerleştir, her kabloyu çek, 2027 sezonunun kurallarına göre denetle, sonra adım adım rehberle robotta kur. Hesap da kurulum da gerekmez.',
    open: 'Simülatörü aç',
    example: 'Bu robotu aç',
    phoneNote: 'Telefonu yan çevirince devreyi parmağınla çizersin; dik tutunca projenin kurulum rehberi salt okunur açılır.',
    phoneOpen: 'Örneği aç',
    credit: 'made by xouyi',
    github: 'GitHub',
    simulator: 'Simülatör',
    pause: 'Videoyu durdur',
    play: 'Videoyu oynat',
    heroAlt: 'Tuvalde bir kitbot: akü, ana şalter, PDH, Systemcore, radyo, dört SPARK MAX ve dört NEO motor. Kablolar tek tek çekiliyor.',
    heroTags: { rio: 'Systemcore', pdh: 'PDH', battery: '12 V akü', breaker: '120 A ana şalter', motors: 'SPARK MAX ve NEO' },
    howTitle: 'Boş tuvalden robota dört adım',
    steps: [
      { title: 'Parçaları yerleştir', text: 'Listeden parçaya tıkla, tuvalde yerine sürükle. Her parça kendi fotoğrafı ve gerçek uçlarıyla gelir.', alt: 'Parça listesinden akü, ana şalter, PDH ve Systemcore seçilip tuvalde yerlerine sürükleniyor.' },
      { title: 'Kabloları çek', text: 'Bir uca tıkla, köşeleri bırak, hedef uca tıkla. Birbirine bağlanamayacak uçlar kabloyu kabul etmez.', alt: 'Akünün artı ucundan ana şaltere, oradan PDH girişine köşeli bir kırmızı kablo, ardından siyah eksi kablo çiziliyor.' },
      { title: 'Doğrula', text: 'Tek düğme devreyi denetler. Her bulguda kural numarası yazar; tıkla, tuval sorunlu parçaya gitsin.', alt: 'Bulgular listesinde Systemcore’un yanlış sigortası, sigortasız bir kanal ve RSL’nin eksik köprüsü var; her birine tıklanınca tuval o parçaya gidiyor.' },
      { title: 'Rehberle kur', text: 'Kurulum sırası çizdiğin devreden çıkar. Sıradaki madde tuvalde parlar, sen de robotta aynısını yaparsın.', alt: 'Kurulum rehberinde Sonraki düğmesiyle ilerledikçe tuval sıradaki kabloya yaklaşıyor.' },
    ],
    phone: {
      title: 'Rehberi robotun başına götür',
      text: 'Robotun yanında dizüstü taşımana gerek yok. Telefonu dik tutunca rehber salt okunur açılır, üstünde sıradaki maddeyi gösteren küçük şemayla; yan çevirince editörün tamamı parmakla çalışır.',
      alt: 'Dik tutulan telefonda kurulum rehberi: üstte sıradaki kabloyu gösteren şema, altta kablo rengi, kalınlığı ve uçlarıyla işaretlenebilir maddeler.',
      steps: [
        { title: 'Devreyi çiz', text: 'Bilgisayarda ya da yan tuttuğun telefonda. Çizdiklerin o tarayıcıda kendiliğinden kayıtlı kalır.' },
        { title: 'Dosya menüsünden Paylaş’ı seç', text: 'Projenin tamamı bağlantının içindedir, sunucuya bir şey yüklenmez. Bağlantıyı takım grubuna at.' },
        { title: 'Bağlantıyı telefonda aç', text: 'Telefonu dik tut. Hangi kablo hangi uca gidecek, kaç AWG olacak, üretici belirttiyse kaç mm soyulacak: hepsi maddede yazar. Bitirdiğini işaretle.' },
      ],
      shareAlt: 'Dosya menüsü açık, “Paylaş (bağlantıyı kopyala)” satırı seçili.',
      wideAlt: 'Yan tutulan telefonda editör: solda Parça, Seçili, Bulgu ve Çoklu düğmeleri, üstte Doğrula ve tam ekran, tuvalde kablolanmış bir kitbot.',
    },
    toolsTitle: 'Çizim büyüdüğünde',
    splice: {
      title: 'WAGO ile ek yap',
      text: 'Kabloya sağ tıkla, “Çifte ek yap”ı seç. Kalınlığa ve akıma uyan en küçük WAGO 221 kesim yerine oturur; üçüncü ucu yeni bir dal için boş kalır.',
      before: 'CAN kablosuna sağ tık', after: 'CAN H ve CAN L birlikte eklendi',
      beforeAlt: 'Bir CAN kablosunun sağ tık menüsü; “Çifte ek yap” satırı seçili.', afterAlt: 'Aynı yerde CAN H ve CAN L kablolarının üstünde iki WAGO 221 konnektörü.',
    },
    multi: { title: 'Modülü bütün olarak taşı', text: 'Shift’e basılı tutup modülün etrafına kutu çiz. Parçalar kablolarıyla birlikte taşınır; hizala, çoğalt ya da başka sekmedeki projeye yapıştır.', alt: 'Bir swerve modülünün üç parçası seçili; sağ panelde hizala, dağıt, kopyala ve çoğalt düğmeleri.' },
    zones: { title: 'Alt sistemlere ad ver', text: 'Atıcının ya da alımın etrafına bir alan çiz, kabloyu çekecek arkadaşına yanına not bırak.', alt: 'Adlandırılmış Shooter ve Intake alanları, yanlarında motorların sigortasını ve CAN numaralarını yazan notlar.' },
    theme: { title: 'Ekranda koyu, kâğıtta açık', text: 'Temayı tek düğmeyle değiştir. Şemayı açık zeminle de dışa aktarabilirsin.', alt: 'Aynı swerve şasi devresi, koyu ve açık temada.', dark: 'Koyu', light: 'Açık', compare: 'Koyu ve açık temayı karşılaştırmak için sürükle' },
    export: {
      title: 'Tarayıcıdan dışarı al',
      text: 'Hepsi Dışa aktar menüsünde.',
      formats: [
        ['PNG, SVG', 'Şemanın kendisi, koyu ya da açık zeminde.'],
        ['PDF', 'Yazdırma sayfası: şema, parça listesi, toplam kablo ve güç kanalları.'],
        ['CSV', 'Sigortalar ve tahmini kablo uzunluklarıyla malzeme listesi.'],
        ['JSON', 'Projenin kendisi. Sakla, sonra yeniden aç.'],
      ],
    },
    partsTitle: 'Katalogdaki parçalar',
    partsText: 'Uçların yeri ve kabul ettiği kablo kalınlığı üretici belgelerinden ve oyun kitapçığından alındı. Çizgi: üretici kalınlık belirtmiyor ya da hazır kablo takılıyor.',
    partsHead: { part: 'Parça', terminals: 'Uç', gauge: 'AWG' },
    categories: { power: 'Güç', control: 'Kontrol', motor: 'Motor', pneumatics: 'Pnömatik', sensor: 'Sensör', connection: 'Bağlantı' },
    rulesTitle: 'Denetim neye bakar',
    rulesText: 'Denetlenen kurallardan sekizi, bir swerve robotun üstünde. FIRST’ün 2027 için duyurduğu değişiklikler uygulanır; bu numaralar, 2027 kitapçığı 9 Ocak’ta çıkana kadar geçerli sayılan 2026 kurallarınındır. İyi uygulama önerileri listede ayrıca belirtilir.',
    rulesAlt: 'Swerve robotun güç ve kontrol bölümü: akü, ana şalter, PDH, VRM, Systemcore, radyo ve RSL. Kural numaraları ilgili uçları gösteriyor.',
    ruleHead: { number: 'Kural', check: 'Baktığı şey' },
    rules: [
      ['R601', 'Robotta tek bir 12 V akü var.'],
      ['R609', 'Akü, 120 A ana şalter ve PD arasındaki yol doğru, kablosu en az 6 AWG.'],
      ['R615', 'Systemcore kendi PD kanalından, 10 A korumayla besleniyor.'],
      ['R621', 'VRM kendi PD kanalında, en fazla 20 A korumayla.'],
      ['R622', 'Kablo, önündeki sigorta ya da şaltere göre yeterince kalın.'],
      ['R624', 'Artı ve eksi kabloların rengi doğru.'],
      ['R703', 'Systemcore’un Ethernet ucu doğrudan radyoya gidiyor.'],
      ['R709', 'RSL Systemcore’a bağlı, La ile Lb arası köprülü.'],
    ],
    systemcore: {
      title: 'Systemcore ile kablola',
      text: '2027’nin ana kontrolcüsü Systemcore. Örnek devrede S0 hattındaki motorları, radyosu, RSL’si ve kol enkoderiyle bağlı duruyor.',
      alt: 'Tuvalde bir Systemcore: PDH’den besleniyor; radyoya, RSL’ye, enkodere ve S0 CAN hattına bağlı.',
      legal: 'Systemcore, 2027 FRC sezonunda resmi maçların tek yasal ana kontrolcüsüdür.',
      preview: '2027 kılavuzu 9 Ocak 2027’de yayınlanıyor; ElectroWare’deki denetimler o güne kadar FIRST’ün duyurularına ve 2026 kitapçığına dayanır.',
      open: 'Systemcore örneğini aç',
      specs: [
        ['CAN', 'Beş ayrı hat, S0–S4. Systemcore ucundaki 120 Ω dahili.'],
        ['Smart I/O', 'Altı port, 3,3 V. roboRIO 5 V veriyordu.'],
        ['Güç', '4 pinli Micro-Fit+ girişinden doğrudan akü gerilimi, regülatörsüz.'],
        ['Diğer portlar', 'Dört USB-A, bir Ethernet, iki I2C, ayrı RSL portu.'],
      ],
    },
    limitsTitle: 'Ne değildir',
    limits: [
      'Resmi robot denetimi (inspection) değildir. Planlamak ve öğrenmek içindir; burada temiz çıkan bir devre denetimden geçeceğin anlamına gelmez.',
      'Kuralların hepsine bakmaz. Oyun kitapçığının güncel sürümünü mutlaka oku.',
      'FIRST’le ya da üreticilerle bağlantısı yoktur, onların onayını taşımaz. Ürün adları, fotoğraflar ve markalar sahiplerinindir.',
    ],
    ctaTitle: 'Kabloyu kesmeden önce dene.',
    ctaText: 'Boş tuvalden başla ya da hazır swerve şasiyi söküp incele.',
    ctaExample: 'Swerve örneğini aç',
    licence: 'Kod MIT lisanslıdır.',
  },
  en: {
    title: 'ElectroWare: FRC robot wiring simulator',
    description: 'Draw your FRC robot’s wiring in the browser, check it against the electrical rules for the 2027 season and build it from a step-by-step guide. Free, no account.',
    nav: { how: 'How it works', phone: 'On a phone', tools: 'Tools', parts: 'Parts', rules: 'Rules', systemcore: 'Systemcore', label: 'Page sections' },
    language: 'Language',
    statement: 'Wire the robot on screen first.',
    lead: 'ElectroWare is a free wiring simulator for FRC robots. Place the real parts, run every wire, check it against the 2027 season’s rules, then build it from a step-by-step guide. No account, nothing to install.',
    open: 'Open the simulator',
    example: 'Open this robot',
    phoneNote: 'Turn your phone sideways to draw with your fingers; upright, it shows a project’s build guide, read only.',
    phoneOpen: 'Open an example',
    credit: 'made by xouyi',
    github: 'GitHub',
    simulator: 'Simulator',
    pause: 'Pause video',
    play: 'Play video',
    heroAlt: 'A kitbot on the canvas: battery, main breaker, PDH, Systemcore, radio, four SPARK MAX and four NEO motors. The wires are run one by one.',
    heroTags: { rio: 'Systemcore', pdh: 'PDH', battery: '12 V battery', breaker: '120 A main breaker', motors: 'SPARK MAX and NEO' },
    howTitle: 'Four steps from empty canvas to robot',
    steps: [
      { title: 'Place the parts', text: 'Click a part in the list and drag it where it goes. Every part comes with its own picture and its real terminals.', alt: 'A battery, main breaker, PDH and Systemcore are picked from the parts list and dragged into place on the canvas.' },
      { title: 'Run the wires', text: 'Click a pin, drop the corners, click the target pin. Pins that cannot be connected to each other refuse the wire.', alt: 'A red wire with corners is drawn from the battery to the main breaker and on to the PDH input, then the black negative wire.' },
      { title: 'Check', text: 'One button checks the circuit. Each finding carries its rule number; click it and the canvas goes to the part at fault.', alt: 'The findings list has a wrong fuse on the Systemcore, a channel without a fuse and a missing RSL jumper; a click on each moves the canvas to that part.' },
      { title: 'Build from the guide', text: 'The build order comes from the circuit you drew. The next item lights up on the canvas, and you do the same on the robot.', alt: 'As Next is pressed in the build guide, the canvas zooms to the wire whose turn it is.' },
    ],
    phone: {
      title: 'Take the guide to the robot',
      text: 'You don’t have to balance a laptop on the frame. Held upright, a phone shows the guide, read only, under a small diagram of the item you are on; turned sideways, it runs the whole editor by touch.',
      alt: 'The build guide on a phone held upright: a diagram of the current wire above tickable items with wire colour, gauge and pins.',
      steps: [
        { title: 'Draw the circuit', text: 'On a computer, or on a phone held sideways. It is saved in that browser as you go.' },
        { title: 'Choose Share in the File menu', text: 'The link holds the whole project; nothing is uploaded to a server. Drop it in the team chat.' },
        { title: 'Open the link on the phone', text: 'Hold the phone upright. Each item says which wire goes to which pin, its gauge and, where the vendor states it, how much to strip in mm or inches. Tick it off when it’s done.' },
      ],
      shareAlt: 'The File menu is open with “Share (copy link)” highlighted.',
      wideAlt: 'The editor on a phone held sideways: Parts, Select, Issues and Multi buttons on the left, Check and full screen on top, a wired kitbot on the canvas.',
    },
    toolsTitle: 'When the drawing gets big',
    splice: {
      title: 'Splice with a WAGO',
      text: 'Right-click a wire and choose “Splice the pair”. The smallest WAGO 221 that takes the gauge and the current sits on the cut, with its third port free for a branch.',
      before: 'Right-click on a CAN wire', after: 'CAN H and CAN L spliced together',
      beforeAlt: 'The right-click menu of a CAN wire with “Splice the pair” highlighted.', afterAlt: 'The same spot with two WAGO 221 connectors on the CAN H and CAN L wires.',
    },
    multi: { title: 'Move a module as one', text: 'Hold Shift and drag a box around it. The parts move with their wires; align them, duplicate them or paste them into a project in another tab.', alt: 'The three parts of a swerve module are selected; the side panel has align, distribute, copy and duplicate buttons.' },
    zones: { title: 'Name the subsystems', text: 'Draw a zone around the shooter or the intake, and leave a note for whoever wires it.', alt: 'Named Shooter and Intake zones with notes beside them giving the motors’ breakers and CAN IDs.' },
    theme: { title: 'Dark on screen, light on paper', text: 'One button switches the theme. The diagram can be exported on a light background too.', alt: 'The same swerve chassis circuit in the dark and the light theme.', dark: 'Dark', light: 'Light', compare: 'Drag to compare the dark and light theme' },
    export: {
      title: 'Take it out of the browser',
      text: 'All of it is in the Export menu.',
      formats: [
        ['PNG, SVG', 'The diagram itself, on a dark or a light background.'],
        ['PDF', 'The print sheet: diagram, parts list, total wire and power channels.'],
        ['CSV', 'Bill of materials with fuses and estimated wire lengths.'],
        ['JSON', 'The project itself. Keep it and open it again later.'],
      ],
    },
    partsTitle: 'Parts in the catalog',
    partsText: 'Terminal positions and accepted wire gauges come from the manufacturers’ documents and the game manual. A dash: no gauge stated, or it takes a ready-made cable.',
    partsHead: { part: 'Part', terminals: 'Pins', gauge: 'AWG' },
    categories: { power: 'Power', control: 'Control', motor: 'Motors', pneumatics: 'Pneumatics', sensor: 'Sensors', connection: 'Connectors' },
    rulesTitle: 'What the check looks at',
    rulesText: 'Eight of the rules it checks, on a swerve robot. The changes FIRST has announced for 2027 are applied; these numbers belong to 2026 rules, taken to stay until the 2027 manual comes out on January 9. Good-practice advice is labelled as such in the list.',
    rulesAlt: 'The power and control part of a swerve robot: battery, main breaker, PDH, VRM, Systemcore, radio and RSL. Rule numbers point at the pins they concern.',
    ruleHead: { number: 'Rule', check: 'What must be true' },
    rules: [
      ['R601', 'The robot has exactly one 12 V battery.'],
      ['R609', 'Battery, 120 A main breaker and PD are connected in the right order with 6 AWG or thicker.'],
      ['R615', 'The Systemcore has its own PD channel with 10 A protection.'],
      ['R621', 'The VRM has its own PD channel with 20 A protection at most.'],
      ['R622', 'The wire is thick enough for the fuse or breaker in front of it.'],
      ['R624', 'Positive and negative wires have the right colours.'],
      ['R703', 'The Systemcore Ethernet port goes straight to the radio.'],
      ['R709', 'The RSL is on the Systemcore, with La and Lb jumpered.'],
    ],
    systemcore: {
      title: 'Wire a Systemcore',
      text: 'Systemcore is the main controller for 2027. The example has it wired to motors on bus S0, a radio, an RSL and an arm encoder.',
      alt: 'A Systemcore on the canvas, fed from the PDH and wired to a radio, an RSL, an encoder and CAN bus S0.',
      legal: 'Systemcore is the only legal main robot controller at official FRC events in 2027.',
      preview: 'The 2027 manual comes out on January 9, 2027; until then the checks in ElectroWare rest on FIRST’s announcements and the 2026 manual.',
      open: 'Open the Systemcore example',
      specs: [
        ['CAN', 'Five separate buses, S0–S4, each with 120 Ω built in at the Systemcore end.'],
        ['Smart I/O', 'Six ports at 3.3 V. The roboRIO supplied 5 V.'],
        ['Power', 'Battery voltage directly through a 4‑pin Micro-Fit+ port, no regulator.'],
        ['Other ports', 'Four USB-A, one Ethernet, two I2C and a dedicated RSL port.'],
      ],
    },
    limitsTitle: 'What it is not',
    limits: [
      'It is not robot inspection. It is for planning and learning; a circuit with no findings here can still fail inspection.',
      'It does not check every rule. Read the current version of the game manual.',
      'It is not affiliated with or endorsed by FIRST or the manufacturers. Product names, photos and trademarks belong to their owners.',
    ],
    ctaTitle: 'Try it before you cut a wire.',
    ctaText: 'Start from an empty canvas, or take the finished swerve chassis apart.',
    ctaExample: 'Open the swerve example',
    licence: 'The code is MIT licensed.',
  },
}
