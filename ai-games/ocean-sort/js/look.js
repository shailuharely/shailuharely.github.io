// Sunlit underwater palette: teal bounce, clear water and pearly highlights.
// Data only: the game integration can import these values without pulling in Three.js.
export const LOOK = {
  colors: {
    pink: 0xf92c91, yellow: 0xffd315, blue: 0x2799f5,
    purple: 0x8037e8, white: 0xf8fbff, cyan: 0x10d7ee,
    orange: 0xff982b, red: 0xf23d2b, green: 0x56dd38,
  },
  exposureNote: 'No tone mapping, sRGB output; bright neutral top light with cool blue bounce and no violet cast.',
  environmentIntensity: 0.5,
  hemisphere: { sky: 0xd8ffff, ground: 0x167b9a, intensity: 1.4 },
  sun: { color: 0xe6ffff, intensity: 1.95, position: [-7, 14, 13] },
  rim: { color: 0x63f8e7, intensity: 1.15, position: [9, 6, -6] },
  fill: { color: 0x8ce8ff, intensity: 0.72, position: [6, -3, 10] },
  chestLight: { color: 0xffeaa1, intensity: 5.5 },
  cube: { roughness: 0.29, clearcoat: 0.62, clearcoatRoughness: 0.14, selfGlow: 0.3, bevel: 0.13 },
  shadow: { rgb: '0,67,87', strong: 0.42, soft: 0.21 },
  numberOutline: {
    pink: '#722264', yellow: '#174382', blue: '#164a89',
    purple: '#4d188a', white: '#174a8d', cyan: '#164b89',
    orange: '#713b52', red: '#722264', green: '#1b607b',
  },
};
