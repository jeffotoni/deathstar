import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Constants, DirectionalLight, FreeCamera, Material, MeshBuilder, NullEngine, RawTexture, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { PlanetAtmosphereMaterial, configurePlanetCloudMaterial } from '../src/world/PlanetaryAtmosphere.ts';

test('RGBA cloud coverage participates in blending and receives scene light', () => {
  const engine = new NullEngine(); const scene = new Scene(engine);
  try {
    const material = new StandardMaterial('cloud regression', scene);
    const texture = RawTexture.CreateRGBATexture(new Uint8Array([224,242,246,0,224,242,246,92]),2,1,scene);
    material.diffuseTexture=texture;material.alpha=.72;material.disableLighting=true;
    configurePlanetCloudMaterial(material);
    assert.equal(texture.hasAlpha,true);
    assert.equal(material.useAlphaFromDiffuseTexture,true);
    assert.equal(material.transparencyMode,Material.MATERIAL_ALPHABLEND);
    assert.equal(material.needAlphaBlending(),true);
    assert.equal(material.disableLighting,false);
    assert.equal(material.backFaceCulling,true,'do not double-compose the transparent back shell');
    assert.equal(material.alpha,.72,'preserve authored cloud opacity');
    assert.equal(material.diffuseTexture,texture,'reuse the original surface map');
    assert.equal(material.disableDepthWrite,true);
  } finally {engine.dispose();}
});

test('atmosphere binds current camera, world center and regional fade without a frame delay', () => {
  const engine=new NullEngine();const scene=new Scene(engine);
  try {
    const light=new DirectionalLight('stellar light',new Vector3(-.8,-.35,.6),scene);
    const camera=new FreeCamera('test camera',new Vector3(0,0,-5200),scene);scene.activeCamera=camera;
    const mesh=MeshBuilder.CreateSphere('unchanged atmosphere',{diameter:2640,segments:40},scene);
    mesh.position.set(2700,650,4800);mesh.computeWorldMatrix(true);
    const material=new PlanetAtmosphereMaterial('test atmosphere',scene,{surfaceRadius:1300,outerRadius:1320,color:'#55d6ef',density:.11});mesh.material=material;
    assert.equal(material.alphaMode,Constants.ALPHA_ADD,'scattering cannot attenuate the background');
    assert.equal(material.disableDepthWrite,true);
    assert.equal(material.needAlphaBlending(),true);
    const uniforms=new Map<string,number|number[]>();
    const effect={setVector3:(key:string,value:Vector3)=>uniforms.set(key,value.asArray()),setVector2:(key:string,value:{x:number;y:number})=>uniforms.set(key,[value.x,value.y]),setFloat:(key:string,value:number)=>uniforms.set(key,value)};
    // Observe uploaded uniforms without a GPU; browser tests compile both backends.
    material.getEffect=()=>effect as unknown as ReturnType<typeof material.getEffect>;
    camera.getViewMatrix(true);material.onBindObservable.notifyObservers(mesh);
    assert.deepEqual(uniforms.get('planetCenter'),[2700,650,4800]);
    assert.deepEqual(uniforms.get('radii'),[1300,1320]);
    assert.deepEqual(uniforms.get('cameraPosition'),camera.globalPosition.asArray());
    assert.deepEqual(uniforms.get('sunDirection'),light.direction.negate().normalize().asArray());
    material.alpha=0;camera.position.x=100;camera.getViewMatrix(true);material.onBindObservable.notifyObservers(mesh);
    assert.equal(uniforms.get('strength'),0,'regional fade reaches zero immediately');
    assert.deepEqual(uniforms.get('cameraPosition'),camera.globalPosition.asArray());
  } finally {engine.dispose();}
});
