// Textes du profil, en latin (README.md) et en anglais (README.en.md).
// `md` : le texte de chaque section, en Markdown GitHub ; les bandeaux s'intercalent entre elles.

export const LA = {
  lang: 'la',
  file: 'README.md',
  hero: { sub: 'PROGRAMMATOR · CIVITAS VATICANA' },
  skyAlt: 'Osmivm · caelum super Civitatem Vaticanam, nunc',
  works: {
    title: 'OPERA MEA',
    items: [
      { name: 'KADR', tag: 'Quidquid in quadro vides, capit.' },
      { name: 'ST DROP', tag: 'Fasciculos mittit et accipit.' },
    ],
  },
  end: { quote: 'Vale, viator.', sign: 'CIVITAS VATICANA · MMXXVI' },
  md: {
    about: `<h3 align="center">✠ De me ✠</h3>

<p align="center"><i>Siste, viator, et lege.</i></p>

- ✠ Salve! **Osmivm** nominor: in Civitate Vaticana habito et programmata scribo.
- ✠ Instrumenta fabrico simplicia et munda, quae secreta tua servant.
- ✠ Musica semper in auribus meis sonat.
- ✠ Ludos electronicos amo, plures quam ut paucos eligam.
- ✠ Regula mea: *ora et compila*.`,
    works: `<h3 align="center">✠ Opera mea ✠</h3>`,
    worksList: `- ✠ **kadr**: imagines quadri capit, notat, secreta sua sponte celat; volumina, motus et GIF, sine interrete. <sub>Windows · C#</sub>
- ✠ **ST Drop**: fasciculos per SwissTransfer mittit et accipit, ex fenestella fluitante; extensio Chromium haud officialis. <sub>JavaScript</sub>`,
    tools: `<h3 align="center">✠ Instrumenta quae amo ✠</h3>

<p align="center">C# · .NET · JavaScript · Node.js · PowerShell · Git · GitHub · HTML · CSS · VS Code · Windows</p>`,
    toolsCaption: `<p align="center"><i>Haec sunt arma mea.</i></p>`,
    now: `<h3 align="center">✠ Nunc ✠</h3>

- ✠ **kadr** perficio: imagines quae secreta celant.
- ✠ **ST Drop** expolio: iam ad versionem III pervenit.
- ✠ Hunc titulum in lapide sculpo, et tu eum iam legis.`,
    candles: `<h3 align="center">✠ Opera diurna ✠</h3>

<p align="center"><i>Nulla dies sine linea.</i></p>`,
    bye: `<p align="center"><i>Vale, viator. Pax tecum.</i> ✠</p>`,
  },
};

export const EN = {
  lang: 'en',
  file: 'README.en.md',
  hero: { sub: 'DEVELOPER · VATICAN CITY' },
  skyAlt: 'Osmivm · the sky over Vatican City, right now',
  works: {
    title: 'MY WORKS',
    items: [
      { name: 'KADR', tag: "Captures whatever's on your screen." },
      { name: 'ST DROP', tag: 'Sends and receives your files.' },
    ],
  },
  end: { quote: 'Farewell, traveler.', sign: 'VATICAN CITY · MMXXVI' },
  md: {
    about: `<h3 align="center">✠ About me ✠</h3>

<p align="center"><i>Stop, traveler, and read.</i></p>

- ✠ Salve! I'm **Osmivm**: I live in Vatican City and I write programs.
- ✠ I forge simple, clean tools that keep your secrets safe.
- ✠ Music is always playing in my ears.
- ✠ Video games? Far too many to pick just a few.
- ✠ My rule: *ora et compila*, pray and compile.`,
    works: `<h3 align="center">✠ My works ✠</h3>`,
    worksList: `- ✠ **kadr**: captures your screen, annotates it, hides sensitive details by itself; scrolling capture, video and GIF, fully offline. <sub>Windows · C#</sub>
- ✠ **ST Drop**: sends and receives files through SwissTransfer, from a floating widget; an unofficial Chromium extension. <sub>JavaScript</sub>`,
    tools: `<h3 align="center">✠ Tools I love ✠</h3>

<p align="center">C# · .NET · JavaScript · Node.js · PowerShell · Git · GitHub · HTML · CSS · VS Code · Windows</p>`,
    toolsCaption: `<p align="center"><i>These are my arms.</i></p>`,
    now: `<h3 align="center">✠ Right now ✠</h3>

- ✠ Finishing **kadr**: screenshots that keep your secrets.
- ✠ Polishing **ST Drop**: already at version III.
- ✠ Carving this very inscription, and you are reading it.`,
    candles: `<h3 align="center">✠ Daily work ✠</h3>

<p align="center"><i>Nulla dies sine linea: no day without a line.</i></p>`,
    bye: `<p align="center"><i>Farewell, traveler. Peace be with you.</i> ✠</p>`,
  },
};

/** Les outils, au dos des grands volumes de la bibliothèque. */
export const TOOLS = ['C#', '.NET', 'JavaScript', 'Node.js', 'PowerShell', 'Git', 'GitHub', 'HTML', 'CSS', 'VS Code', 'Windows'];
