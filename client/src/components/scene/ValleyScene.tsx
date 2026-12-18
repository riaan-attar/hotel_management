"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { COTTAGES, clamp01, dayness, heightAt, nightness, rng, skyColor } from "./world";

type Refs = {
  progress: React.RefObject<number>;
  pointer: React.RefObject<{ x: number; y: number }>;
  active: boolean;
};

const PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 2.9, 17), new THREE.Vector3(1.2, 2.5, -4), new THREE.Vector3(-1, 2.6, -22),
  new THREE.Vector3(1.5, 2.4, -40), new THREE.Vector3(0, 2.8, -58),
]);

function Terrain() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(110, 190, 70, 120);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const low = new THREE.Color("#1d3a28"), high = new THREE.Color("#3f6b44"), path = new THREE.Color("#3a3326");
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i) - 60;
      const h = heightAt(x, z);
      pos.setY(i, h);
      c.copy(low).lerp(high, clamp01(h / 11));
      if (Math.abs(x) < 2.2) c.lerp(path, 0.85);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.translate(0, 0, -60);
    g.computeVertexNormals();
    return g;
  }, []);
  return <mesh geometry={geo}><meshStandardMaterial vertexColors flatShading roughness={1} /></mesh>;
}

function Mountains() {
  const items = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 16 }, (_, i) => ({
      x: (i / 15 - 0.5) * 260 + (r() - 0.5) * 20, z: -150 - r() * 30,
      s: 38 + r() * 34, h: 55 + r() * 40, c: new THREE.Color().setHSL(0.58 + r() * 0.04, 0.25, 0.16 + r() * 0.08),
    }));
  }, []);
  return (
    <>
      {items.map((m, i) => (
        <mesh key={i} position={[m.x, m.h / 2 - 6, m.z]} scale={[m.s, m.h, m.s * 0.8]}>
          <coneGeometry args={[1, 1, 5]} />
          <meshStandardMaterial color={m.c} flatShading roughness={1} />
        </mesh>
      ))}
    </>
  );
}

function Pines({ count }: { count: number }) {
  const leaf = useRef<THREE.InstancedMesh>(null);
  const trunk = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const r = rng(42), d = new THREE.Object3D(), col = new THREE.Color();
    let n = 0;
    while (n < count) {
      const x = (r() - 0.5) * 78, z = 20 - r() * 110;
      if (Math.abs(x) < 4.6) continue;
      if (COTTAGES.some((c) => Math.hypot(c.x - x, c.z - z) < 3.4)) continue;
      const y = heightAt(x, z), s = 0.8 + r() * 1.3;
      d.position.set(x, y + 1.6 * s, z); d.scale.setScalar(s); d.rotation.y = r() * 6; d.updateMatrix();
      leaf.current!.setMatrixAt(n, d.matrix);
      leaf.current!.setColorAt(n, col.setHSL(0.36 + r() * 0.06, 0.45, 0.12 + r() * 0.1));
      d.position.set(x, y + 0.3 * s, z); d.updateMatrix();
      trunk.current!.setMatrixAt(n, d.matrix);
      n++;
    }
    leaf.current!.instanceMatrix.needsUpdate = true;
    if (leaf.current!.instanceColor) leaf.current!.instanceColor.needsUpdate = true;
    trunk.current!.instanceMatrix.needsUpdate = true;
  }, [count]);
  return (
    <>
      <instancedMesh ref={leaf} args={[undefined, undefined, count]}>
        <coneGeometry args={[1.1, 3.6, 6]} />
        <meshStandardMaterial flatShading roughness={1} />
      </instancedMesh>
      <instancedMesh ref={trunk} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.12, 0.16, 1.2, 5]} />
        <meshStandardMaterial color="#3b2a1c" roughness={1} />
      </instancedMesh>
    </>
  );
}

function Cottages({ progress }: { progress: React.RefObject<number> }) {
  const wins = useRef<THREE.MeshBasicMaterial[]>([]);
  const lit = useMemo(() => new THREE.Color("#ffb35c"), []);
  const dim = useMemo(() => new THREE.Color("#4a3418"), []);
  useFrame(() => {
    const n = nightness(progress.current ?? 0);
    wins.current.forEach((m) => { if (m) m.color.copy(dim).lerp(lit, 0.15 + 0.85 * n).multiplyScalar(0.6 + 0.9 * n); });
  });
  return (
    <>
      {COTTAGES.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} rotation={[0, c.rot, 0]}>
          <mesh position={[0, 0.8, 0]}><boxGeometry args={[2.4, 1.6, 2.8]} /><meshStandardMaterial color={new THREE.Color().setHSL(0.07 + c.hue * 0.03, 0.4, 0.22 + c.hue * 0.06)} flatShading roughness={1} /></mesh>
          <mesh position={[0, 2.05, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[2.35, 1.3, 4]} /><meshStandardMaterial color="#3a1f17" flatShading roughness={1} /></mesh>
          <mesh position={[0, 0.95, 1.41]}><planeGeometry args={[0.8, 0.7]} /><meshBasicMaterial ref={(m) => { if (m) wins.current[i * 2] = m; }} toneMapped={false} /></mesh>
          <mesh position={[1.21, 0.95, 0.2]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[0.7, 0.6]} /><meshBasicMaterial ref={(m) => { if (m) wins.current[i * 2 + 1] = m; }} toneMapped={false} /></mesh>
          <mesh position={[0, 0.06, 1.7]}><boxGeometry args={[2.4, 0.12, 0.9]} /><meshStandardMaterial color="#2a1d14" roughness={1} /></mesh>
        </group>
      ))}
    </>
  );
}

function Fireflies({ count, progress }: { count: number; progress: React.RefObject<number> }) {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const r = rng(9), a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) a.set([(r() - 0.5) * 36, 0.4 + r() * 5, 16 - r() * 80], i * 3);
    return a;
  }, [count]);
  useFrame(({ clock }) => {
    const p = ref.current; if (!p) return;
    const t = clock.elapsedTime;
    p.position.y = Math.sin(t * 0.5) * 0.25;
    p.rotation.y = Math.sin(t * 0.07) * 0.05;
    (p.material as THREE.PointsMaterial).opacity = 0.15 + 0.85 * nightness(progress.current ?? 0) * (0.75 + 0.25 * Math.sin(t * 2));
  });
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
      <pointsMaterial color="#ffd089" size={0.12} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

function Stars({ progress }: { progress: React.RefObject<number> }) {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const r = rng(3), a = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const th = r() * Math.PI * 2, ph = r() * 1.2 + 0.1, R = 220;
      a.set([R * Math.sin(ph) * Math.cos(th), R * Math.cos(ph) * 0.9 + 20, -R * Math.abs(Math.sin(ph) * Math.sin(th)) - 20], i * 3);
    }
    return a;
  }, []);
  useFrame(() => { if (ref.current) (ref.current.material as THREE.PointsMaterial).opacity = nightness(progress.current ?? 0) * 0.9; });
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
      <pointsMaterial color="#dfe8ff" size={1.2} sizeAttenuation={false} transparent depthWrite={false} fog={false} />
    </points>
  );
}

function Rig({ progress, pointer, active }: Refs) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const orb = useRef<THREE.Mesh>(null);
  const lamps = useRef<(THREE.PointLight | null)[]>([]);
  const state = useRef({ c: new THREE.Color(), pos: new THREE.Vector3(), look: new THREE.Vector3(), tan: new THREE.Vector3(), sm: 0, px: 0, py: 0 });

  useFrame(({ scene, camera }, dt) => {
    if (!active) return;
    const tmp = state.current;
    const target = progress.current ?? 0;
    tmp.sm += (target - tmp.sm) * Math.min(1, dt * 4);
    const p = clamp01(tmp.sm);
    tmp.px += ((pointer.current?.x ?? 0) - tmp.px) * Math.min(1, dt * 3);
    tmp.py += ((pointer.current?.y ?? 0) - tmp.py) * Math.min(1, dt * 3);

    PATH.getPointAt(p, tmp.pos); PATH.getTangentAt(p, tmp.tan);
    camera.position.set(tmp.pos.x + tmp.px * 0.9, tmp.pos.y + tmp.py * 0.4, tmp.pos.z);
    tmp.look.copy(tmp.pos).addScaledVector(tmp.tan, 12); tmp.look.y += 1.1 + p * 0.2;
    camera.lookAt(tmp.look.x + tmp.px * 1.2, tmp.look.y + tmp.py * 0.5, tmp.look.z);

    skyColor(p, tmp.c);
    (scene.background as THREE.Color).copy(tmp.c);
    (scene.fog as THREE.Fog).color.copy(tmp.c);

    const day = dayness(p), night = nightness(p);
    if (amb.current) { amb.current.intensity = 0.35 + 0.55 * day; amb.current.color.set(night > 0.5 ? "#6f86b8" : "#ffe9d0"); }
    if (sun.current) {
      const a = clamp01((p - 0.18) / 0.7) * Math.PI;
      sun.current.position.set(-Math.cos(a) * 60, Math.max(6, Math.sin(a) * 50), -20);
      sun.current.intensity = 0.25 + 1.5 * day + 0.5 * (1 - Math.abs(day - 0.5) * 2) * (1 - night);
      sun.current.color.set(p < 0.45 || p > 0.7 ? "#ffb37a" : "#fff3df");
      orb.current?.position.copy(sun.current.position).multiplyScalar(2.2);
      if (orb.current) (orb.current.material as THREE.MeshBasicMaterial).color.set(night > 0.5 ? "#dfe8ff" : "#fff1c4");
    }
    lamps.current.forEach((l) => { if (l) l.intensity = night * 38; });
  });

  return (
    <>
      <ambientLight ref={amb} />
      <directionalLight ref={sun} />
      <mesh ref={orb}><sphereGeometry args={[7, 20, 20]} /><meshBasicMaterial toneMapped={false} fog={false} /></mesh>
      {[1, 4, 7].map((i, k) => (
        <pointLight key={i} ref={(l) => { lamps.current[k] = l; }} color="#ffb35c" distance={16} decay={2}
          position={[COTTAGES[i].x * 0.8, COTTAGES[i].y + 1.4, COTTAGES[i].z + 2]} />
      ))}
    </>
  );
}

export default function ValleyScene({ progress, pointer, active, onReady, mobile }: Refs & { onReady: () => void; mobile: boolean }) {
  const ready = useRef(false);
  useEffect(() => () => { ready.current = false; }, []);
  return (
    <Canvas
      frameloop={active ? "always" : "demand"}
      dpr={[1, mobile ? 1.25 : 1.6]}
      camera={{ fov: 58, near: 0.5, far: 400, position: [0, 2.9, 17] }}
      gl={{ antialias: !mobile, powerPreference: "high-performance", alpha: false }}
      onCreated={({ scene }) => {
        scene.fog = new THREE.Fog("#0d1a2e", 30, 190);
        scene.background = new THREE.Color("#0d1a2e");
        if (!ready.current) { ready.current = true; onReady(); }
      }}
      aria-hidden
    >
      <Rig progress={progress} pointer={pointer} active={active} />
      <Terrain />
      <Mountains />
      <Pines count={mobile ? 160 : 340} />
      <Cottages progress={progress} />
      <Fireflies count={mobile ? 500 : 1400} progress={progress} />
      <Stars progress={progress} />
    </Canvas>
  );
}
