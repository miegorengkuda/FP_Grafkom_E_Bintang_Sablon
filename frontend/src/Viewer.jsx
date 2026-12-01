import React, {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Canvas, useThree, useLoader } from "@react-three/fiber";
import * as T from "three";
import { useGLTF } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { DecalGeometry } from "three/addons/geometries/DecalGeometry.js";
import { products, sizes, fabrics, resized } from "./catalog";
function printGeometry(scene, zone, d, aspect) {
  scene.updateMatrixWorld(true);
  const names = {
    front: ["body_front", "body_front_L", "body_front_R"],
    back: ["body_back"],
    left: ["sleeve_L"],
    right: ["sleeve_R"],
  }[zone];
  const targets = names.map((n) => scene.getObjectByName(n)).filter(Boolean);
  const box = new T.Box3();
  targets.forEach((m) => box.expandByObject(m));
  const extent = box.getSize(new T.Vector3()),
    center = box.getCenter(new T.Vector3());
  const sleeve = zone === "left" || zone === "right",
    side = zone === "back" ? -1 : 1;
  const y = center.y + extent.y * ((sleeve ? 0 : 0.18) + d.y * 0.22);
  let x = center.x;
  if (sleeve) {
    const pos = targets[0].geometry.attributes.position;
    let low = Infinity,
      high = -Infinity;
    for (let i = 0; i < pos.count; i++)
      if (Math.abs(pos.getY(i) - y) < extent.y * 0.11) {
        low = Math.min(low, pos.getX(i));
        high = Math.max(high, pos.getX(i));
      }
    if (Number.isFinite(low)) x = (low + high) / 2;
  }
  x += side * d.x * extent.x * (sleeve ? 0.1 : 0.25);
  const ray = new T.Raycaster(
    new T.Vector3(x, y, box.max.z + 1),
    new T.Vector3(0, 0, -1),
  );
  if (side < 0) {
    ray.ray.origin.z = box.min.z - 1;
    ray.ray.direction.z = 1;
  }
  const hit = ray.intersectObjects(targets, false)[0];
  if (!hit) return [];
  const angle = new T.Euler(
    0,
    side < 0 ? Math.PI : 0,
    (d.rotation * Math.PI) / 180,
    "YXZ",
  );
  const w = (sleeve ? 0.083 : 0.16) * d.scale;
  const size = new T.Vector3(
    w * Math.min(1, aspect),
    w * Math.min(1, 1 / aspect),
    sleeve ? 0.05 : 0.075,
  );
  return targets.map((m) => new DecalGeometry(m, hit.point, angle, size));
}
function Print(props) {
  const url = props.design.image;
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    let active = true;
    const texture = new T.TextureLoader().load(url, () => {
      texture.colorSpace = T.SRGBColorSpace;
      if (active) setLoaded({ url, texture });
    });
    return () => {
      active = false;
      texture.dispose();
    };
  }, [url]);
  return loaded?.url === url ? (
    <PrintSurface {...props} tex={loaded.texture} />
  ) : null;
}
function PrintSurface({ model, zone, design: d, night, tex }) {
  const geometry = useMemo(
    () => printGeometry(model, zone, d, tex.image.width / tex.image.height),
    [model, zone, d, tex],
  );
  useEffect(() => () => geometry.forEach((g) => g.dispose()), [geometry]);
  const puff = d.ink === "Timbul / Puff",
    glow = d.ink === "Glow in the Dark" && night;
  return geometry.map((g, i) => (
    <mesh
      key={i}
      geometry={g}
      position-z={(zone === "back" ? -1 : 1) * (puff ? 0.002 : 0.0004)}
    >
      <meshStandardMaterial
        map={tex}
        alphaTest={0.12}
        transparent
        polygonOffset
        polygonOffsetFactor={-3}
        roughness={{ DTF: 0.48, Plastisol: 0.24, Rubber: 0.88 }[d.ink] ?? 0.93}
        bumpMap={puff || d.ink === "Rubber" ? tex : null}
        bumpScale={puff ? 0.004 : 0.0007}
        emissive={glow ? "#9dff98" : "black"}
        emissiveMap={glow ? tex : null}
        emissiveIntensity={glow ? 2.5 : 0}
      />
    </mesh>
  ));
}
function Camera({ product, view }) {
  const { camera, gl, size } = useThree();
  useEffect(() => {
    const ctl = new OrbitControls(camera, gl.domElement);
    ctl.enablePan = false;
    ctl.minDistance = 0.62;
    ctl.maxDistance = 3;
    ctl.minPolarAngle = 0.35;
    ctl.maxPolarAngle = Math.PI - 0.35;
    const distance =
      (product === "hoodie" ? 1.66 : 1.44) *
      Math.max(1, (1.15 * size.height) / size.width);
    ctl.target.set(0, product === "hoodie" ? 0.12 : 0, 0);
    camera.position
      .copy(ctl.target)
      .add(new T.Vector3(0, 0.025, view === "back" ? -distance : distance));
    ctl.update();
    return () => ctl.dispose();
  }, [camera, gl, product, view, size.width, size.height]);
  return null;
}
function Garment({ c, night, onReady }) {
  const { scene } = useGLTF("/models/" + c.product + ".glb", false, false);
  const model = useMemo(() => {
    const root = scene.clone(true);
    root.traverse((m) => {
      if (!m.isMesh) return;
      m.geometry = m.geometry.clone();
      if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
      const pos = m.geometry.attributes.position,
        uv = [];
      for (let i = 0; i < pos.count; i++)
        uv.push(pos.getX(i) * 70, pos.getY(i) * 70);
      m.geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      m.material = m.material.clone();
      m.castShadow = true;
    });
    return root;
  }, [scene]);
  const weave = useMemo(() => {
    let pixels = new Uint8Array(8 * 8 * 4);
    for (let i = 0; i < 64; i++) {
      const h = (i % 2 === 0 ? 155 : 95) + (Math.floor(i / 8) % 2) * 35;
      pixels.set([h, h, h, 255], i * 4);
    }
    const t = new T.DataTexture(pixels, 8, 8);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  }, []);
  useLayoutEffect(() => {
    model.traverse((m) => {
      if (!m.isMesh || ["buttons", "pocket_slit"].includes(m.name)) return;
      m.material.color.set(c.color);
      m.material.roughness = fabrics[c.fabric][0];
      m.material.bumpMap = weave;
      m.material.bumpScale = fabrics[c.fabric][2] * 0.00024;
      m.material.needsUpdate = true;
    });
  }, [model, c.color, c.fabric, weave]);
  useEffect(() => {
    onReady(true);
    return () => onReady(false);
  }, [model, onReady]);
  useEffect(
    () => () =>
      model.traverse((m) => {
        if (m.isMesh) {
          m.material.dispose();
          m.geometry.dispose();
        }
      }),
    [model],
  );
  useEffect(() => () => weave.dispose(), [weave]);
  const chart = products[c.product][1],
    row = chart[sizes.indexOf(c.size)],
    sx = row[0] / chart[1][0];
  // Project decals on the unscaled clone, then scale cloth and decals together.
  const surface = useMemo(() => scene.clone(true), [scene]);
  return (
    <group scale={[sx, row[1] / chart[1][1], Math.sqrt(sx)]}>
      <primitive object={model} />
      {Object.entries(c.designs).map(([z, d]) => (
        <Print key={z} model={surface} zone={z} design={d} night={night} />
      ))}
    </group>
  );
}
class Guard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">
        Pratinjau 3D gagal dimuat. Periksa dukungan WebGL atau muat ulang
        halaman.
      </p>
    ) : (
      this.props.children
    );
  }
}
export function Viewer({ c, night, view, shot, onReady }) {
  const glow =
    night && Object.values(c.designs).some((d) => d.ink === "Glow in the Dark");
  useEffect(() => {
    Object.keys(products).forEach((id) =>
      useGLTF.preload("/models/" + id + ".glb", false, false),
    );
  }, []);
  return (
    <Guard>
      <Canvas
        shadows
        camera={{ fov: 35, near: 0.01, far: 20 }}
        dpr={[1, 1.6]}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
        onCreated={({ gl }) => {
          shot.current = () => resized(gl.domElement, 280, "image/webp");
        }}
      >
        <ambientLight intensity={night ? 0.25 : 1.45} />
        <directionalLight
          castShadow
          shadow-camera-left={-1}
          shadow-camera-right={1}
          shadow-camera-top={1}
          shadow-camera-bottom={-1}
          shadow-normalBias={0.004}
          position={[2, 4, 3]}
          intensity={night ? 0.55 : 2.5}
          color={night ? "#a6c5ff" : "#fff5df"}
        />
        <directionalLight
          position={[-2, 1, -2]}
          intensity={night ? 0.8 : 1.5}
        />
        <mesh rotation-x={-Math.PI / 2} position-y={-0.47} receiveShadow>
          <planeGeometry args={[5, 5]} />
          <shadowMaterial transparent opacity={night ? 0.08 : 0.13} />
        </mesh>
        <Camera product={c.product} view={view} />
        <Suspense fallback={null}>
          <Garment key={c.product} c={c} night={night} onReady={onReady} />
        </Suspense>
        {glow && (
          <EffectComposer multisampling={0}>
            <Bloom luminanceThreshold={1} intensity={0.65} mipmapBlur />
          </EffectComposer>
        )}
      </Canvas>
    </Guard>
  );
}
