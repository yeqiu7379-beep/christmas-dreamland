// ============================================================
// Town layout — one source of truth for positions shared by
// world building, lighting, collision and interaction.
// Angle convention: x = cos(a), z = sin(a).  North = -Z.
// ============================================================
const rad = (d) => (d * Math.PI) / 180;
const P = (deg, r) => ({ x: Math.cos(rad(deg)) * r, z: Math.sin(rad(deg)) * r });

export const LAYOUT = {
  plazaRadius: 13.5,
  boundsRadius: 47,
  tree: { x: 0, z: 0, height: 17.4 },
  eyeHeight: 2.4,

  // Four diagonal snow roads running out from the plaza
  roads: [45, 135, 225, 315].map((deg) => ({
    deg, start: 13.0, end: 47.0, width: 5.2,
    x: Math.cos(rad(deg)) * 30.0, z: Math.sin(rad(deg)) * 30.0,
  })),

  // Street lamps ringing the plaza
  lamps: [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((deg) => {
    const p = P(deg, 15.6);
    return { ...p, deg, y: 0 };
  }),
  dockLamps: [{ x: -30.6, z: 30.2 }, { x: -24.4, z: 30.2 }],

  lake: { x: -26, z: 41, rx: 16, rz: 10 },
  dock: { x: -27.5, zStart: 29.2, zEnd: 38.2, y: 0.42, width: 2.2 },

  // Special buildings (front faces the plaza)
  specials: {
    workshop: { x: 0, z: -26.8, rot: 0, title: '圣诞老人工作室', en: "SANTA'S WORKSHOP" },
    giftshop: { x: 27.0, z: 0, rot: -Math.PI / 2, title: '圣诞礼品店', en: 'GIFT SHOP' },
    cabin: { x: -27.2, z: 1.5, rot: Math.PI / 2, title: '壁炉小屋', en: 'COZY CABIN' },
  },

  // Regular timber houses: [angle, radius, variant]
  houses: [
    { angle: 90, r: 26.2, variant: 0, scale: 0.92 },   // south gate house
    { angle: 20, r: 34.8, variant: 1, scale: 1.0 },
    { angle: 70, r: 35.2, variant: 2, scale: 0.95 },
    { angle: 110, r: 35.4, variant: 0, scale: 1.0 },
    { angle: 160, r: 34.6, variant: 2, scale: 1.02 },
    { angle: 200, r: 34.6, variant: 1, scale: 0.96 },
    { angle: 250, r: 34.8, variant: 2, scale: 1.0 },
    { angle: 290, r: 34.8, variant: 0, scale: 1.04 },
    { angle: 340, r: 34.8, variant: 1, scale: 0.98 },
  ].map((h) => {
    const p = P(h.angle, h.r);
    return {
      ...h, x: p.x, z: p.z,
      rot: Math.atan2(-p.x, -p.z), // face the plaza
    };
  }),

  // Hidden gifts (6)
  gifts: [
    { id: 'g1', x: 3.1, y: 0, z: -5.0, rot: 0.5, wrap: 'toyRed', ribbon: 'toyGold', name: '松影之礼', clue: '巨松的阴影之后，藏着一份安静的心意。' },
    { id: 'g2', x: -27.5, y: 0.44, z: 37.6, rot: 1.2, wrap: 'toyBlue', ribbon: 'toyGold', name: '冰湖之礼', clue: '沿着西南雪路一直走，在冰湖木栈道的尽头。' },
    { id: 'g3', x: 30.9, y: 0, z: 4.2, rot: -0.4, wrap: 'toyGreen', ribbon: 'toyRed', name: '橱窗之礼', clue: '礼品店的后巷里，礼盒堆旁露出了一角缎带。' },
    { id: 'g4', x: -31.2, y: 0, z: -3.4, rot: 0.9, wrap: 'toyCream', ribbon: 'toyRed', name: '炉火之礼', clue: '壁炉小屋的柴堆后面，透着一点暖光。' },
    { id: 'g5', x: -8.6, y: 0, z: -29.6, rot: 2.1, wrap: 'toyGold', ribbon: 'toyRed', name: '工坊之礼', clue: '圣诞老人工作室侧面的礼物箱后。' },
    { id: 'g6', x: -16.8, y: 0, z: 8.6, rot: -1.1, wrap: 'toyBlue', ribbon: 'toyCream', name: '雪堆之礼', clue: '广场西南角的路灯下，雪堆背后有微光闪烁。' },
  ],

  // Interior cabin scene lives far away so it never mixes with the town
  interior: { x: 300, y: 0, z: 0 },
};

export const degToRad = rad;