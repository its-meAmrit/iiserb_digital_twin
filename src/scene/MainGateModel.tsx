import { useMemo } from 'react';
import * as THREE from 'three';

interface MainGateModelProps {
  isSelected?: boolean;
  isHovered?: boolean;
  isDimmed?: boolean;
}

/**
 * Creates a crisp canvas texture for the curved front fascia of the IISER Bhopal Main Gate canopy.
 */
function createFasciaSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Champagne gold background matching the canopy fascia
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#d2b25c');
    grad.addColorStop(0.5, '#c49f45');
    grad.addColorStop(1, '#ae8a33');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle vertical panel seam lines
    ctx.strokeStyle = 'rgba(70, 50, 15, 0.25)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= canvas.width; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    // Crisp black lettering centered on the front arc
    ctx.fillStyle = '#18181b';
    ctx.font = 'bold 54px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'Indian Institute of Science Education and Research Bhopal',
      canvas.width / 2,
      canvas.height / 2 + 2
    );
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Creates a canvas texture for the right wing-wall green ivy/hedge sign in Hindi.
 */
function createHindiHedgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2b5424';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Organic leaf dapple texture
    for (let i = 0; i < 1800; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const px = Math.abs(x) * canvas.width;
      const py = Math.abs(y) * canvas.height;
      ctx.fillStyle = i % 3 === 0 ? '#3a6b2f' : i % 3 === 1 ? '#1f401a' : '#4a7c3a';
      ctx.beginPath();
      ctx.arc(px, py, 5 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }

    // Golden-brass Hindi lettering
    ctx.fillStyle = '#e5c158';
    ctx.font = 'bold 52px "Nirmala UI", "Mangal", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('आई आई एस ई आर भोपाल', canvas.width / 2, 145);

    ctx.font = 'bold 34px "Nirmala UI", "Mangal", sans-serif';
    ctx.fillText('भारतीय विज्ञान शिक्षा एवं अनुसंधान संस्थान भोपाल', canvas.width / 2, 230);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Architectural 3D replica of the IISER Bhopal Main Gate (E-07 Security Office & Portal),
 * positioned relative to E-07's centroid [264.023, 3.38, 905.609] and aligned across
 * the campus approach road (way/954270851).
 */
export function MainGateModel({
  isSelected = false,
  isHovered = false,
  isDimmed = false,
}: MainGateModelProps) {
  const {
    fasciaTex,
    hindiHedgeTex,
    canopyGeom,
    soffitGeom,
    fasciaArcGeom,
    merlonAngles,
  } = useMemo(() => {
    const fTex = createFasciaSignTexture();
    const hTex = createHindiHedgeTexture();

    // Elliptical canopy roof: 30 m wide (rx = 15.0) x 15 m deep (rz = 7.5), 1.35 m thick
    const rx = 15.0;
    const rz = 7.5;
    const ellipseShape = new THREE.Shape();
    ellipseShape.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
    const cGeom = new THREE.ExtrudeGeometry(ellipseShape, {
      depth: 1.35,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.08,
      bevelThickness: 0.08,
      curveSegments: 64,
    });
    cGeom.rotateX(-Math.PI / 2);

    // Recessed soffit panel underneath the canopy
    const soffitShape = new THREE.Shape();
    soffitShape.absellipse(0, 0, rx - 0.55, rz - 0.45, 0, Math.PI * 2, false, 0);
    const sGeom = new THREE.ShapeGeometry(soffitShape, 56);
    sGeom.rotateX(Math.PI / 2);

    // Curved front fascia arc for the "Indian Institute of Science Education and Research Bhopal" sign
    const segs = 48;
    const startTheta = Math.PI * 0.14;
    const endTheta = Math.PI * 0.86;
    const arcH = 1.24;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const theta = startTheta + u * (endTheta - startTheta);
      const x = (rx + 0.11) * Math.cos(theta);
      const z = (rz + 0.11) * Math.sin(theta);
      positions.push(x, 0, z, x, arcH, z);
      uvs.push(1 - u, 0, 1 - u, 1);
      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }
    const fArcGeom = new THREE.BufferGeometry();
    fArcGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    fArcGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    fArcGeom.setIndex(indices);
    fArcGeom.computeVertexNormals();

    // Crenellated parapet merlons around each guardhouse roof
    const mAngles: number[] = [];
    for (let i = 0; i < 12; i++) {
      mAngles.push((i / 12) * Math.PI * 2);
    }

    return {
      fasciaTex: fTex,
      hindiHedgeTex: hTex,
      canopyGeom: cGeom,
      soffitGeom: sGeom,
      fasciaArcGeom: fArcGeom,
      merlonAngles: mAngles,
    };
  }, []);

  const emissiveHex = isSelected ? '#d97706' : isHovered ? '#38bdf8' : '#000000';
  const emissiveIntensity = isSelected ? 0.25 : isHovered ? 0.18 : 0;
  const opacity = isDimmed ? 0.3 : 1;
  const transparent = isDimmed;

  const goldMatProps = {
    color: '#c9a347',
    metalness: 0.65,
    roughness: 0.3,
    emissive: emissiveHex,
    emissiveIntensity,
    transparent,
    opacity,
  };

  const stoneMatProps = {
    color: '#d8cdbc',
    roughness: 0.84,
    metalness: 0.04,
    emissive: emissiveHex,
    emissiveIntensity: emissiveIntensity * 0.6,
    transparent,
    opacity,
  };

  const darkMetalProps = {
    color: '#1e293b',
    metalness: 0.6,
    roughness: 0.35,
    transparent,
    opacity,
  };

  const kerbMatProps = {
    color: '#9f4e39',
    roughness: 0.9,
    metalness: 0.02,
    transparent,
    opacity,
  };

  // Offset from E-07 centroid [264.023, 3.38, 905.609] to IISER Bhopal Road (way/365571288)
  // at [301.0, 3.60, 897.8] (between [324.108, 924.912] and fork [284.425, 878.454]).
  // Roadway forward vector (-39.683, -46.458) -> yaw = atan2(39.683, 46.458) = +0.707 rad
  return (
    <group
      name="iiserb-main-gate"
      position={[36.98, 0.22, -7.81]}
      rotation={[0, 0.707, 0]}
    >
      {/* ==================== 1. ELLIPTICAL GOLD CANOPY ROOF ==================== */}
      <mesh geometry={canopyGeom} position={[0, 6.45, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...goldMatProps} />
      </mesh>

      {/* Recessed dark gold-bronze panelled soffit underneath */}
      <mesh geometry={soffitGeom} position={[0, 6.41, 0]} receiveShadow>
        <meshStandardMaterial
          color="#786336"
          metalness={0.4}
          roughness={0.55}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>

      {/* Curved front fascia sign ("Indian Institute of Science Education and Research Bhopal") */}
      <mesh geometry={fasciaArcGeom} position={[0, 6.51, 0]}>
        <meshStandardMaterial
          map={fasciaTex}
          metalness={0.35}
          roughness={0.4}
          emissive={emissiveHex}
          emissiveIntensity={emissiveIntensity * 0.4}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>

      {/* ==================== 2. FOUR TALL GOLD COLUMNS ==================== */}
      {[
        [-7.2, 3.2],
        [-7.2, -3.2],
        [7.2, 3.2],
        [7.2, -3.2],
      ].map(([cx, cz], idx) => (
        <group key={`col-${idx}`} position={[cx, 0, cz]}>
          {/* Column shaft */}
          <mesh position={[0, 3.25, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.48, 0.5, 6.5, 24]} />
            <meshStandardMaterial {...goldMatProps} />
          </mesh>
          {/* Stepped base plinth */}
          <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.68, 0.76, 0.32, 24]} />
            <meshStandardMaterial {...goldMatProps} color="#b58f36" />
          </mesh>
          {/* Upper collar ring */}
          <mesh position={[0, 6.32, 0]}>
            <cylinderGeometry args={[0.58, 0.54, 0.22, 24]} />
            <meshStandardMaterial {...goldMatProps} color="#b58f36" />
          </mesh>
        </group>
      ))}

      {/* ==================== 3. FLANKING GUARDHOUSES (LEFT = E-07) ==================== */}
      {[-10.92, 10.92].map((gx, sideIdx) => (
        <group key={`guardhouse-${sideIdx}`} position={[gx, 0, 0]}>
          {/* Main circular sandstone guardhouse body */}
          <mesh position={[0, 2.0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[5.45, 5.55, 4.0, 28]} />
            <meshStandardMaterial {...stoneMatProps} />
          </mesh>

          {/* Cantilevered curved shade overhang around windows */}
          <mesh position={[0, 2.85, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[6.2, 6.1, 0.26, 28]} />
            <meshStandardMaterial {...stoneMatProps} color="#cdc2b0" />
          </mesh>

          {/* Dark-tinted wrap-around window band facing roadway & front */}
          <mesh position={[0, 2.05, 0]}>
            <cylinderGeometry
              args={[
                5.52,
                5.52,
                1.15,
                24,
                1,
                true,
                sideIdx === 0 ? -0.3 : Math.PI - 1.3,
                1.6,
              ]}
            />
            <meshStandardMaterial
              color="#172030"
              metalness={0.65}
              roughness={0.18}
              side={THREE.DoubleSide}
              transparent={transparent}
              opacity={opacity}
            />
          </mesh>

          {/* Battlement / crenellated parapet merlons on top */}
          {merlonAngles.map((ang, mIdx) => (
            <mesh
              key={`merlon-${mIdx}`}
              position={[Math.cos(ang) * 5.05, 4.32, Math.sin(ang) * 5.05]}
              rotation={[0, -ang, 0]}
              castShadow
            >
              <boxGeometry args={[0.55, 0.65, 1.35]} />
              <meshStandardMaterial {...stoneMatProps} />
            </mesh>
          ))}

          {/* Terracotta kerb ring at base */}
          <mesh position={[0, 0.12, 0]} receiveShadow>
            <cylinderGeometry args={[6.1, 6.25, 0.24, 28]} />
            <meshStandardMaterial {...kerbMatProps} />
          </mesh>
        </group>
      ))}

      {/* ==================== 4. WING WALLS & RIGHT GREEN HEDGE SIGN ==================== */}
      {/* Left wing wall */}
      <group position={[-17.8, 0, 1.5]} rotation={[0, -0.22, 0]}>
        <mesh position={[0, 1.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[7.2, 2.9, 0.7]} />
          <meshStandardMaterial {...stoneMatProps} />
        </mesh>
        <mesh position={[0, 0.12, 0.55]} receiveShadow>
          <boxGeometry args={[7.4, 0.24, 0.5]} />
          <meshStandardMaterial {...kerbMatProps} />
        </mesh>
      </group>

      {/* Right wing wall with green ivy/hedge & Hindi Institute Name */}
      <group position={[18.2, 0, 1.5]} rotation={[0, 0.22, 0]}>
        <mesh position={[0, 1.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[8.4, 3.1, 0.75]} />
          <meshStandardMaterial {...stoneMatProps} />
        </mesh>
        {/* Green hedge facade on front (+Z) */}
        <mesh position={[0, 1.58, 0.41]}>
          <planeGeometry args={[8.1, 2.9]} />
          <meshStandardMaterial
            map={hindiHedgeTex}
            roughness={0.85}
            transparent={transparent}
            opacity={opacity}
          />
        </mesh>
        {/* White flower planter strip along base */}
        <mesh position={[0, 0.26, 0.75]} receiveShadow>
          <boxGeometry args={[8.3, 0.35, 0.65]} />
          <meshStandardMaterial color="#365c29" roughness={0.92} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0, 0.46, 0.75]}>
          <boxGeometry args={[8.0, 0.12, 0.45]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.85} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[0, 0.12, 1.15]} receiveShadow>
          <boxGeometry args={[8.6, 0.24, 0.4]} />
          <meshStandardMaterial {...kerbMatProps} />
        </mesh>
      </group>

      {/* ==================== 5. WROUGHT-IRON SLIDING GATES & SECURITY ==================== */}
      {/* Central/right wrought-iron gate leaf */}
      <group position={[2.2, 0, -0.4]}>
        <mesh position={[0, 1.05, 0]} castShadow>
          <boxGeometry args={[5.8, 0.1, 0.1]} />
          <meshStandardMaterial {...darkMetalProps} />
        </mesh>
        <mesh position={[0, 0.2, 0]} castShadow>
          <boxGeometry args={[5.8, 0.1, 0.1]} />
          <meshStandardMaterial {...darkMetalProps} />
        </mesh>
        <mesh position={[0, 1.85, 0]} castShadow>
          <boxGeometry args={[5.8, 0.08, 0.08]} />
          <meshStandardMaterial {...darkMetalProps} />
        </mesh>
        {Array.from({ length: 15 }).map((_, i) => (
          <mesh key={`picket-${i}`} position={[-2.8 + i * 0.4, 1.0, 0]} castShadow>
            <boxGeometry args={[0.06, 1.8, 0.06]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
        ))}
        {/* White notice board on gate */}
        <mesh position={[-1.4, 1.18, 0.06]}>
          <boxGeometry args={[1.4, 0.75, 0.03]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.7} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>

      {/* Left security scanner / entry pillar */}
      <mesh position={[-4.3, 1.25, 0.2]} castShadow>
        <boxGeometry args={[0.65, 2.5, 0.55]} />
        <meshStandardMaterial {...darkMetalProps} />
      </mesh>

      {/* Security boom barrier */}
      <group position={[-2.4, 0, 0.2]}>
        <mesh position={[0, 0.5, 0]} castShadow>
          <boxGeometry args={[0.45, 1.0, 0.45]} />
          <meshStandardMaterial color="#eab308" roughness={0.45} transparent={transparent} opacity={opacity} />
        </mesh>
        <mesh position={[1.7, 0.88, 0]} castShadow>
          <boxGeometry args={[3.4, 0.08, 0.06]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>

      {/* Guard umbrella on left pedestrian lane */}
      <group position={[-5.6, 0, 2.4]}>
        <mesh position={[0, 1.1, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 2.2, 8]} />
          <meshStandardMaterial {...darkMetalProps} />
        </mesh>
        <mesh position={[0, 2.25, 0]} castShadow>
          <coneGeometry args={[0.95, 0.45, 8]} />
          <meshStandardMaterial color="#eab308" roughness={0.65} transparent={transparent} opacity={opacity} />
        </mesh>
      </group>
    </group>
  );
}
