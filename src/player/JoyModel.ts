import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, VertexData } from '@babylonjs/core';
import type { AssetManager } from '../core/AssetManager';

/** Joy's shared menu/flight model. +Z is forward; dimensions are local metres. */
export function buildJoyModel(assets: AssetManager, root: TransformNode) {
  const scene = assets.scene;
  const material = (name: string, color: string, emission = 0) => {
    const m = assets.material(`joy ${name}`, color, emission);
    m.specularColor = new Color3(.18, .22, .27); m.specularPower = 48;
    return m;
  };
  const ivory = material('ivory alloy', '#e8edf0');
  const blue = material('blue detail', '#2f74b9', .08);
  const dark = material('graphite', '#263746');
  const metal = material('machined titanium', '#8596a4');
  const amber = material('amber detail', '#e5aa45', .24);
  const glass = material('cockpit glass', '#369fca', .32);
  const parts: Mesh[] = [];
  // Closed eight-sided bevel sections, with explicit outward normals.
  const section = (z: number, x: number, y: number, w: number, h: number) =>
    [[-.72,1],[.72,1],[1,.55],[1,-.55],[.72,-1],[-.72,-1],[-1,-.55],[-1,.55]].map(([a,b]) => [x+a*w,y+b*h,z]);
  const loft = (name: string, rings: number[][][], mat: StandardMaterial) => {
    const positions = rings.flat(2), indices: number[] = [], normals: number[] = [];
    const n = rings[0].length;
    for(let j=0;j<rings.length-1;j++) for(let i=0;i<n;i++) {
      const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;
      indices.push(a,b,c,b,d,c);
    }
    for(let i=1;i<n-1;i++) { indices.push(0,i+1,i); const a=(rings.length-1)*n; indices.push(a,a+i,a+i+1); }
    // Orient each face outwards, including the mirrored port wing.
    const center=[0,0,0];
    for(let i=0;i<positions.length;i++) center[i%3]+=positions[i]/(positions.length/3);
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const u=[0,1,2].map(k=>positions[b+k]-positions[a+k]);
      const v=[0,1,2].map(k=>positions[c+k]-positions[a+k]);
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      if(n.reduce((sum,value,k)=>sum+value*(positions[a+k]-center[k]),0)<0) [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const data=new VertexData(); data.positions=positions; data.indices=indices; data.normals=normals;
    const mesh=new Mesh(`joy ${name}`,scene); data.applyToMesh(mesh); mesh.parent=root; mesh.material=mat; mesh.isPickable=false; parts.push(mesh);
    return mesh;
  };
  const plate = (name: string, x: number,y: number,z: number,w: number,h: number,length: number,mat: StandardMaterial) => {
    const bevel=Math.min(.06,length*.2);
    const mesh=loft(name,[section(-length/2,0,0,w*.86,h*.75),section(-length/2+bevel,0,0,w,h),section(length/2-bevel,0,0,w,h),section(length/2,0,0,w*.86,h*.75)],mat);
    mesh.position.set(x,y,z);
    return mesh;
  };
  loft('pressure hull', [section(-2.05,0,0,.8,.37),section(-1.5,0,0,1.16,.49),section(.2,0,0,1.15,.49),section(1.4,0,0,.85,.4),section(2.9,0,-.02,.43,.24)],ivory);
  loft('ventral keel',[section(-1.9,0,-.43,.55,.16),section(.7,0,-.43,.67,.18),section(2.65,0,-.22,.32,.1)],dark);
  plate('command deck',0,.54,-.65,.98,.13,1.8,ivory);
  loft('canopy frame',[section(.15,0,.61,.59,.16),section(.55,0,.72,.53,.31),section(1.3,0,.67,.43,.26),section(2.03,0,.43,.29,.08)],dark);
  loft('canopy glazing',[section(.24,0,.65,.51,.12),section(.57,0,.76,.46,.25),section(1.25,0,.71,.37,.21),section(1.92,0,.47,.24,.055)],glass);
  for(const z of [.59,1.24]) plate('canopy transverse frame',0,.99-(z-.59)*.08,z,.46,.018,.08,metal);
  plate('canopy central mullion',0,.99,.9,.025,.02,.7,ivory);
  for(const side of [-1,1]) {
    // Swept wing polygon with chamfered perimeter and separate upper skin.
    const plan = [[.8,1.1],[1.5,.95],[3.9,-.55],[3.95,-1.27],[1.2,-1.35]];
    const ring=(y:number,inset:number)=>plan.map(([x,z])=>[side*(x-inset),y,z]);
    const wing=loft('swept airfoil', [ring(-.23,.035),ring(-.16,0),ring(.015,.04)],ivory);
    // Hard chamfers on the swept wing; circular engine normals remain smooth.
    wing.convertToFlatShadedMesh();
    plate('wing cobalt panel',side*2.45,.045,-.47,.64,.018,.54,blue).rotation.y=side*.42;
    plate('wing tip navigation lamp',side*3.75,.02,-.95,.07,.035,.26,amber);
    plate('shoulder armor',side*1.31,.17,.1,.26,.22,1.58,ivory);
    plate('shoulder inset',side*1.32,.405,.1,.15,.016,.86,blue);
    plate('forward barrel',side*.38,-.05,2.9,.09,.1,.8,dark);
    plate('barrel sleeve',side*.38,-.035,2.8,.105,.06,.32,metal);
    plate('dorsal stripe',side*.68,.69,-.65,.12,.02,1.55,blue);
    for(let i=0;i<5;i++) plate('deck radiator',side*.36,.69,-1.1+i*.14,.16,.018,.065,dark);
    // Axis-aligned circular profiles form cylinders, tapered cowls and recessed throats.
    const cylinder=(name:string,profile:number[][],mat:StandardMaterial)=>loft(name,profile.map(([z,r])=>Array.from({length:24},(_,i)=>{const a=-i*Math.PI/12;return[side*1.2+Math.cos(a)*r,-.08+Math.sin(a)*r,z];})),mat);
    cylinder('engine casing',[[-3.36,.49],[-3.22,.61],[-2.87,.64],[-1.7,.61],[-1.42,.4]],ivory);
    for(const z of [-3.18,-2.95,-1.8]) cylinder('engine retention band',[[z-.045,.62],[z+.045,.62]],metal);
    cylinder('engine blue band',[[-2.7,.65],[-2.51,.65]],blue);
    cylinder('exhaust recessed nozzle',[[-3.52,.4],[-3.4,.49],[-3.34,.49]],dark);
    cylinder('exhaust lip',[[-3.54,.41],[-3.48,.43]],metal);
    cylinder('exhaust energy core',[[-3.545,.31],[-3.53,.31]],glass);
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      plate('engine service plate',side*1.2+Math.sin(a)*.59,-.08+Math.cos(a)*.59,-2.12,.095,.027,.45,metal).rotation.z=-a;
    }
    for(const z of [-.8,.15]) plate('hull service hatch',side*.94,.36,z,.16,.025,.45,metal);
    plate('nose amber marker',side*.65,.33,1.5,.1,.025,.2,amber);
  }
  // Batch static components by material; animated thrusters remain independent.
  for(const mat of [ivory,blue,dark,metal,amber,glass]) {
    const group=parts.filter(mesh=>mesh.material===mat);
    for(const mesh of group) mesh.computeWorldMatrix(true);
    const merged=Mesh.MergeMeshes(group,true,true,undefined,false,false);
    if(merged) { merged.name=`joy ${mat.name} assembly`; merged.parent=root; merged.isPickable=false; }
  }
  for(const side of [-1,1]) {
    const flame=MeshBuilder.CreateCylinder('thruster',{height:2.4,diameterTop:.55,diameterBottom:.08,tessellation:10},scene);
    flame.parent=root; flame.rotation.x=Math.PI/2; flame.position.set(side*1.2,-.08,-3.66); flame.material=glass; flame.isPickable=false;
  }
  return root;
}
