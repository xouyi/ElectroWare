import type { Lang } from '../../../shared/i18n'

interface Feature { title: string; text: string; alt: string }

export interface Content {
  title: string
  description: string
  nav: { how: string; features: string; parts: string; rules: string; limits: string; label: string }
  language: string
  statement: string
  lead: string
  open: string
  example: string
  phoneNote: string
  phoneOpen: string
  credit: string
  github: string
  pause: string
  play: string
  heroAlt: string
  howTitle: string
  steps: Feature[]
  partsTitle: string
  partsText: string
  categories: { power: string; control: string; motor: string; sensor: string; connection: string }
  rulesTitle: string
  rulesText: string
  ruleHead: { number: string; check: string }
  rules: [rule: string, text: string][]
  featuresTitle: string
  guide: Feature
  zones: Feature
  multi: Feature
  menu: Feature
  splice: Feature
  export: Feature
  share: Feature
  theme: Feature
  limitsTitle: string
  limits: string[]
  ctaTitle: string
  ctaText: string
  licence: string
}

export const content: Record<Lang, Content> = {
  tr: {
    title: 'ElectroWare: FRC robot elektrik kablolama simülatörü',
    description: 'FRC robotunun elektrik tesisatını tarayıcıda kur, 2026 oyun kitapçığı kurallarına göre denetle, adım adım rehberle robota uygula. Ücretsiz, hesap gerektirmez.',
    nav: { how: 'Nasıl çalışır', features: 'Özellikler', parts: 'Parçalar', rules: 'Kurallar', limits: 'Sınırları', label: 'Sayfa bölümleri' },
    language: 'Dil',
    statement: 'Robotun kablolarını önce ekranda çek, sonra robota.',
    lead: 'FRC elektrik tesisatı için ücretsiz bir simülatör. Gerçek parçaları yerleştir, kablola, 2026 oyun kitapçığına göre denetle ve adım adım kurulum rehberiyle robota uygula. Hesap yok, her şey tarayıcında.',
    open: 'Simülatörü aç',
    example: 'Örnek robotu aç',
    phoneNote: 'Simülatörde çizim yapmak için bilgisayar gerekiyor. Telefonda, paylaşılan bir projenin kurulum rehberini izleyebilirsin.',
    phoneOpen: 'Rehberi telefonda aç',
    credit: 'made by xouyi',
    github: 'GitHub',
    pause: 'Videoyu durdur',
    play: 'Videoyu oynat',
    heroAlt: 'Akü, ana şalter, PDH, roboRIO, radyo ve motorlar tuvale yerleştiriliyor, ardından kablolar tek tek çekiliyor.',
    howTitle: 'Dört adımda bir robot',
    steps: [
      { title: 'Parçaları yerleştir', text: 'Listeden bir parçaya tıkla ya da tuvale sürükle. Akü, ana şalter, PDH, roboRIO ve motorlar gerçek görselleriyle ve uçlarıyla gelir.', alt: 'Boş tuvale sırayla robot parçaları ekleniyor.' },
      { title: 'Kablola', text: 'Bir uca tıkla, köşeleri bırak, hedef uca tıkla. İmleç uca yapışır, uyumsuz uçlar reddedilir. +/− ve CAN H/L çiftlerini birlikte çekebilir, bir kabloya WAGO ile ek yapabilirsin.', alt: 'İmleçle akü, ana şalter ve PDH arasında köşeli kablo çiziliyor, ardından bir motora çift kablo çekiliyor.' },
      { title: 'Doğrula', text: 'Tek düğme devreyi denetler. Her bulgu ilgili kural numarasını söyler; tıklayınca tuval o parçaya gider. İstersen önerilen sigortaları da takar.', alt: 'Hatalı bir devrede Doğrula düğmesi eksik sigortayı, yanlış kablo rengini ve eksik RSL ışığını kural numaralarıyla listeliyor.' },
      { title: 'Rehberle kur', text: 'Kurulum sırası projenden üretilir. “Şimdi burayı yap” denen madde tuvalde parlar; Sonraki ile ilerle, biten maddeyi işaretle.', alt: 'Kurulum rehberinde maddeler arasında ilerlendikçe tuval ilgili parçaya odaklanıyor.' },
    ],
    partsTitle: 'Parça kataloğu',
    partsText: 'Uç konumları ve kabul ettikleri kablo kalınlıkları üretici belgelerinden ve oyun kitapçığından alındı.',
    categories: { power: 'Güç', control: 'Kontrol', motor: 'Motor', sensor: 'Sensör', connection: 'Bağlantı' },
    rulesTitle: 'Kural denetimi',
    rulesText: '2026 FRC oyun kitapçığının elektrik kurallarından bazıları. Kitapçıkta geçmeyen iyi uygulama uyarıları ayrıca işaretlenir.',
    ruleHead: { number: 'Kural', check: 'Neye bakar' },
    rules: [
      ['R601', 'Robotta tek bir 12 V akü olmalı.'],
      ['R609', 'Akü, 120 A ana şalter ve güç dağıtım kartı yolu doğru kurulmalı.'],
      ['R615', 'roboRIO, 10 A korumalı kendi PD kanalından beslenmeli.'],
      ['R622', 'Kablo, arkasındaki sigorta ya da şaltere göre yeterince kalın olmalı.'],
      ['R624', 'Artı ve eksi hatlar doğru renkte olmalı.'],
      ['R703', 'roboRIO Ethernet ucu radyoya doğrudan bağlanmalı.'],
      ['R709', 'RSL roboRIO’ya bağlı ve sabit yanacak şekilde köprülenmiş olmalı.'],
      ['R717', 'CANivore ile eklenen her CAN hattı ayrıca denetlenir.'],
    ],
    featuresTitle: 'Çizerken ve kurarken',
    guide: { title: 'Telefonda kurulum rehberi', text: 'Projeyi bağlantı olarak gönder, telefonda aç: rehber ve küçük şema robotun başında yanında olur. Üreticinin verdiği yerlerde soyma uzunluğu yazar; mm ya da inç seçebilirsin.', alt: 'Telefon görünümünde küçük devre şeması ve altında işaretlenebilir kurulum maddeleri.' },
    zones: { title: 'Alanlar ve notlar', text: 'Sürüş, atıcı, alım gibi alt sistemleri adlandırılmış alanlarla ayır; tuvale serbest notlar bırak.', alt: 'Sol sürüş, sağ sürüş ve kontrol alanlarına ayrılmış swerve devresi ve üstünde bir CAN hattı notu.' },
    multi: { title: 'Çoklu seçim ve kopyala yapıştır', text: 'Shift ile kutu çizip bir modülü seç, birlikte taşı, hizala, kopyala. Kablolar ve ayarlar da gelir; başka sekmeye bile yapıştırılır.', alt: 'Seçili altı parça ve sağ panelde hizalama, dağıtma, kopyalama düğmeleri.' },
    menu: { title: 'Sağ tık menüsü', text: 'Parçada, kabloda, alanda, notta ve boş tuvalde ilgili eylemler. Her eylem tek adımda geri alınır.', alt: 'Bir kablonun sağ tık menüsü: köşe ekle, renk, kalınlık, ek yap, buradan kablo çek, sil.' },
    splice: { title: 'WAGO ile ek', text: 'Kabloya “Ek yap” de: kalınlığa ve akıma uyan en küçük WAGO 221 kesim yerine oturur, üçüncü ucu yeni dal için boş kalır.', alt: 'CAN H ve CAN L kablolarında yan yana iki WAGO 221 konnektörü.' },
    export: { title: 'Dışa aktarma', text: 'Şemayı PNG ya da SVG olarak al, yazdır ya da PDF yap, malzeme listesini sigortalar ve kablo uzunluklarıyla CSV olarak indir, projeyi JSON olarak sakla.', alt: 'Dosya menüsünde PNG, SVG, yazdır, malzeme listesi CSV ve proje JSON seçenekleri.' },
    share: { title: 'Bağlantıyla paylaş', text: 'Projenin tamamı bağlantının içindedir: sunucuya bir şey yüklenmez. Takım arkadaşın bağlantıyı açınca aynı devreyi görür.', alt: 'Dosya menüsünde Paylaş (bağlantıyı kopyala) seçeneği.' },
    theme: { title: 'Koyu ve açık tema', text: 'Atölye ışığında açık tema, gece koyu tema. Dışa aktarırken açık zemin de seçilebilir.', alt: 'Açık temada swerve şasi devresi.' },
    limitsTitle: 'Ne değildir',
    limits: [
      'Planlama ve öğrenme aracıdır, resmi bir robot denetimi (inspection) aracı değildir. Denetimden geçmek bu programın onayına bağlı değildir.',
      'Kuralların hepsini denetlemez. Her zaman oyun kitapçığının güncel sürümüne bak.',
      'FIRST ya da üreticilerle bağlantılı değildir; onların onayını ya da desteğini taşımaz. Ürün adları, fotoğrafları ve markalar sahiplerine aittir.',
    ],
    ctaTitle: 'Kabloyu kesmeden önce dene',
    ctaText: 'Boş tuvalden başla ya da hazır swerve örneğini kurcala.',
    licence: 'Kod MIT lisanslıdır.',
  },
  en: {
    title: 'ElectroWare: FRC robot wiring simulator',
    description: 'Build your FRC robot’s wiring in the browser, check it against the 2026 game manual rules and follow a step-by-step guide on the robot. Free, no account.',
    nav: { how: 'How it works', features: 'Features', parts: 'Parts', rules: 'Rules', limits: 'Limits', label: 'Page sections' },
    language: 'Language',
    statement: 'Wire your robot on screen before you wire the robot.',
    lead: 'A free simulator for FRC electrical wiring. Place real parts, wire them, check them against the 2026 game manual and follow a step-by-step build guide on the robot. No account; everything stays in your browser.',
    open: 'Open the simulator',
    example: 'Open the example robot',
    phoneNote: 'Drawing in the simulator needs a computer. On a phone you can follow the build guide of a shared project.',
    phoneOpen: 'Open the guide on this phone',
    credit: 'made by xouyi',
    github: 'GitHub',
    pause: 'Pause video',
    play: 'Play video',
    heroAlt: 'A battery, main breaker, PDH, roboRIO, radio and motors appear on the canvas, then the wires are run one by one.',
    howTitle: 'A robot in four steps',
    steps: [
      { title: 'Place the parts', text: 'Click a part in the list or drag it onto the canvas. Battery, main breaker, PDH, roboRIO and motors come with their real pictures and terminals.', alt: 'Robot parts are added one after another to an empty canvas.' },
      { title: 'Wire them', text: 'Click a pin, drop corners, click the target pin. The pointer snaps to pins and incompatible ones are refused. Run +/− and CAN H/L pairs together, and splice into a wire with a WAGO.', alt: 'The pointer draws a cornered wire from the battery through the main breaker to the PDH, then a paired wire to a motor.' },
      { title: 'Check', text: 'One button checks the circuit. Each finding names its rule number; click it and the canvas goes to that part. It can fit the suggested fuses for you.', alt: 'On a faulty circuit the Check button lists a missing fuse, a wrong wire colour and a missing RSL with rule numbers.' },
      { title: 'Build with the guide', text: 'The assembly order is made from your project. The item to do now lights up on the canvas; press Next to move on and tick what is done.', alt: 'As the build guide moves from item to item, the canvas focuses the part in question.' },
    ],
    partsTitle: 'Parts catalog',
    partsText: 'Terminal positions and accepted wire gauges come from manufacturer documentation and the game manual.',
    categories: { power: 'Power', control: 'Control', motor: 'Motors', sensor: 'Sensors', connection: 'Connectors' },
    rulesTitle: 'Rule checking',
    rulesText: 'Some of the electrical rules of the 2026 FRC game manual it checks. Good-practice warnings the manual does not state are marked as such.',
    ruleHead: { number: 'Rule', check: 'What it looks at' },
    rules: [
      ['R601', 'The robot has exactly one 12 V battery.'],
      ['R609', 'The battery, 120 A main breaker and power distribution path is correct.'],
      ['R615', 'The roboRIO is fed from its own PD channel with 10 A protection.'],
      ['R622', 'A wire is thick enough for the fuse or breaker in front of it.'],
      ['R624', 'Positive and negative wires have the right colours.'],
      ['R703', 'The roboRIO Ethernet port goes straight to the radio.'],
      ['R709', 'The RSL is on the roboRIO and jumpered to stay solid.'],
      ['R717', 'Every CAN bus a CANivore adds is checked on its own.'],
    ],
    featuresTitle: 'While drawing and building',
    guide: { title: 'Build guide on your phone', text: 'Send the project as a link and open it on a phone: the guide and a small diagram come with you to the robot. Strip lengths are listed where the vendor gives one, in mm or inches.', alt: 'Phone view with a small circuit diagram above a tickable list of build items.' },
    zones: { title: 'Zones and notes', text: 'Separate subsystems such as drive, shooter and intake into named zones, and leave free notes on the canvas.', alt: 'A swerve circuit split into left drive, right drive and control zones, with a note about the CAN chain.' },
    multi: { title: 'Multi-select and copy-paste', text: 'Shift-drag a box around a module, move it as one, align it, copy it. Its wires and settings come along, even into another tab.', alt: 'Six selected parts, with align, distribute and copy buttons in the side panel.' },
    menu: { title: 'Right-click menu', text: 'The actions that fit a part, a wire, a zone, a note or empty canvas. Each one is a single undo step.', alt: 'The right-click menu of a wire: add corner, colour, gauge, splice, branch and delete.' },
    splice: { title: 'WAGO splices', text: 'Choose “Splice” on a wire: the smallest WAGO 221 that takes its gauge and current sits on the cut, with the third port free for a branch.', alt: 'Two WAGO 221 connectors side by side on the CAN H and CAN L wires.' },
    export: { title: 'Export', text: 'Save the diagram as PNG or SVG, print it or make a PDF, download the parts list with fuses and wire lengths as CSV, or keep the project as JSON.', alt: 'The File menu with PNG, SVG, print, parts list CSV and project JSON.' },
    share: { title: 'Share by link', text: 'The whole project is inside the link: nothing is uploaded to a server. A teammate who opens it sees the same circuit.', alt: 'The Share (copy link) item in the File menu.' },
    theme: { title: 'Dark and light', text: 'Light for a bright workshop, dark at night. Exports can use a light background too.', alt: 'The swerve chassis circuit in the light theme.' },
    limitsTitle: 'What it is not',
    limits: [
      'It is a planning and learning aid, not an official robot inspection tool. Passing inspection does not depend on this program.',
      'It does not check every rule. Always read the current version of the game manual.',
      'It is not affiliated with, endorsed by or sponsored by FIRST or the manufacturers. Product names, photos and trademarks belong to their owners.',
    ],
    ctaTitle: 'Try it before you cut a wire',
    ctaText: 'Start from an empty canvas or take the swerve example apart.',
    licence: 'The code is MIT licensed.',
  },
}
