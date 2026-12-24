import { useMemo } from 'react';
import type { CampusGroundData } from '../types/campus';
import { localToThreeJs } from '../utils/coordinates';
import { getAsphaltPbr, getConcretePbr } from '../utils/pbrTextures';

interface SportsMarkingsProps {
  grounds: CampusGroundData[];
}

function getGroundYawAndSpan(g: CampusGroundData): { yaw: number; length: number; width: number } {
  const pts = g.footprintLocal;
  if (!pts || pts.length < 2) return { yaw: 0, length: 28, width: 15 };

  let bestLen = 0;
  let bestAng = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const p1 = localToThreeJs(a[0], a[1], 0);
    const p2 = localToThreeJs(b[0], b[1], 0);
    const dx = p2[0] - p1[0];
    const dz = p2[2] - p1[2];
    const len = Math.hypot(dx, dz);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(dz, dx);
    }
  }

  // Project vertices onto principal axis (u, v) to measure true oriented length & width
  const ca = Math.cos(-bestAng);
  const sa = Math.sin(-bestAng);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const [e, n] of pts) {
    const p = localToThreeJs(e, n, 0);
    const u = p[0] * ca - p[2] * sa;
    const v = p[0] * sa + p[2] * ca;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  return {
    yaw: -bestAng,
    length: Math.max(8, maxU - minU),
    width: Math.max(6, maxV - minV),
  };
}

function LineRect({
  w,
  d,
  t = 0.22,
  color = '#f8fafc',
  opacity = 0.88,
}: {
  w: number;
  d: number;
  t?: number;
  color?: string;
  opacity?: number;
}) {
  return (
    <group>
      {/* Top & bottom sidelines */}
      <mesh position={[0, 0, -d * 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w + t, t]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} />
      </mesh>
      <mesh position={[0, 0, d * 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w + t, t]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} />
      </mesh>
      {/* Left & right endlines */}
      <mesh position={[-w * 0.5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[t, d]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} />
      </mesh>
      <mesh position={[w * 0.5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[t, d]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} />
      </mesh>
    </group>
  );
}

function FootballPitchMarkings({ length, width }: { length: number; width: number }) {
  const L = Math.min(92, Math.max(54, length * 0.92));
  const W = Math.min(56, Math.max(34, width * 0.88));
  const penL = L * 0.17;
  const penW = W * 0.58;
  const goalL = L * 0.065;
  const goalW = W * 0.3;

  return (
    <group>
      <LineRect w={L} d={W} t={0.34} />
      {/* Halfway line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.34, W]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.88} />
      </mesh>
      {/* Center circle & spot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[7.8, 8.15, 36]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.88} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.45, 16]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>

      {/* Left & Right Penalty Boxes + Goal Areas + Penalty Arcs */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          {/* Penalty box */}
          <group position={[side * (L * 0.5 - penL * 0.5), 0, 0]}>
            <LineRect w={penL} d={penW} t={0.3} />
          </group>
          {/* 6-yard goal box */}
          <group position={[side * (L * 0.5 - goalL * 0.5), 0, 0]}>
            <LineRect w={goalL} d={goalW} t={0.28} />
          </group>
          {/* Penalty spot */}
          <mesh position={[side * (L * 0.5 - penL * 0.68), 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.35, 12]} />
            <meshBasicMaterial color="#f8fafc" />
          </mesh>
          {/* Penalty arc */}
          <mesh
            position={[side * (L * 0.5 - penL * 0.68), 0, 0]}
            rotation={[-Math.PI / 2, 0, side === -1 ? -Math.PI * 0.35 : Math.PI * 0.65]}
          >
            <ringGeometry args={[6.2, 6.5, 20, 1, 0, Math.PI * 0.7]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CricketGroundMarkings() {
  return (
    <group>
      {/* 22-yard central clay pitch */}
      <mesh rotation={[-Math.PI / 2, 0, 0.35]}>
        <planeGeometry args={[3.1, 20.5]} />
        <meshStandardMaterial color="#dac79f" roughness={0.92} />
      </mesh>
      {/* Popping & bowling creases at both ends */}
      <group rotation={[0, -0.35, 0]}>
        {([-8.9, -7.7, 7.7, 8.9] as const).map((zOff, i) => (
          <mesh key={i} position={[0, 0.01, zOff]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3.4, 0.16]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.9} />
          </mesh>
        ))}
      </group>
      {/* 30-yard inner fielding circle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[27.2, 27.65, 48]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.62} />
      </mesh>
      {/* Outer boundary rope */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[55.6, 56.4, 64]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.85} />
      </mesh>
    </group>
  );
}

function AthleticsTrackMarkings() {
  const laneRadii = [39.6, 40.9, 42.2, 43.5, 44.8, 46.1];
  return (
    <group>
      {/* Green infield */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[0.92, 1.48, 1]}>
        <circleGeometry args={[39.2, 48]} />
        <meshStandardMaterial color="#679857" roughness={0.92} />
      </mesh>
      {/* 6 concentric oval running lanes */}
      {laneRadii.map((r, idx) => (
        <mesh
          key={r}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[0.92, 1.48, 1]}
          position={[0, 0.02 + idx * 0.002, 0]}
        >
          <ringGeometry args={[r, r + (idx === 0 || idx === laneRadii.length - 1 ? 0.35 : 0.2), 56]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={idx === 0 || idx === laneRadii.length - 1 ? 0.85 : 0.6} />
        </mesh>
      ))}
      {/* Finish line across west straightaway */}
      <mesh position={[-39.3, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.6, 0.45]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.92} />
      </mesh>
    </group>
  );
}

function BasketballCourtMarkings({ length, width }: { length: number; width: number }) {
  const L = Math.min(28, Math.max(18, length * 0.78));
  const W = Math.min(15, Math.max(10, width * 0.74));
  const keyL = L * 0.21;
  const keyW = W * 0.33;

  return (
    <group>
      {/* Painted court surface */}
      <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[L + 1.2, W + 1.2]} />
        <meshStandardMaterial color="#3b6e8c" roughness={0.85} />
      </mesh>
      <LineRect w={L} d={W} t={0.18} />
      {/* Center line & circle */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.16, W]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.65, 1.85, 24]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.9} />
      </mesh>
      {/* Keys & 3-point arcs */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <group position={[side * (L * 0.5 - keyL * 0.5), 0, 0]}>
            <LineRect w={keyL} d={keyW} t={0.16} />
          </group>
          <mesh
            position={[side * (L * 0.5 - 1.5), 0, 0]}
            rotation={[-Math.PI / 2, 0, side === -1 ? -Math.PI * 0.45 : Math.PI * 0.55]}
          >
            <ringGeometry args={[4.8, 5.0, 20, 1, 0, Math.PI * 0.9]} />
            <meshBasicMaterial color="#f8fafc" transparent opacity={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function TennisCourtMarkings({ length, width }: { length: number; width: number }) {
  const L = Math.min(23.8, Math.max(16, length * 0.72));
  const W = Math.min(11.0, Math.max(7.5, width * 0.7));
  const singlesW = W * 0.75;
  const serviceDist = L * 0.27;

  return (
    <group>
      {/* Painted acrylic court surface */}
      <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[L + 2.0, W + 2.0]} />
        <meshStandardMaterial color="#3c7a57" roughness={0.85} />
      </mesh>
      {/* Doubles & singles lines */}
      <LineRect w={L} d={W} t={0.14} />
      <LineRect w={L} d={singlesW} t={0.12} />
      {/* Net line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.18, W + 0.6]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.95} />
      </mesh>
      {/* Service lines & center service line */}
      <mesh position={[-serviceDist, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.12, singlesW]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.88} />
      </mesh>
      <mesh position={[serviceDist, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.12, singlesW]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.88} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[serviceDist * 2, 0.12]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.88} />
      </mesh>
    </group>
  );
}

function LineBox({
  x,
  z,
  w,
  d,
  color = '#f8fafc',
}: {
  x: number;
  z: number;
  w: number;
  d: number;
  color?: string;
}) {
  return (
    <mesh position={[x, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial color={color} transparent opacity={0.92} />
    </mesh>
  );
}

function VolleyballCourtMarkings({ surfaceColor = '#d9be8b' }: { surfaceColor?: string }) {
  const lw = 0.14;
  const L = 18;
  const W = 9;
  return (
    <group>
      {/* Packed sand/soil court surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[22, 12]} />
        <meshStandardMaterial color={surfaceColor} roughness={0.94} />
      </mesh>
      <LineBox x={0} z={-W / 2} w={L} d={lw} />
      <LineBox x={0} z={W / 2} w={L} d={lw} />
      <LineBox x={-L / 2} z={0} w={lw} d={W} />
      <LineBox x={L / 2} z={0} w={lw} d={W} />
      <LineBox x={-3} z={0} w={lw} d={W} />
      <LineBox x={3} z={0} w={lw} d={W} />
      <LineBox x={0} z={0} w={lw} d={W} />
      {/* Net posts & volleyball net */}
      {[-W / 2 - 0.5, W / 2 + 0.5].map((pz, i) => (
        <mesh key={`vp-${i}`} position={[0, 1.25, pz]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 2.5, 8]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 1.95, 0]}>
        <boxGeometry args={[0.06, 0.95, W + 0.6]} />
        <meshStandardMaterial color="#e2e8f0" transparent opacity={0.65} />
      </mesh>
      <mesh position={[0, 2.43, 0]}>
        <boxGeometry args={[0.08, 0.08, W + 0.7]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
    </group>
  );
}

function KhoKhoCourtMarkings() {
  const lw = 0.14;
  const L = 27;
  const W = 16;
  const crossX = [-10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5];
  return (
    <group>
      {/* Packed clay/earth Kho-Kho surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[30, 18]} />
        <meshStandardMaterial color="#b98456" roughness={0.94} />
      </mesh>
      <LineBox x={0} z={-W / 2} w={L} d={lw} />
      <LineBox x={0} z={W / 2} w={L} d={lw} />
      <LineBox x={-L / 2} z={0} w={lw} d={W} />
      <LineBox x={L / 2} z={0} w={lw} d={W} />
      {/* Central lane */}
      <LineBox x={0} z={-0.35} w={24} d={0.1} />
      <LineBox x={0} z={0.35} w={24} d={0.1} />
      {/* 8 cross lanes */}
      {crossX.map((cx, i) => (
        <LineBox key={`kk-${i}`} x={cx} z={0} w={0.14} d={W} />
      ))}
      {/* 2 end wooden Kho-Kho poles */}
      {[-12.0, 12.0].map((px, i) => (
        <mesh key={`kp-${i}`} position={[px, 0.65, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.1, 1.3, 8]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 4-tier concrete/stone spectator step seating facing +X in local space.
 */
function StepSeatingBleachers({ length = 22 }: { length?: number }) {
  const tiers = [
    { offset: 0, h: 0.45, color: '#cfc6b6' },
    { offset: 0.75, h: 0.9, color: '#c4baa8' },
    { offset: 1.5, h: 1.35, color: '#b9ae9b' },
    { offset: 2.25, h: 1.8, color: '#aea38f' },
  ];
  return (
    <group>
      {tiers.map((t, idx) => (
        <mesh
          key={`tier-${idx}`}
          position={[-t.offset, t.h * 0.5, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.78, t.h, length]} />
          <meshStandardMaterial color={t.color} roughness={0.88} metalness={0.02} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Reconstructs the Sports Complex in front of Hawk Hostel (way/997714550)
 * split by an East-West connecting road:
 * - Upper half (North): 2 Volleyball courts (left, with step seating at football end) & 2 Tennis courts (right)
 * - Lower half (South, facing Hawk): Kho-Kho (left) & Basketball (right, with step seating on both sides)
 */
function HawkSportsComplexCourts() {
  const asphaltPbr = useMemo(() => getAsphaltPbr(), []);
  const concretePbr = useMemo(() => getConcretePbr(), []);
  const rotatedYaw = Math.PI / 2 - 0.08;

  return (
    <group>
      {/* Horizontal dividing road connecting the west & east roads (matches campus asphalt PBR) */}
      <group position={[-4, 0.04, 2.0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
          <planeGeometry args={[126, 7.2]} />
          <meshStandardMaterial
            color="#d6cfc2"
            map={concretePbr?.map}
            roughnessMap={concretePbr?.roughnessMap}
            roughness={0.92}
            metalness={0.02}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[126, 5.8]} />
          <meshStandardMaterial
            color="#565d6b"
            map={asphaltPbr?.map}
            bumpMap={asphaltPbr?.bumpMap}
            bumpScale={0.08}
            roughnessMap={asphaltPbr?.roughnessMap}
            roughness={0.86}
            metalness={0.05}
          />
        </mesh>
        {Array.from({ length: 16 }).map((_, i) => (
          <LineBox key={`rd-${i}`} x={-56 + i * 7.5} z={0} w={3.6} d={0.18} color="#f8fafc" />
        ))}
      </group>

      {/* Upper-Left: Two rotated Volleyball courts side-by-side + step seating at football end */}
      {[-34, -18].map((vx, idx) => (
        <group key={`vb-${idx}`} position={[vx, 0.02, -23]} rotation={[0, rotatedYaw, 0]} scale={[1.22, 1, 1.22]}>
          <VolleyballCourtMarkings />
        </group>
      ))}
      <group position={[-44.5, 0.02, -23]} rotation={[0, -0.08, 0]}>
        <StepSeatingBleachers length={26} />
      </group>

      {/* Upper-Right: Two rotated Tennis courts side-by-side */}
      {[15, 34].map((tx, idx) => (
        <group key={`tn-${idx}`} position={[tx, 0.02, -23]} rotation={[0, rotatedYaw, 0]} scale={[1.24, 1, 1.24]}>
          <TennisCourtMarkings length={27} width={14} />
          {[-4.8, 4.8].map((pz, i) => (
            <mesh key={`tp-${i}`} position={[0, 0.55, pz]}>
              <cylinderGeometry args={[0.06, 0.06, 1.1, 8]} />
              <meshStandardMaterial color="#334155" metalness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[0.05, 0.9, 9.6]} />
            <meshStandardMaterial color="#f8fafc" transparent opacity={0.6} />
          </mesh>
        </group>
      ))}

      {/* Lower-Left (red wedge): Additional Volleyball court directly on packed soil (no green floor) */}
      <group position={[-36, 0.05, 25]} rotation={[0, rotatedYaw, 0]} scale={[1.18, 1, 1.18]}>
        <VolleyballCourtMarkings surfaceColor="#9e6d43" />
      </group>

      {/* Lower-Center: Kho-Kho */}
      <group position={[-6, 0.02, 28]} rotation={[0, -0.08, 0]} scale={[1.22, 1, 1.22]}>
        <KhoKhoCourtMarkings />
      </group>

      {/* Lower-Right: Rotated Basketball court + step seating on both sides */}
      <group position={[36, 0.02, 26]} rotation={[0, rotatedYaw, 0]} scale={[1.18, 1, 1.18]}>
        <BasketballCourtMarkings length={28} width={15} />
        {[-13.4, 13.4].map((px, i) => (
          <group key={`bh-${i}`} position={[px, 0, 0]}>
            <mesh position={[0, 1.5, 0]} castShadow>
              <cylinderGeometry args={[0.08, 0.1, 3.0, 8]} />
              <meshStandardMaterial color="#334155" metalness={0.6} />
            </mesh>
            <mesh position={[px < 0 ? 0.5 : -0.5, 2.85, 0]}>
              <boxGeometry args={[0.08, 1.05, 1.6]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} />
            </mesh>
          </group>
        ))}
        {/* Step seating on both long sides of the basketball court */}
        <group position={[0, 0, -9.6]} rotation={[0, -Math.PI / 2, 0]}>
          <StepSeatingBleachers length={24} />
        </group>
        <group position={[0, 0, 9.6]} rotation={[0, Math.PI / 2, 0]}>
          <StepSeatingBleachers length={24} />
        </group>
      </group>
    </group>
  );
}

export function SportsMarkings({ grounds }: SportsMarkingsProps) {
  const sportsItems = useMemo(
    () =>
      grounds
        .filter((g) => g.kind === 'sports')
        .map((g) => ({
          ground: g,
          pos: localToThreeJs(g.centroidLocal[0], g.centroidLocal[1], 0),
          orient: getGroundYawAndSpan(g),
        })),
    [grounds]
  );

  return (
    <group name="sports-markings">
      {sportsItems.map(({ ground: g, pos, orient }) => {
        const ty = g.baseElevationMeters + 0.78;
        if (g.osmId === 'way/997714550') {
          return (
            <group key={g.osmId} position={[pos[0], ty, pos[2]]}>
              <HawkSportsComplexCourts />
            </group>
          );
        }
        if (g.officialCode === 'C-05' || g.sport === 'cricket') {
          return (
            <group key={g.osmId} position={[pos[0], ty, pos[2]]}>
              <CricketGroundMarkings />
            </group>
          );
        }
        if (g.officialCode === 'C-06' || g.sport === 'running') {
          return (
            <group key={g.osmId} position={[pos[0], ty, pos[2]]}>
              <AthleticsTrackMarkings />
            </group>
          );
        }
        if (g.sport === 'soccer') {
          return (
            <group key={g.osmId} position={[pos[0], ty, pos[2]]} rotation={[0, orient.yaw, 0]}>
              <FootballPitchMarkings length={orient.length} width={orient.width} />
            </group>
          );
        }
        if (g.sport === 'basketball') {
          return (
            <group key={g.osmId} position={[pos[0], ty, pos[2]]} rotation={[0, orient.yaw, 0]}>
              <BasketballCourtMarkings length={orient.length} width={orient.width} />
            </group>
          );
        }
        if (g.sport === 'tennis') {
          return (
            <group key={g.osmId} position={[pos[0], ty, pos[2]]} rotation={[0, orient.yaw, 0]}>
              <TennisCourtMarkings length={orient.length} width={orient.width} />
            </group>
          );
        }
        return null;
      })}
    </group>
  );
}
