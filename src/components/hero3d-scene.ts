import * as THREE from 'three';

/** On-brand colors (mirrors src/index.css design tokens). */
export const BRAND = {
  navy: 0x101d36,
  blue: 0x2257ee,
  blueSoft: 0xedf2ff,
  ink: 0x111c33,
  line: 0xe5e9f0,
  paper: 0xffffff,
  green: 0x16865d,
  gold: 0xe0a32c,
} as const;

const std = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.1, roughness: 0.55, ...opts });

/** A clean stylized auction gavel. */
export function buildGavel(mobile = false): THREE.Group {
  const group = new THREE.Group();
  group.name = 'gavel';

  const seg = mobile ? 16 : 32;
  const wood = std(BRAND.gold, { metalness: 0.15, roughness: 0.45 });
  const metal = std(0xc8d0dc, { metalness: 0.9, roughness: 0.25 });
  const dark = std(BRAND.navy, { metalness: 0.3, roughness: 0.5 });

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.42, seg), wood);
  head.name = 'gavel-head';
  head.rotation.z = Math.PI / 2;
  head.position.y = 0.34;
  head.castShadow = true;

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, seg), wood);
  handle.name = 'gavel-handle';
  handle.position.y = -0.02;
  handle.rotation.z = Math.PI / 7;
  handle.castShadow = true;

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, seg), dark);
  grip.name = 'gavel-grip';
  grip.position.y = -0.28;
  grip.rotation.z = Math.PI / 7;

  const ferrule = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, seg), metal);
  ferrule.name = 'gavel-ferrule';
  ferrule.position.y = 0.16;
  ferrule.rotation.x = Math.PI / 2;
  ferrule.rotation.z = Math.PI / 7;

  const soundBlock = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.32), wood);
  soundBlock.name = 'gavel-sound-block';
  soundBlock.position.y = -0.16;
  soundBlock.castShadow = true;
  soundBlock.receiveShadow = true;

  group.add(head, handle, grip, ferrule, soundBlock);
  return group;
}

/** Canvas-generated ₱ texture; safe no-op stub when no DOM (SSR/test). */
function makePesoTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    return new THREE.CanvasTexture({} as unknown as HTMLCanvasElement);
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#101d36';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff7e6';
    ctx.font = 'bold 150px "Fraunces", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₱', size / 2, size / 2 + 8);
    // subtle inner ring
    ctx.strokeStyle = 'rgba(255,247,230,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.38, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** A 3D Philippine peso coin, embossed ₱, with a thin metal rim. */
export function buildPesoCoin(mobile = false): THREE.Group {
  const group = new THREE.Group();
  group.name = 'peso-coin';

  const seg = mobile ? 32 : 48;
  const radius = 0.5;
  const depth = 0.07;
  const tex = makePesoTexture();

  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    metalness: 0.55,
    roughness: 0.35,
    map: tex,
    emissive: BRAND.gold,
    emissiveIntensity: 0.04,
  });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xe6d6a3, metalness: 0.85, roughness: 0.3 });

  const front = new THREE.Mesh(new THREE.CircleGeometry(radius, seg), faceMat);
  front.name = 'coin-front';
  front.position.z = depth / 2;

  const back = new THREE.Mesh(new THREE.CircleGeometry(radius, seg), faceMat.clone());
  back.name = 'coin-back';
  back.rotation.y = Math.PI;
  back.position.z = -depth / 2;

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, seg, 1, true), sideMat);
  rim.name = 'coin-rim';
  rim.rotation.x = Math.PI / 2;

  const edge = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.94, 0.018, mobile ? 6 : 10, seg),
    new THREE.MeshStandardMaterial({
      color: 0xf8df9a,
      metalness: 0.8,
      roughness: 0.28,
    })
  );
  edge.name = 'coin-edge';
  edge.position.z = depth / 2 + 0.003;

  group.add(front, back, rim, edge);
  return group;
}

/** A glass market vitrine containing a small good find. */
export function buildVitrine(mobile = false): THREE.Group {
  const group = new THREE.Group();
  group.name = 'vitrine';

  const seg = mobile ? 16 : 24;
  const w = 0.7;
  const h = 0.62;

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, w),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.16,
      transmission: 0.92,
      roughness: 0.06,
      metalness: 0,
      thickness: 0.4,
      ior: 1.45,
      clearcoat: 1,
    })
  );
  glass.name = 'vitrine-glass';
  glass.position.y = h / 2 + 0.18;

  // frame edges
  const frameMat = std(BRAND.navy, { metalness: 0.4, roughness: 0.4 });
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, w)),
    new THREE.LineBasicMaterial({ color: BRAND.blue, transparent: true, opacity: 0.5 })
  );
  edges.position.copy(glass.position);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.12, seg), frameMat);
  base.name = 'vitrine-base';
  base.position.y = 0.06;

  // content: a small glowing good find
  const content = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.2, mobile ? 0 : 1),
    std(BRAND.blue, { metalness: 0.3, roughness: 0.25, emissive: BRAND.blue, emissiveIntensity: 0.25 })
  );
  content.name = 'vitrine-content';
  content.position.y = glass.position.y;
  content.castShadow = true;

  group.add(base, glass, edges, content);
  return group;
}

/** Wrap any object as an organized "custom slot" subject. */
export function buildCustomSlot(inner: THREE.Object3D): THREE.Group {
  const slot = new THREE.Group();
  slot.name = 'custom-slot';
  slot.add(inner);
  return slot;
}

/** A clean procedural placeholder for slot 4 until a .glb is loaded. */
function buildCustomPlaceholder(mobile = false): THREE.Object3D {
  const group = new THREE.Group();
  group.name = 'custom-placeholder';
  const seg = mobile ? 16 : 32;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.14, seg), std(BRAND.navy));
  base.position.y = 0.07;
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 0),
    std(BRAND.green, { metalness: 0.3, roughness: 0.2, emissive: BRAND.green, emissiveIntensity: 0.22 })
  );
  gem.position.y = 0.42;
  gem.castShadow = true;
  group.add(base, gem);
  return group;
}

/** A clean organized "gallery stage" grid holding all four subjects. */
export function buildOrganizedStage(mobile = false): { stage: THREE.Group; slots: THREE.Object3D[] } {
  const stage = new THREE.Group();
  stage.name = 'stage';
  stage.position.y = mobile ? -0.02 : 0.02;

  const cell = mobile ? 1.05 : 1.35;
  const cells: Array<[number, number]> = [
    [-cell / 2, -cell / 2],
    [cell / 2, -cell / 2],
    [-cell / 2, cell / 2],
    [cell / 2, cell / 2],
  ];

  const subjects: THREE.Object3D[] = [
    buildGavel(mobile),
    buildPesoCoin(mobile),
    buildVitrine(mobile),
    buildCustomSlot(buildCustomPlaceholder(mobile)),
  ];

  // organized pedestal grid
  const pedMat = std(BRAND.line, { metalness: 0.05, roughness: 0.8 });
  const pedSize = mobile ? 0.78 : 0.92;
  cells.forEach(([x, z], i) => {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(pedSize / 2, pedSize / 2 + 0.04, 0.08, mobile ? 20 : 32), pedMat);
    pedestal.name = 'pedestal';
    pedestal.position.set(x, -0.22, z);
    pedestal.receiveShadow = true;
    stage.add(pedestal);

    const slot = subjects[i];
    slot.position.set(x, 0, z);
    stage.add(slot);
  });

  // tidy floor plate
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(cell * 2 + 0.4, 0.06, cell * 2 + 0.4),
    std(0xf7f9fc, { roughness: 0.9 })
  );
  floor.name = 'stage-floor';
  floor.position.y = -0.28;
  floor.receiveShadow = true;
  stage.add(floor);

  return { stage, slots: subjects };
}

/** Recursively dispose geometry, materials and textures. */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = (obj as THREE.Mesh).material as
      | THREE.Material
      | THREE.Material[]
      | undefined;
    const disposeMat = (m: THREE.Material) => {
      for (const key of Object.keys(m) as (keyof THREE.Material)[]) {
        const value = m[key];
        if (value && typeof value === 'object' && 'isTexture' in value) {
          (value as THREE.Texture).dispose();
        }
      }
      m.dispose();
    };
    if (Array.isArray(material)) material.forEach(disposeMat);
    else if (material) disposeMat(material);
    const line = obj as THREE.LineSegments;
    if (line.material && !(obj as THREE.Mesh).material) {
      const lm = line.material as THREE.Material;
      lm.dispose();
    }
  });
}

/** Reduced-motion preference; safe when matchMedia is unavailable. */
export function shouldReduceMotion(mq: MediaQueryList | null | undefined): boolean {
  return Boolean(mq && mq.matches);
}

/** Cap devicePixelRatio for performance; lower cap on mobile. */
export function cappedPixelRatio(dpr: number, mobile: boolean): number {
  const cap = mobile ? 1.5 : 2;
  const safe = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return Math.min(safe, cap);
}

/** Mobile breakpoint (matches app CSS). */
export function isMobileViewport(width: number): boolean {
  return width < 768;
}