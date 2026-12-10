// Le bouton de langue : LATINE ◆ ENGLISH, la langue de la page en or.

import { Ink, REDUCED, V, svgOpen } from './lib.mjs';

export async function langSwitch(t) {
  const w = 280;
  const h = 40;
  const ink = new Ink();
  const word = (lang, x, anchor) =>
    `<text class="caps" x="${x}" y="25" font-size="12.5" letter-spacing="3.5" text-anchor="${anchor}" fill="${lang === t.lang ? V.gold : V.stone}">${ink.t('caps', lang === 'la' ? 'LATINE' : 'ENGLISH')}</text>`;
  const body = `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="${h / 2}" fill="${V.panel}" stroke="${V.gold}" stroke-opacity=".45"/>
${word('la', w / 2 - 14, 'end')}<rect x="${w / 2 - 2.5}" y="${h / 2 - 2.5}" width="5" height="5" transform="rotate(45 ${w / 2} ${h / 2})" fill="${V.gold}"/>${word('en', w / 2 + 17, 'start')}`;
  return `${svgOpen(w, h, 'LATINE · ENGLISH')}
<defs><style>
${await ink.css()}
${REDUCED}
</style></defs>
${body}
</svg>
`;
}
