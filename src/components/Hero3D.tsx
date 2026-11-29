import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  buildOrganizedStage,
  disposeObject,
  shouldReduceMotion,
  cappedPixelRatio,
  isMobileViewport,
  BRAND,
} from './hero3d-scene';
import './Hero3D.css';

const CUSTOM_MODEL_URL = '/models/good-find.glb';

function cleanModelMaterial(material: THREE.Material): void {
  material.side = THREE.FrontSide;
  material.needsUpdate = true;
  if (material instanceof THREE.MeshStandardMaterial) {
    material.envMapIntensity = 0.9;
  }
}

/**
 * Clean, organized Three.js hero scene. Layered behind DOM content;
 * aria-hidden + pointer-events:none; silent 2D fallback; reduced-motion safe;
 * disposes all GPU resources on unmount.
 */
export default function Hero3D() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFailed(true);
      return;
    }

    let disposed = false;
    let raf = 0;
    let running = false;
    let reduceMotion = false;

    const mobile = isMobileViewport(window.innerWidth);
    renderer.setPixelRatio(cappedPixelRatio(window.devicePixelRatio || 1, mobile));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = mobile ? 1.08 : 1.12;
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 1.95, mobile ? 4.2 : 3.75);
    camera.lookAt(0, 0.12, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;

    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(3, 5, 4);
    key.castShadow = !mobile;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 20;
    const fill = new THREE.DirectionalLight(BRAND.blueSoft, 0.5);
    fill.position.set(-4, 2, -3);
    const rim = new THREE.SpotLight(BRAND.blue, 0.8, 20, Math.PI / 5, 0.4, 1);
    rim.position.set(0, 5, -4);
    scene.add(ambient, key, fill, rim);

    const { stage, slots } = buildOrganizedStage(mobile);
    scene.add(stage);

    const spinSpeeds = [0.25, 0.35, 0.18, 0.3];
    const baseRotY = slots.map(s => s.rotation.y);
    const baseY = slots.map(s => s.position.y);

    const render = () => renderer.render(scene, camera);

    // optional custom Blender model in slot 4 (falls back to procedural placeholder)
    const loader = new GLTFLoader();
    const customSlot = stage.getObjectByName('custom-slot');
    loader.load(
      CUSTOM_MODEL_URL,
      gltf => {
        if (disposed || !customSlot) return;
        while (customSlot.children.length) customSlot.remove(customSlot.children[0]);
        const model = gltf.scene;
        model.name = 'custom-model';
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = (mobile ? 0.46 : 0.55) / maxDim;
        model.scale.setScalar(scale);
        model.position.set(
          -center.x * scale,
          -box.min.y * scale,
          -center.z * scale
        );
        model.traverse(o => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = !mobile;
            m.receiveShadow = !mobile;
            m.frustumCulled = true;
            if (Array.isArray(m.material)) {
              m.material.forEach(cleanModelMaterial);
            } else {
              cleanModelMaterial(m.material);
            }
          }
        });
        customSlot.add(model);
        if (reduceMotion) render();
      },
      undefined,
      () => {
        /* keep procedural placeholder */
      }
    );

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    reduceMotion = shouldReduceMotion(motionQuery);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (event: PointerEvent) => {
      pointer.tx = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (event.clientY / window.innerHeight - 0.5) * 2;
    };

    const startedAt = performance.now();

    function loop() {
      if (!running || disposed) return;
      const t = (performance.now() - startedAt) / 1000;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      stage.rotation.y = pointer.x * 0.12;
      stage.rotation.x = pointer.y * 0.06;
      slots.forEach((slot, i) => {
        slot.rotation.y = baseRotY[i] + t * spinSpeeds[i];
        slot.position.y = baseY[i] + Math.sin(t * 0.8 + i * 1.3) * 0.03;
      });
      render();
      raf = requestAnimationFrame(loop);
    }

    const startLoop = () => {
      if (reduceMotion || running || disposed) return;
      running = true;
      loop();
    };
    const stopLoop = () => {
      cancelAnimationFrame(raf);
      running = false;
    };

    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.setPixelRatio(
        cappedPixelRatio(window.devicePixelRatio || 1, isMobileViewport(window.innerWidth))
      );
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (reduceMotion) render();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      stopLoop();
    };
    const onContextRestored = () => {
      if (reduceMotion) render();
      else startLoop();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost as EventListener, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored as EventListener, false);

    const onMotionChange = () => {
      reduceMotion = shouldReduceMotion(motionQuery);
      if (reduceMotion) {
        stopLoop();
        render();
      } else if (!document.hidden) {
        startLoop();
      }
    };
    motionQuery?.addEventListener('change', onMotionChange);

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else if (!reduceMotion) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    if (reduceMotion) render();
    else startLoop();

    return () => {
      disposed = true;
      stopLoop();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      motionQuery?.removeEventListener('change', onMotionChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost as EventListener);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored as EventListener);
      disposeObject(stage);
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (failed) return null;

  return (
    <div className="hero-3d" ref={mountRef} aria-hidden="true">
      <div className="hero-3d-chips" aria-hidden="true">
        <span className="hero-3d-chip hero-3d-chip-live">LIVE</span>
        <span className="hero-3d-chip hero-3d-chip-php">₱</span>
        <span className="hero-3d-chip hero-3d-chip-end">ENDING SOON</span>
      </div>
    </div>
  );
}
