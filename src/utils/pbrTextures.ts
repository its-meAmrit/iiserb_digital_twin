import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function seededNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return [canvas, ctx];
}

function toTiledTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

let cachedAsphalt: PbrTextureSet | null = null;
let cachedConcrete: PbrTextureSet | null = null;
let cachedBrick: PbrTextureSet | null = null;
let cachedTerrain: PbrTextureSet | null = null;
let cachedFoliage: PbrTextureSet | null = null;

export function getAsphaltPbr(): PbrTextureSet | null {
  if (typeof document === 'undefined') return null;
  if (cachedAsphalt) return cachedAsphalt;

  const size = 128;
  const [cMap, ctxMap] = makeCanvas(size);
  const [cBump, ctxBump] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);

  const imgMap = ctxMap.createImageData(size, size);
  const imgBump = ctxBump.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g = seededNoise(x, y, 11);
      const fine = seededNoise(x * 2, y * 2, 23);
      const v = 96 + Math.round((g - 0.5) * 26 + (fine - 0.5) * 14);
      imgMap.data[idx] = v;
      imgMap.data[idx + 1] = v + 2;
      imgMap.data[idx + 2] = v + 5;
      imgMap.data[idx + 3] = 255;

      const b = 128 + Math.round((g - 0.5) * 90);
      imgBump.data[idx] = imgBump.data[idx + 1] = imgBump.data[idx + 2] = b;
      imgBump.data[idx + 3] = 255;

      const r = 205 + Math.round((fine - 0.5) * 40);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = r;
      imgRough.data[idx + 3] = 255;
    }
  }

  ctxMap.putImageData(imgMap, 0, 0);
  ctxBump.putImageData(imgBump, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  cachedAsphalt = {
    map: toTiledTexture(cMap, 1, 1, true),
    bumpMap: toTiledTexture(cBump, 1, 1, false),
    roughnessMap: toTiledTexture(cRough, 1, 1, false),
  };
  return cachedAsphalt;
}

export function getConcretePbr(): PbrTextureSet | null {
  if (typeof document === 'undefined') return null;
  if (cachedConcrete) return cachedConcrete;

  const size = 128;
  const [cMap, ctxMap] = makeCanvas(size);
  const [cBump, ctxBump] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);

  const imgMap = ctxMap.createImageData(size, size);
  const imgBump = ctxBump.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = seededNoise(x, y, 37);
      const streak = Math.sin((y / size) * Math.PI * 8) * 4;
      const base = Math.min(255, Math.max(0, 224 + Math.round((n - 0.5) * 18 + streak)));
      imgMap.data[idx] = base;
      imgMap.data[idx + 1] = base - 2;
      imgMap.data[idx + 2] = base - 6;
      imgMap.data[idx + 3] = 255;

      const b = 128 + Math.round((n - 0.5) * 48);
      imgBump.data[idx] = imgBump.data[idx + 1] = imgBump.data[idx + 2] = b;
      imgBump.data[idx + 3] = 255;

      const r = 212 + Math.round((n - 0.5) * 32);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = r;
      imgRough.data[idx + 3] = 255;
    }
  }

  ctxMap.putImageData(imgMap, 0, 0);
  ctxBump.putImageData(imgBump, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  cachedConcrete = {
    map: toTiledTexture(cMap, 1, 1, true),
    bumpMap: toTiledTexture(cBump, 1, 1, false),
    roughnessMap: toTiledTexture(cRough, 1, 1, false),
  };
  return cachedConcrete;
}

export function getBrickPbr(): PbrTextureSet | null {
  if (typeof document === 'undefined') return null;
  if (cachedBrick) return cachedBrick;

  const size = 128;
  const [cMap, ctxMap] = makeCanvas(size);
  const [cBump, ctxBump] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);

  const imgMap = ctxMap.createImageData(size, size);
  const imgBump = ctxBump.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);

  const brickH = 16;
  const brickW = 32;

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / brickH);
    const localY = y % brickH;
    const offsetX = (row % 2) * (brickW / 2);

    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const sx = (x + offsetX) % size;
      const col = Math.floor(sx / brickW);
      const localX = sx % brickW;

      const isMortar = localY < 2 || localX < 2;
      const grain = seededNoise(x, y, 59);
      const brickTone = (seededNoise(col, row, 71) - 0.5) * 20;

      if (isMortar) {
        imgMap.data[idx] = 202;
        imgMap.data[idx + 1] = 196;
        imgMap.data[idx + 2] = 186;
        imgBump.data[idx] = imgBump.data[idx + 1] = imgBump.data[idx + 2] = 70;
        imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = 235;
      } else {
        const lum = Math.min(255, Math.max(150, Math.round(218 + brickTone + (grain - 0.5) * 14)));
        imgMap.data[idx] = lum;
        imgMap.data[idx + 1] = Math.round(lum * 0.91);
        imgMap.data[idx + 2] = Math.round(lum * 0.86);
        imgBump.data[idx] = imgBump.data[idx + 1] = imgBump.data[idx + 2] = 165 + Math.round((grain - 0.5) * 35);
        imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = 195 + Math.round((grain - 0.5) * 25);
      }
      imgMap.data[idx + 3] = 255;
      imgBump.data[idx + 3] = 255;
      imgRough.data[idx + 3] = 255;
    }
  }

  ctxMap.putImageData(imgMap, 0, 0);
  ctxBump.putImageData(imgBump, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  cachedBrick = {
    map: toTiledTexture(cMap, 0.22, 0.22, true),
    bumpMap: toTiledTexture(cBump, 0.22, 0.22, false),
    roughnessMap: toTiledTexture(cRough, 0.22, 0.22, false),
  };
  return cachedBrick;
}

export function getTerrainGrassPbr(): PbrTextureSet | null {
  if (typeof document === 'undefined') return null;
  if (cachedTerrain) return cachedTerrain;

  const size = 128;
  const [cMap, ctxMap] = makeCanvas(size);
  const [cBump, ctxBump] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);

  const imgMap = ctxMap.createImageData(size, size);
  const imgBump = ctxBump.createImageData(size, size);
  const imgRough = ctxRough.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n1 = seededNoise(x, y, 91);
      const n2 = seededNoise(Math.floor(x / 3), Math.floor(y / 3), 103);
      const base = 228 + Math.round((n1 - 0.5) * 16 + (n2 - 0.5) * 14);
      imgMap.data[idx] = Math.min(255, base);
      imgMap.data[idx + 1] = Math.min(255, base + 2);
      imgMap.data[idx + 2] = Math.min(255, base - 4);
      imgMap.data[idx + 3] = 255;

      const b = 128 + Math.round((n1 - 0.5) * 55);
      imgBump.data[idx] = imgBump.data[idx + 1] = imgBump.data[idx + 2] = b;
      imgBump.data[idx + 3] = 255;

      const r = 224 + Math.round((n2 - 0.5) * 28);
      imgRough.data[idx] = imgRough.data[idx + 1] = imgRough.data[idx + 2] = r;
      imgRough.data[idx + 3] = 255;
    }
  }

  ctxMap.putImageData(imgMap, 0, 0);
  ctxBump.putImageData(imgBump, 0, 0);
  ctxRough.putImageData(imgRough, 0, 0);

  cachedTerrain = {
    map: toTiledTexture(cMap, 48, 48, true),
    bumpMap: toTiledTexture(cBump, 48, 48, false),
    roughnessMap: toTiledTexture(cRough, 48, 48, false),
  };
  return cachedTerrain;
}

export function getFoliagePbr(): PbrTextureSet | null {
  if (typeof document === 'undefined') return null;
  if (cachedFoliage) return cachedFoliage;

  const size = 128;
  const [cMap, ctxMap] = makeCanvas(size);
  const [cBump, ctxBump] = makeCanvas(size);
  const [cRough, ctxRough] = makeCanvas(size);

  ctxMap.clearRect(0, 0, size, size);
  ctxBump.fillStyle = '#505050';
  ctxBump.fillRect(0, 0, size, size);
  ctxRough.fillStyle = '#dcdcdc';
  ctxRough.fillRect(0, 0, size, size);

  // Draw dense overlapping botanical leaf clusters with alpha cutouts
  for (let i = 0; i < 165; i++) {
    const lx = seededNoise(i, 1, 131) * size;
    const ly = seededNoise(i, 2, 137) * size;
    const rx = 5 + seededNoise(i, 3, 139) * 8;
    const ry = 3 + seededNoise(i, 4, 149) * 5;
    const rot = seededNoise(i, 5, 151) * Math.PI * 2;
    const shade = Math.round(165 + seededNoise(i, 6, 157) * 85);

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const cx = lx + ox;
        const cy = ly + oy;
        if (cx < -16 || cx > size + 16 || cy < -16 || cy > size + 16) continue;

        ctxMap.save();
        ctxMap.translate(cx, cy);
        ctxMap.rotate(rot);
        ctxMap.fillStyle = `rgb(${Math.round(shade * 0.85)}, ${shade}, ${Math.round(shade * 0.78)})`;
        ctxMap.beginPath();
        ctxMap.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctxMap.fill();
        ctxMap.restore();

        ctxBump.save();
        ctxBump.translate(cx, cy);
        ctxBump.rotate(rot);
        const bVal = 140 + Math.round(seededNoise(i, 7, 163) * 100);
        ctxBump.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
        ctxBump.beginPath();
        ctxBump.ellipse(0, 0, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
        ctxBump.fill();
        ctxBump.restore();
      }
    }
  }

  cachedFoliage = {
    map: toTiledTexture(cMap, 2, 2, true),
    bumpMap: toTiledTexture(cBump, 2, 2, false),
    roughnessMap: toTiledTexture(cRough, 2, 2, false),
  };
  return cachedFoliage;
}
