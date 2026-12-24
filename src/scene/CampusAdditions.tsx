import { useMemo } from 'react';
import * as THREE from 'three';

interface CampusAdditionsProps {
  sampleTerrain: (x: number, z: number) => number;
}

function createPolygonGeometry(ptsXZ: [number, number][]): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  if (ptsXZ.length >= 3) {
    // Shape is in XY; after rotateX(-PI/2), shape Y becomes -Z, so pass (x, -z)
    shape.moveTo(ptsXZ[0][0], -ptsXZ[0][1]);
    for (let i = 1; i < ptsXZ.length; i++) {
      shape.lineTo(ptsXZ[i][0], -ptsXZ[i][1]);
    }
    shape.closePath();
  }
  const geom = new THREE.ShapeGeometry(shape);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

/**
 * Custom campus landscape & new academic additions:
 * 1) Expanded green/yellow-green grass covers around Cricket Ground & Athletics Track
 * 2) Satyavatika park (green grass + grey pedestrian walkway loops)
 * 3) Green grass lawns in front of Sky Lark (B-08) and Flamingo (B-09)
 * 4) Arched Glass Greenhouse Lab (NW of Academic Building 03)
 * 5) New Construction Site (NE of Academic Building 03)
 */
export function CampusAdditions({ sampleTerrain }: CampusAdditionsProps) {
  const {
    cricketCoverGeom,
    athleticsCoverGeom,
    satyaGrassGeom,
    skyLarkGrassGeom,
    flamingoGrassGeom,
    greenhouseArchGeom,
  } = useMemo(() => {
    // 1. Expanded Cricket Ground cover (Three.js x=east, z=-north)
    const cGeom = createPolygonGeometry([
      [-322, -498],
      [-186, -498],
      [-186, -376],
      [-322, -376],
    ]);

    // 2. Expanded Athletics Track cover (warm olive/yellow-green apron)
    const aGeom = createPolygonGeometry([
      [-158, -502],
      [14, -502],
      [14, -348],
      [-122, -348],
      [-168, -420],
    ]);

    // 3. Satyavatika Park curved grass pocket (between Brain Space/Silver Bill and outer road)
    const sGeom = createPolygonGeometry([
      [-486, -496],
      [-452, -468],
      [-438, -422],
      [-418, -365],
      [-392, -326],
      [-438, -332],
      [-478, -356],
      [-496, -408],
      [-496, -465],
    ]);

    // 4. Grass lawn in front of Sky Lark (B-08)
    const slGeom = createPolygonGeometry([
      [-356, -708],
      [-310, -708],
      [-310, -638],
      [-356, -638],
    ]);

    // 5. Grass lawn in front of Flamingo (B-09)
    const flGeom = createPolygonGeometry([
      [-62, -240],
      [-4, -240],
      [-4, -184],
      [-62, -184],
    ]);

    // 6. Greenhouse arched glass roof cross-section
    const ghShape = new THREE.Shape();
    const ghW = 13;
    const ghWallH = 2.6;
    const ghArchR = ghW / 2;
    ghShape.moveTo(-ghW / 2, 0);
    ghShape.lineTo(-ghW / 2, ghWallH);
    ghShape.absarc(0, ghWallH, ghArchR, Math.PI, 0, true);
    ghShape.lineTo(ghW / 2, 0);
    ghShape.closePath();
    const ghGeom = new THREE.ExtrudeGeometry(ghShape, {
      depth: 26,
      bevelEnabled: false,
      curveSegments: 20,
    });
    ghGeom.translate(0, 0, -13);

    return {
      cricketCoverGeom: cGeom,
      athleticsCoverGeom: aGeom,
      satyaGrassGeom: sGeom,
      skyLarkGrassGeom: slGeom,
      flamingoGrassGeom: flGeom,
      greenhouseArchGeom: ghGeom,
    };
  }, []);

  const cricketY = sampleTerrain(-256, -437) + 0.14;
  const athleticsY = sampleTerrain(-52, -427) + 0.14;
  const satyaY = sampleTerrain(-456, -412) + 0.22;
  const skyLarkY = sampleTerrain(-333, -672) + 0.18;
  const flamingoY = sampleTerrain(-33, -212) + 0.18;
  const greenhouseY = sampleTerrain(90, -150);
  const constructionY = sampleTerrain(182, -170);

  return (
    <group name="campus-additions">
      {/* 1. Expanded Cricket & Athletics Grounds Covers */}
      <mesh geometry={cricketCoverGeom} position={[0, cricketY, 0]} receiveShadow>
        <meshStandardMaterial color="#9db83b" roughness={0.94} />
      </mesh>
      <mesh geometry={athleticsCoverGeom} position={[0, athleticsY, 0]} receiveShadow>
        <meshStandardMaterial color="#b2ba38" roughness={0.94} />
      </mesh>

      {/* 2. Satyavatika Park (Green Grass + Grey Walkways) */}
      <group name="satyavatika-park">
        <mesh geometry={satyaGrassGeom} position={[0, satyaY, 0]} receiveShadow>
          <meshStandardMaterial color="#4da348" roughness={0.92} />
        </mesh>
        {/* Grey pedestrian walkway paths inside Satyavatika */}
        {[
          { x: -454, z: -415, len: 132, yaw: 0.42 },
          { x: -468, z: -445, len: 52, yaw: -0.78 },
          { x: -432, z: -368, len: 48, yaw: -0.65 },
        ].map((w, idx) => (
          <mesh
            key={`satya-walk-${idx}`}
            position={[w.x, satyaY + 0.06, w.z]}
            rotation={[0, w.yaw, 0]}
            receiveShadow
          >
            <boxGeometry args={[3.4, 0.1, w.len]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.88} />
          </mesh>
        ))}
      </group>

      {/* 3. Grass Lawn in front of Sky Lark (B-08) */}
      <mesh geometry={skyLarkGrassGeom} position={[0, skyLarkY, 0]} receiveShadow>
        <meshStandardMaterial color="#4da348" roughness={0.92} />
      </mesh>

      {/* 4. Grass Lawn in front of Flamingo (B-09) */}
      <mesh geometry={flamingoGrassGeom} position={[0, flamingoY, 0]} receiveShadow>
        <meshStandardMaterial color="#4da348" roughness={0.92} />
      </mesh>

      {/* 5. Greenhouse-Shaped Lab (NW of Academic Building 03) */}
      <group name="greenhouse-lab" position={[90, greenhouseY, -150]} rotation={[0, 0.18, 0]}>
        {/* Concrete foundation plinth */}
        <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[14.2, 0.5, 27.2]} />
          <meshStandardMaterial color="#cfc6b6" roughness={0.88} />
        </mesh>
        {/* Interior green plant beds */}
        {[-3.4, 0, 3.4].map((bx, i) => (
          <mesh key={`bed-${i}`} position={[bx, 0.85, 0]} receiveShadow>
            <boxGeometry args={[2.0, 0.7, 22]} />
            <meshStandardMaterial color="#3b7a35" roughness={0.92} />
          </mesh>
        ))}
        {/* Translucent arched glass greenhouse enclosure */}
        <mesh geometry={greenhouseArchGeom} position={[0, 0.45, 0]} castShadow>
          <meshStandardMaterial
            color="#a7e8d8"
            transparent
            opacity={0.56}
            roughness={0.16}
            metalness={0.35}
          />
        </mesh>
        {/* Steel structural arch ribs */}
        {[-12, -8, -4, 0, 4, 8, 12].map((rz, idx) => (
          <mesh key={`rib-${idx}`} position={[0, 3.05, rz]} castShadow>
            <torusGeometry args={[6.55, 0.12, 6, 18, Math.PI]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
          </mesh>
        ))}
      </group>

      {/* 6. New Construction Site (NE in front of Academic Building 03) */}
      <group name="ab03-construction-site" position={[182, constructionY, -170]} rotation={[0, -0.25, 0]}>
        {/* Construction excavation pad */}
        <mesh position={[0, 0.2, 0]} receiveShadow>
          <boxGeometry args={[42, 0.4, 34]} />
          <meshStandardMaterial color="#b9aa90" roughness={0.94} />
        </mesh>
        {/* Blue under-construction structural massing */}
        <mesh position={[0, 3.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[34, 6.0, 26]} />
          <meshStandardMaterial
            color="#2563eb"
            transparent
            opacity={0.82}
            roughness={0.45}
            metalness={0.15}
          />
        </mesh>
        {/* Tower crane mast */}
        <mesh position={[12, 10.5, -8]} castShadow>
          <boxGeometry args={[0.9, 21, 0.9]} />
          <meshStandardMaterial color="#eab308" roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[4, 20.5, -8]} castShadow>
          <boxGeometry args={[22, 0.8, 0.8]} />
          <meshStandardMaterial color="#eab308" roughness={0.5} metalness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
