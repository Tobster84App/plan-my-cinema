/** Texte zur Raumform (Dachschräge, Aussparung). */
import type { Lang } from '../lib/format';

const de = {
  legend: 'Raumform',
  intro: 'Ist dein Raum nicht einfach rechteckig? Trag oben die äußersten Maße ein und füge hier Dachschrägen oder ausgesparte Bereiche hinzu.',
  addSlope: '+ Dachschräge',
  addCutout: '+ Aussparung (Ecke, Nische, Schacht)',
  slope: 'Dachschräge',
  side: 'an welcher Wand',
  sides: { left: 'links', right: 'rechts', front: 'Leinwandwand', back: 'Rückwand' } as Record<string, string>,
  knee: 'Höhe an der Wand (Kniestock)',
  depth: 'volle Raumhöhe ab Abstand zur Wand',
  slopeHint: 'Beispiel: Die Wand ist 1,2 m hoch, dann steigt die Decke schräg an und ist ab 1,5 m Abstand von der Wand so hoch wie oben eingetragen.',
  cutout: (i: number) => `Aussparung ${i}`,
  cutX: 'Abstand von der Leinwandwand',
  cutY: 'Abstand von der linken Wand',
  cutL: 'Länge (Richtung Rückwand)',
  cutW: 'Breite (Richtung rechte Wand)',
  cutHint: 'Ein Bereich, der nicht zum Raum gehört – über die ganze Höhe. Für einen L-förmigen Raum schneidest du eine Ecke aus, für eine Nische die Bereiche neben der Nische.',
  remove: 'entfernen',
  area: (a: string, v: string) => `Grundfläche ${a} · Luftvolumen ${v}`,
  notBox: 'Weil der Raum kein Quader ist, rechnet der Rechner Raummoden den Bass mit einer Wellen-Simulation statt mit der Formel für Quader.',
};
export type ShapeDict = typeof de;

const en: ShapeDict = {
  legend: 'Room shape',
  intro: 'Isn’t your room a simple rectangle? Enter the outer dimensions above, then add sloped ceilings or cut-out areas here.',
  addSlope: '+ Sloped ceiling',
  addCutout: '+ Cut-out (corner, alcove, shaft)',
  slope: 'Sloped ceiling',
  side: 'on which wall',
  sides: { left: 'left', right: 'right', front: 'screen wall', back: 'back wall' },
  knee: 'Height at the wall (knee wall)',
  depth: 'full room height from this distance to the wall',
  slopeHint: 'Example: the wall is 1.2 m high, then the ceiling slopes up and reaches the height entered above 1.5 m away from the wall.',
  cutout: (i) => `Cut-out ${i}`,
  cutX: 'Distance from the screen wall',
  cutY: 'Distance from the left wall',
  cutL: 'Length (towards the back wall)',
  cutW: 'Width (towards the right wall)',
  cutHint: 'An area that isn’t part of the room – over the full height. For an L-shaped room cut out one corner; for an alcove cut out the areas next to it.',
  remove: 'remove',
  area: (a, v) => `Floor area ${a} · air volume ${v}`,
  notBox: 'Because the room isn’t a box, the room modes calculator works out the bass with a wave simulation instead of the box formula.',
};

export const SHAPE_UI: Record<Lang, ShapeDict> = { de, en };
