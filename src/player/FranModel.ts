import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, VertexData } from '@babylonjs/core';
import type { AssetManager } from '../core/AssetManager';

type Point = [number, number, number];

/** Fran's own delta-wing airframe. Local +Z is forward; gameplay bounds are external. */
export function buildFranModel(assets: AssetManager, root: TransformNode) {
  const scene = assets.scene;
  const finish = (name: string, hex: string, emission = 0) => {
    const mat = assets.material(`fran project ${name}`, hex, emission);
    mat.specularColor = new Color3(.16, .2, .22);
    mat.specularPower = 56;
    return mat;
  };
  const white = finish('ceramic alloy', '#e5ecee');
  const graphite = finish('graphite structure', '#273a45');
  const turquoise = finish('turquoise inlay', '#3c9398', .06);
  const titanium = finish('titanium joints', '#8b9fa7');
  const glass = finish('flight deck glazing', '#277f98', .12);
  const energy = finish('drive and navigation', '#8aeddc', .7);
  const parts: Mesh[] = [];

  // Loft closed convex cross sections. End faces have separate vertices so their
  // normals cannot flatten the longitudinal skin or produce scalloped cylinders.
  const loft = (name: string, rings: Point[][], material: StandardMaterial, flat = false) => {
    const positions = rings.flat(2), indices: number[] = [], normals: number[] = [];
    const count = rings[0].length;
    for (let row = 0; row < rings.length - 1; row++) for (let i = 0; i < count; i++) {
      const a = row * count + i, b = row * count + (i + 1) % count;
      indices.push(a, b, a + count, b, b + count, a + count);
    }
    for (const ring of [rings[0], rings[rings.length - 1]]) {
      const start = positions.length / 3;
      positions.push(...ring.flat());
      for (let i = 1; i < count - 1; i++) indices.push(start, start + i, start + i + 1);
    }
    const center = [0, 0, 0];
    rings.flat().forEach(p => p.forEach((v, k) => { center[k] += v / (rings.length * count); }));
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      const u = [0, 1, 2].map(k => positions[b + k] - positions[a + k]);
      const v = [0, 1, 2].map(k => positions[c + k] - positions[a + k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (n.reduce((dot, value, k) => dot + value * (positions[a + k] - center[k]), 0) < 0) {
        [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
      }
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData(); data.positions = positions; data.indices = indices; data.normals = normals;
    // Keep a consistent vertex attribute set for material batching.
    // These untextured surfaces intentionally have no separate texture resource.
    data.uvs = new Array(positions.length / 3 * 2).fill(0);
    const mesh = new Mesh(`fran ${name}`, scene);
    data.applyToMesh(mesh);
    if (flat) mesh.convertToFlatShadedMesh();
    mesh.parent = root; mesh.material = material; mesh.isPickable = false;
    parts.push(mesh);
    return mesh;
  };
  // A flattened diamond section gives Fran a slender lifting-body silhouette.
  const section = (z: number, y: number, width: number, height: number, x = 0): Point[] =>
    [[-.55, 1], [.55, 1], [.9, .62], [1, -.1], [.7, -.85], [-.7, -.85], [-1, -.1], [-.9, .62]]
      .map(([a, b]) => [x + a * width, y + b * height, z]);
  const panel = (name: string, polygon: number[][], y: number, thickness: number, mat: StandardMaterial) => {
    const cx = polygon.reduce((n, p) => n + p[0], 0) / polygon.length;
    const cz = polygon.reduce((n, p) => n + p[1], 0) / polygon.length;
    return loft(name, [
      polygon.map(([x, z]) => [x, y, z] as Point),
      polygon.map(([x, z]) => [cx + (x - cx) * .96, y + thickness, cz + (z - cz) * .96] as Point),
    ], mat, true);
  };
  loft('graphite underbody', [section(-2.85, -.25, .69, .25), section(-1, -.27, .98, .27), section(1.7, -.17, .57, .19), section(3.69, -.035, .075, .07)], graphite);
  loft('tapered pressure hull', [section(-2.8, .01, .72, .31), section(-1.45, .02, .93, .43), section(.2, .02, .83, .4), section(1.6, .02, .58, .29), section(2.95, 0, .29, .16), section(3.8, -.02, .045, .035)], white);
  loft('canopy gasket', [section(.05, .43, .43, .07), section(.45, .48, .44, .33), section(1.35, .39, .32, .31), section(1.94, .27, .19, .08)], graphite);
  loft('angular canopy glazing', [section(.16, .49, .355, .055), section(.49, .54, .365, .25), section(1.3, .46, .26, .245), section(1.83, .33, .14, .04)], glass, true);
  panel('canopy roof mullion', [[-.024,.42],[.024,.42],[.02,1.36],[-.02,1.36]], .78, .018, titanium);
  panel('nose turquoise crest', [[-.12,2.05],[.12,2.05],[.03,3.48],[-.03,3.48]], .145, .012, turquoise);

  for (const side of [-1, 1]) {
    const mirror = (points: number[][]) => points.map(([x,z]) => [side*x,z]);
    // Broad delta roots blend into the center body; the clipped tips and
    // independent trailing edge distinguish this planform from Joy's wings.
    const plan = mirror([[.67,1.85],[1.22,1.2],[3.34,-.87],[3.2,-1.42],[1.1,-2.32],[.67,-1.62]]);
    const cx = side * 1.7, cz = -.55;
    const wingRings: Point[][] = [
      plan.map(([x,z]) => [cx+(x-cx)*.97,-.27,cz+(z-cz)*.97]),
      plan.map(([x,z]) => [x,-.15,z]),
      plan.map(([x,z]) => [cx+(x-cx)*.97,-.015,cz+(z-cz)*.97]),
    ];
    loft('beveled delta wing', wingRings, white, true);
    panel('delta graphite trailing panel', mirror([[1.55,-.55],[3.13,-1.12],[1.16,-2.09]]), .005,.015, graphite);
    panel('swept turquoise wing inset', mirror([[1.2,.55],[2.77,-.88],[2.22,-1.12],[1.09,-.12]]), .008,.018,turquoise);
    panel('delta outer technical stripe', mirror([[2.69,-.53],[2.87,-.69],[2.43,-1.02],[2.28,-.99]]), .03,.012,titanium);
    panel('wingtip light', mirror([[3.12,-.91],[3.23,-.98],[3.16,-1.18],[3.05,-1.1]]), .025,.025,energy);

    // Shoulder fairings merge the two cylindrical powerplants into the hull.
    loft('engine root fairing', [section(-2.85,-.04,.46,.29,side*1.12),section(-1.4,-.01,.57,.43,side*1.12),section(.2,-.03,.43,.3,side*1.1),section(.86,-.03,.18,.16,side*.97)],white);
    const round = (z: number, radius: number): Point[] => Array.from({length:24},(_,i) => {
      const angle = -i*Math.PI/12;
      return [side*1.12+Math.cos(angle)*radius,-.08+Math.sin(angle)*radius,z];
    });
    loft('integrated cylindrical casing', [round(-3.14,.36),round(-3.03,.47),round(-2.52,.48),round(-1.5,.48),round(-.81,.43),round(-.62,.33)],titanium);
    loft('engine ceramic cowl', [round(-2.63,.484),round(-2.51,.5),round(-1.18,.5),round(-.93,.445)],white);
    loft('engine turquoise collar', [round(-2.7,.488),round(-2.6,.488)],turquoise);
    loft('nozzle dark recess', [round(-3.28,.34),round(-3.16,.415),round(-3.04,.415)],graphite);
    loft('nozzle luminous aperture', [round(-3.29,.255),round(-3.275,.255)],energy);
    // Metal nozzle rim is an annular surface, never a filled glowing disk.
    const rimData = new VertexData(), rimPositions: number[] = [], rimNormals: number[] = [], rimIndices: number[] = [];
    for (let i=0;i<24;i++) for (let j=0;j<8;j++) {
      const a=i*Math.PI/12,b=j*Math.PI/4,r=.365+.0325*Math.cos(b);
      rimPositions.push(side*1.12+r*Math.cos(a),-.08+r*Math.sin(a),-3.21+.0325*Math.sin(b));
      rimNormals.push(Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b));
      const x=i*8+j,y=((i+1)%24)*8+j,z=i*8+(j+1)%8,w=((i+1)%24)*8+(j+1)%8;
      rimIndices.push(x,y,z,y,w,z);
    }
    rimData.positions=rimPositions;rimData.normals=rimNormals;rimData.indices=rimIndices;
    rimData.uvs=new Array(rimPositions.length/3*2).fill(0);
    const rim=new Mesh('fran nozzle rim',scene);rimData.applyToMesh(rim);
    rim.parent=root;rim.material=titanium;rim.isPickable=false;parts.push(rim);
    for (let i=0;i<4;i++) {
      const z=-2.25+i*.24;
      panel('engine dorsal vent',mirror([[.93,z],[1.31,z],[1.31,z+.07],[.93,z+.07]]),.423,.018,graphite);
    }
    panel('engine status light',mirror([[1.3,-1.31],[1.43,-1.31],[1.4,-.95],[1.28,-.95]]),.37,.022,energy);

    // Two aft fins are true beveled airfoils, canted outward in three dimensions.
    const finProfile = [[.2,-2.86],[.23,-1.14],[1.4,-2.12],[1.45,-2.8],[1.28,-2.91]];
    const finRing = (offset:number): Point[] => finProfile.map(([y,z])=>[side*(.77+(y-.2)*.34)+offset,y,z]);
    loft('canted rear stabilizer',[finRing(-.065),finRing(.065)],white,true);
    const finInset: Point[] = [[.49,-2.64],[.5,-1.71],[1.19,-2.29],[1.24,-2.66]].map(([y,z])=>[side*(.77+(y-.2)*.34+.075),y,z]);
    loft('fin turquoise face',[finInset,finInset.map(([x,y,z])=>[x+side*.012,y,z])],turquoise,true);
    panel('aft shoulder maintenance plate',mirror([[.22,-2.42],[.56,-2.42],[.61,-1.4],[.2,-1.4]]),.43,.025,titanium);
    for(let i=0;i<4;i++) panel('shoulder heat exchanger',mirror([[.24,-2.27+i*.18],[.5,-2.27+i*.18],[.5,-2.21+i*.18],[.24,-2.21+i*.18]]),.466,.012,graphite);
    panel('forward service panel',mirror([[.38,1.38],[.5,1.25],[.36,2.25],[.25,2.29]]),.22,.018,titanium);
  }

  for (const material of [white,graphite,turquoise,titanium,glass,energy]) {
    const group=parts.filter(mesh=>mesh.material===material);
    group.forEach(mesh=>mesh.computeWorldMatrix(true));
    const merged=Mesh.MergeMeshes(group,true,true,undefined,false,false);
    if(merged) {merged.name=`fran ${material.name} assembly`;merged.parent=root;merged.isPickable=false;}
  }
  // Two small exhaust plumes use the existing PlayerShip animation contract.
  for (const side of [-1,1]) {
    const plume=MeshBuilder.CreateCylinder('thruster',{height:.85,diameterTop:.3,diameterBottom:.015,tessellation:12},scene);
    plume.rotation.x=Math.PI/2;plume.position.set(side*1.12,-.08,-3.48);plume.parent=root;plume.material=energy;plume.isPickable=false;
  }
  return root;
}
