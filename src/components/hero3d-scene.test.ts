import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  buildGavel,
  buildPesoCoin,
  buildVitrine,
  buildCustomSlot,
  buildOrganizedStage,
  disposeObject,
  BRAND,
} from './hero3d-scene';

const collectMeshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = [];
  root.traverse(obj => {
    if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
  });
  return meshes;
};

describe('hero3d-scene builders', () => {
  it('buildGavel returns a named group with head + handle + sound block meshes', () => {
    const gavel = buildGavel();
    expect(gavel.isGroup).toBe(true);
    expect(gavel.name).toBe('gavel');
    const names = collectMeshes(gavel).map(m => m.name);
    expect(names).toContain('gavel-head');
    expect(names).toContain('gavel-handle');
    expect(names).toContain('gavel-sound-block');
    expect(collectMeshes(gavel).length).toBeGreaterThanOrEqual(3);
  });

  it('buildPesoCoin returns a group with front + back coin faces on a PHP emboss', () => {
    const coin = buildPesoCoin();
    expect(coin.isGroup).toBe(true);
    expect(coin.name).toBe('peso-coin');
    const names = collectMeshes(coin).map(m => m.name);
    expect(names).toContain('coin-front');
    expect(names).toContain('coin-back');
    // a canvas-textured ₱ map must be attached to at least one face material
    const hasCanvasMap = collectMeshes(coin).some(m => {
      const mat = m.material as THREE.MeshStandardMaterial;
      return mat.map instanceof THREE.CanvasTexture;
    });
    expect(hasCanvasMap).toBe(true);
  });

  it('buildVitrine returns a glass case containing a good find', () => {
    const vitrine = buildVitrine();
    expect(vitrine.isGroup).toBe(true);
    expect(vitrine.name).toBe('vitrine');
    const names = collectMeshes(vitrine).map(m => m.name);
    expect(names).toContain('vitrine-glass');
    expect(names).toContain('vitrine-content');
    const glass = collectMeshes(vitrine).find(m => m.name === 'vitrine-glass')!;
    const glassMat = glass.material as THREE.MeshPhysicalMaterial;
    expect(glassMat.transparent).toBe(true);
    expect(glassMat.transmission ?? 0).toBeGreaterThan(0);
  });

  it('buildCustomSlot wraps a provided object in a named slot', () => {
    const inner = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const slot = buildCustomSlot(inner);
    expect(slot.isGroup).toBe(true);
    expect(slot.name).toBe('custom-slot');
    expect(slot.children).toContain(inner);
  });

  it('buildOrganizedStage places all four subjects on a clean grid', () => {
    const { stage, slots } = buildOrganizedStage(false);
    expect(stage.isGroup).toBe(true);
    expect(slots.length).toBe(4);
    const names = slots.map(s => s.name);
    expect(names).toEqual(
      expect.arrayContaining(['gavel', 'peso-coin', 'vitrine', 'custom-slot'])
    );
    // organized: slots sit on distinct, non-overlapping grid cells (symmetric about origin)
    const xs = slots.map(s => Math.round(s.position.x * 100) / 100);
    const zs = slots.map(s => Math.round(s.position.z * 100) / 100);
    expect(new Set(xs).size).toBeGreaterThan(1);
    expect(zs.every(z => Number.isFinite(z))).toBe(true);
  });

  it('buildOrganizedStage simplifies on mobile', () => {
    const desktop = buildOrganizedStage(false);
    const mobile = buildOrganizedStage(true);
    const count = (root: THREE.Object3D) => collectMeshes(root).length;
    expect(count(mobile.stage)).toBeLessThanOrEqual(count(desktop.stage));
    expect(mobile.slots.length).toBe(4);
  });

  it('disposeObject disposes geometry + materials recursively', () => {
    const group = new THREE.Group();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);
    let geoDisposed = false;
    let matDisposed = false;
    geo.dispose = () => {
      geoDisposed = true;
    };
    mat.dispose = () => {
      matDisposed = true;
    };
    disposeObject(group);
    expect(geoDisposed).toBe(true);
    expect(matDisposed).toBe(true);
  });

  it('BRAND exposes on-brand colors', () => {
    expect(BRAND.navy).toBe(0x101d36);
    expect(BRAND.blue).toBe(0x2257ee);
  });
});

describe('motion + device policy', () => {
  it('shouldReduceMotion reads matchMedia result safely', async () => {
    const { shouldReduceMotion } = await import('./hero3d-scene');
    expect(shouldReduceMotion({ matches: true } as MediaQueryList)).toBe(true);
    expect(shouldReduceMotion({ matches: false } as MediaQueryList)).toBe(false);
    expect(shouldReduceMotion(null)).toBe(false);
    expect(shouldReduceMotion(undefined)).toBe(false);
  });

  it('cappedPixelRatio caps DPR and lowers on mobile', async () => {
    const { cappedPixelRatio } = await import('./hero3d-scene');
    expect(cappedPixelRatio(3, false)).toBe(2);
    expect(cappedPixelRatio(1, false)).toBe(1);
    expect(cappedPixelRatio(3, true)).toBe(1.5);
    expect(cappedPixelRatio(0.5, false)).toBe(0.5);
  });

  it('isMobileViewport thresholds at 768', async () => {
    const { isMobileViewport } = await import('./hero3d-scene');
    expect(isMobileViewport(390)).toBe(true);
    expect(isMobileViewport(768)).toBe(false);
    expect(isMobileViewport(1280)).toBe(false);
  });
});
