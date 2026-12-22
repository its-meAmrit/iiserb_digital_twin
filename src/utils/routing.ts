import type { CampusBuildingData, RouteResult, WalkGraphDataset } from '../types/campus';

interface AdjEntry {
  to: string;
  cost: number;
}

export interface WalkGraphIndex {
  graph: WalkGraphDataset;
  adjacency: Map<string, AdjEntry[]>;
}

export function buildWalkGraphIndex(graph: WalkGraphDataset | null): WalkGraphIndex | null {
  if (!graph || graph.nodeCount === 0 || graph.edgeCount === 0) return null;
  const adjacency = new Map<string, AdjEntry[]>();
  for (const edge of graph.edges) {
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    if (!adjacency.has(edge.to)) adjacency.set(edge.to, []);
    adjacency.get(edge.from)!.push({ to: edge.to, cost: edge.distanceMeters });
    adjacency.get(edge.to)!.push({ to: edge.from, cost: edge.distanceMeters });
  }
  return { graph, adjacency };
}

function dist3(a: [number, number, number], b: [number, number, number]): number {
  const dx = a[0] - b[0];
  const dz = a[2] - b[2];
  return Math.hypot(dx, dz);
}

export function findNearestWalkNodeId(
  index: WalkGraphIndex,
  building: CampusBuildingData
): string | null {
  if (building.nearestWalkNodeId && index.graph.nodes[building.nearestWalkNodeId]) {
    return building.nearestWalkNodeId;
  }
  const target = building.threePosition;
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const [id, node] of Object.entries(index.graph.nodes)) {
    const d = dist3(target, node.three);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return bestId;
}

export function findShortestWalkRoute(
  index: WalkGraphIndex | null,
  fromBuilding: CampusBuildingData,
  toBuilding: CampusBuildingData
): RouteResult | null {
  if (!index) return null;

  const startId = findNearestWalkNodeId(index, fromBuilding);
  const goalId = findNearestWalkNodeId(index, toBuilding);
  if (!startId || !goalId) return null;

  const nodes = index.graph.nodes;
  const goalPos = nodes[goalId].three;

  if (startId === goalId) {
    const pt = nodes[startId].three;
    return {
      fromId: fromBuilding.id,
      fromLabel: fromBuilding.officialCode
        ? `${fromBuilding.officialCode} · ${fromBuilding.name}`
        : fromBuilding.name,
      toId: toBuilding.id,
      toLabel: toBuilding.officialCode
        ? `${toBuilding.officialCode} · ${toBuilding.name}`
        : toBuilding.name,
      pointsThree: [
        [pt[0], pt[1] + 0.6, pt[2]],
        [toBuilding.threePosition[0], toBuilding.baseElevationMeters + 0.6, toBuilding.threePosition[2]],
      ],
      distanceMeters: 0,
      estimatedWalkMinutes: 1,
      segmentsCount: 1,
    };
  }

  // A* search over walkable OSM road & footpath graph
  const openSet = new Set<string>([startId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>([[startId, dist3(nodes[startId].three, goalPos)]]);

  while (openSet.size > 0) {
    let current = '';
    let bestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }

    if (current === goalId) {
      const pathIds: string[] = [current];
      while (cameFrom.has(current)) {
        current = cameFrom.get(current)!;
        pathIds.push(current);
      }
      pathIds.reverse();

      const pointsThree: [number, number, number][] = pathIds.map((nid) => {
        const p = nodes[nid].three;
        return [p[0], p[1] + 0.55, p[2]];
      });

      const totalDist = gScore.get(goalId) ?? 0;
      const walkMinutes = Math.max(1, Math.round(totalDist / 78)); // ~4.7 km/h campus walk speed

      return {
        fromId: fromBuilding.id,
        fromLabel: fromBuilding.officialCode
          ? `${fromBuilding.officialCode} · ${fromBuilding.name}`
          : fromBuilding.name,
        toId: toBuilding.id,
        toLabel: toBuilding.officialCode
          ? `${toBuilding.officialCode} · ${toBuilding.name}`
          : toBuilding.name,
        pointsThree,
        distanceMeters: Math.round(totalDist),
        estimatedWalkMinutes: walkMinutes,
        segmentsCount: Math.max(1, pathIds.length - 1),
      };
    }

    openSet.delete(current);
    const curG = gScore.get(current) ?? Infinity;
    const neighbors = index.adjacency.get(current) ?? [];

    for (const edge of neighbors) {
      const tentativeG = curG + edge.cost;
      if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, current);
        gScore.set(edge.to, tentativeG);
        fScore.set(edge.to, tentativeG + dist3(nodes[edge.to].three, goalPos));
        openSet.add(edge.to);
      }
    }
  }

  return null;
}
