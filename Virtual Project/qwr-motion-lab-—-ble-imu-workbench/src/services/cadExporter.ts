import * as THREE from 'three';
import { EnclosureParams } from '../types/telemetry';

export interface EnclosureDimensions {
  innerL: number;
  innerW: number;
  innerH: number;
  outerL: number;
  outerW: number;
  outerH: number;
  wall: number;
  clearance: number;
  trayY: number;
}

export function computeEnclosureDimensions(params: EnclosureParams): EnclosureDimensions {
  const wall = params.wallMm;
  const clearance = params.clearanceMm;
  const innerL = 68.5 + clearance * 2;
  const innerW = 48.5 + clearance * 2;
  const innerH = 19.6 + 2.4 + 8.5; // 3xAA (19.6) + divider (2.4) + MCU/IMU deck (8.5)
  return {
    innerL,
    innerW,
    innerH,
    outerL: Number((innerL + wall * 2).toFixed(2)),
    outerW: Number((innerW + wall * 2).toFixed(2)),
    outerH: Number((innerH + wall * 2).toFixed(2)),
    wall,
    clearance,
    trayY: 19.6 + wall,
  };
}

// Convert a list of THREE.Mesh objects into a watertight-ready Binary STL ArrayBuffer (in millimeters)
export function buildBinaryStlFromMeshes(meshes: THREE.Mesh[], scaleToMm = 10): ArrayBuffer {
  const triangles: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]> = [];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true);
    const geom = mesh.geometry;
    const pos = geom.attributes.position;
    const idx = geom.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;

    for (let i = 0; i < triCount; i++) {
      const i0 = idx ? idx.getX(i * 3) : i * 3;
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld).multiplyScalar(scaleToMm);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld).multiplyScalar(scaleToMm);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld).multiplyScalar(scaleToMm);

      cb.subVectors(vC, vB);
      ab.subVectors(vA, vB);
      cb.cross(ab).normalize();

      triangles.push([cb.clone(), vA.clone(), vB.clone(), vC.clone()]);
    }
  }

  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  const headerText = 'QWR ESP32-C3 MPU-6050 Enclosure (mm) Binary STL';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < headerText.length ? headerText.charCodeAt(i) : 32);
  }
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (const [n, a, b, c] of triangles) {
    view.setFloat32(offset, n.x, true);
    view.setFloat32(offset + 4, n.y, true);
    view.setFloat32(offset + 8, n.z, true);
    view.setFloat32(offset + 12, a.x, true);
    view.setFloat32(offset + 16, a.y, true);
    view.setFloat32(offset + 20, a.z, true);
    view.setFloat32(offset + 24, b.x, true);
    view.setFloat32(offset + 28, b.y, true);
    view.setFloat32(offset + 32, b.z, true);
    view.setFloat32(offset + 36, c.x, true);
    view.setFloat32(offset + 40, c.y, true);
    view.setFloat32(offset + 44, c.z, true);
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return buffer;
}

// Generate an ISO 10303-21 (AP214) STEP file with exact B-Rep rectangular solid plates
// representing the multi-body enclosure assembly (Lower Housing Walls, Top Lid, Internal PCB Tray) in mm.
export function generateEnclosureStepFile(params: EnclosureParams): string {
  const dim = computeEnclosureDimensions(params);
  let eid = 1;
  const lines: string[] = [];
  const add = (expr: string) => {
    const id = eid++;
    lines.push(`#${id}=${expr};`);
    return id;
  };

  // Helper to emit a watertight 6-face MANIFOLD_SOLID_BREP box at [x0..x1, y0..y1, z0..z1] in mm
  const emitBrepBox = (name: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const corners = [
      [x0, y0, z0], // 0
      [x1, y0, z0], // 1
      [x1, y1, z0], // 2
      [x0, y1, z0], // 3
      [x0, y0, z1], // 4
      [x1, y0, z1], // 5
      [x1, y1, z1], // 6
      [x0, y1, z1], // 7
    ];
    const pts = corners.map(([x, y, z]) => add(`CARTESIAN_POINT('',(${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}))`));
    const verts = pts.map((p) => add(`VERTEX_POINT('',#${p})`));

    const makeFace = (vIdx: [number, number, number, number], nx: number, ny: number, nz: number, ox: number, oy: number, oz: number) => {
      const origin = add(`CARTESIAN_POINT('',(${ox.toFixed(3)},${oy.toFixed(3)},${oz.toFixed(3)}))`);
      const nDir = add(`DIRECTION('',(${nx},${ny},${nz}))`);
      const rDir = nx !== 0 ? add(`DIRECTION('',(0,1,0))`) : add(`DIRECTION('',(1,0,0))`);
      const axis = add(`AXIS2_PLACEMENT_3D('',#${origin},#${nDir},#${rDir})`);
      const plane = add(`PLANE('',#${axis})`);

      const edges: number[] = [];
      for (let i = 0; i < 4; i++) {
        const a = vIdx[i];
        const b = vIdx[(i + 1) % 4];
        const ca = corners[a];
        const cb = corners[b];
        const dx = cb[0] - ca[0];
        const dy = cb[1] - ca[1];
        const dz = cb[2] - ca[2];
        const len = Math.hypot(dx, dy, dz) || 1;
        const dir = add(`DIRECTION('',(${(dx / len).toFixed(6)},${(dy / len).toFixed(6)},${(dz / len).toFixed(6)}))`);
        const vec = add(`VECTOR('',#${dir},${len.toFixed(3)})`);
        const ln = add(`LINE('',#${pts[a]},#${vec})`);
        const ec = add(`EDGE_CURVE('',#${verts[a]},#${verts[b]},#${ln},.T.)`);
        edges.push(add(`ORIENTED_EDGE('',*,*,#${ec},.T.)`));
      }
      const loop = add(`EDGE_LOOP('',(${edges.map((e) => `#${e}`).join(',')}))`);
      const bound = add(`FACE_OUTER_BOUND('',#${loop},.T.)`);
      return add(`ADVANCED_FACE('',(#${bound}),#${plane},.T.)`);
    };

    const faces = [
      makeFace([0, 3, 2, 1], 0, 0, -1, x0, y0, z0), // Bottom
      makeFace([4, 5, 6, 7], 0, 0, 1, x0, y0, z1),  // Top
      makeFace([0, 1, 5, 4], 0, -1, 0, x0, y0, z0), // Front
      makeFace([2, 3, 7, 6], 0, 1, 0, x0, y1, z0),  // Back
      makeFace([3, 0, 4, 7], -1, 0, 0, x0, y0, z0), // Left
      makeFace([1, 2, 6, 5], 1, 0, 0, x1, y0, z0),  // Right
    ];

    const shell = add(`CLOSED_SHELL('',(${faces.map((f) => `#${f}`).join(',')}))`);
    return add(`MANIFOLD_SOLID_BREP('${name}',#${shell})`);
  };

  const w = dim.wall;
  const hL = dim.outerL / 2;
  const hW = dim.outerW / 2;
  const H = dim.outerH;

  const solids: number[] = [];
  // Lower shell 4 walls + internal divider shelf (open bottom bay for battery cover access)
  solids.push(emitBrepBox('Wall_Back', -hL, hW - w, 0, hL, hW, H - w));
  solids.push(emitBrepBox('Wall_Front_Left', -hL, -hW, 0, -12, -hW + w, H - w));
  solids.push(emitBrepBox('Wall_Front_Right', 12, -hW, 0, hL, -hW + w, H - w));
  solids.push(emitBrepBox('Wall_Left', -hL, -hW + w, 0, -hL + w, hW - w, H - w));
  solids.push(emitBrepBox('Wall_Right', hL - w, -hW + w, 0, hL, hW - w, H - w));
  solids.push(emitBrepBox('PCB_Mounting_Shelf', -hL + w, -hW + w, 20.0, hL - w, hW - w, 22.0));
  if (params.showLid) {
    solids.push(emitBrepBox('Top_Cover_Lid', -hL, -hW, H - w, hL, hW, H));
  }

  const unitLen = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const unitAng = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const unitSolid = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const uncert = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${unitLen},'distance_accuracy_value','confusion accuracy')`);
  const geomCtx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncert}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${unitLen},#${unitAng},#${unitSolid}))REPRESENTATION_CONTEXT('QWR_Enclosure','3D'))`);

  const worldOrigin = add('CARTESIAN_POINT(\'\',(0.,0.,0.))');
  const worldZ = add('DIRECTION(\'\',(0.,0.,1.))');
  const worldX = add('DIRECTION(\'\',(1.,0.,0.))');
  const worldAxis = add(`AXIS2_PLACEMENT_3D('',#${worldOrigin},#${worldZ},#${worldX})`);
  const shapeRep = add(`ADVANCED_BREP_SHAPE_REPRESENTATION('QWR_Enclosure_Assembly',(#${worldAxis},${solids.map((s) => `#${s}`).join(',')}),#${geomCtx})`);

  const appCtx = add(`APPLICATION_CONTEXT('automotive design')`);
  add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appCtx})`);
  const prodCtx = add(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
  const prod = add(`PRODUCT('QWR_Motion_Enclosure','QWR ESP32-C3 + MPU-6050 Enclosure','',(#${prodCtx}))`);
  const prodDefForm = add(`PRODUCT_DEFINITION_FORMATION('1.0','',#${prod})`);
  const defCtx = add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
  const prodDef = add(`PRODUCT_DEFINITION('design','',#${prodDefForm},#${defCtx})`);
  const prodShape = add(`PRODUCT_DEFINITION_SHAPE('','',#${prodDef})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(#${prodShape},#${shapeRep})`);

  const isoNow = new Date().toISOString().slice(0, 19);
  return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('QWR ESP32-C3 + MPU-6050 + 3xAA Enclosure (mm)'),'2;1');
FILE_NAME('qwr_motion_enclosure.step','${isoNow}',('QWR Prototype Engineering'),('QWR Lab'),'QWR Parametric CAD','TypeScript STEP AP214','');
FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));
ENDSEC;
DATA;
${lines.join('\n')}
ENDSEC;
END-ISO-10303-21;
`;
}
