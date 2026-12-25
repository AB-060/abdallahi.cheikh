// Converts the OFL "Anton" font (from @fontsource) into the typeface JSON format consumed by
// three.js FontLoader / drei <Text3D>. Output: public/fonts/anton.typeface.json
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';

const src = 'node_modules/@fontsource/anton/files/anton-latin-400-normal.woff';
const out = 'public/fonts/anton.typeface.json';
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?-—_/&@#()+\'"’→←↓';

const buf = fs.readFileSync(src);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const r = (v) => Math.round(v);
const glyphs = {};
for (const ch of CHARS) {
  const g = font.charToGlyph(ch);
  if (!g || (g.index === 0 && ch !== ' ')) continue;
  const cmds = g.getPath(0, 0, font.unitsPerEm).commands; // y down -> flip below
  let o = '';
  for (const c of cmds) {
    if (c.type === 'M') o += `m ${r(c.x)} ${r(-c.y)} `;
    else if (c.type === 'L') o += `l ${r(c.x)} ${r(-c.y)} `;
    else if (c.type === 'Q') o += `q ${r(c.x)} ${r(-c.y)} ${r(c.x1)} ${r(-c.y1)} `;
    else if (c.type === 'C') o += `b ${r(c.x)} ${r(-c.y)} ${r(c.x1)} ${r(-c.y1)} ${r(c.x2)} ${r(-c.y2)} `;
  }
  const bb = g.getBoundingBox();
  glyphs[ch] = { ha: r(g.advanceWidth), x_min: r(bb.x1), x_max: r(bb.x2), o: o.trim() };
}
const json = {
  glyphs,
  familyName: 'Anton',
  ascender: r(font.ascender),
  descender: r(font.descender),
  underlinePosition: r(font.tables.post?.underlinePosition ?? -100),
  underlineThickness: r(font.tables.post?.underlineThickness ?? 50),
  boundingBox: { xMin: r(font.tables.head.xMin), yMin: r(font.tables.head.yMin), xMax: r(font.tables.head.xMax), yMax: r(font.tables.head.yMax) },
  resolution: font.unitsPerEm,
  original_font_information: { format: 0, fontFamily: 'Anton', license: 'SIL Open Font License 1.1' },
  cssFontWeight: 'normal',
  cssFontStyle: 'normal',
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(json));
console.log(`wrote ${out}: ${Object.keys(glyphs).length} glyphs, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
