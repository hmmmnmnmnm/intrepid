// Bonded cover glass over an emissive picture. The picture stays unlit and
// exact. Three things make it read as glass: it lies behind a real thickness,
// so it slides under the bezel as the eye moves; a coated face returns well
// over one per cent head-on and takes a faint tint as the angle opens; and the
// ground edge catches the deckhead. Every length is in metres, recovered from
// the fitted UVs, so a 540 mm feed pane and a curved desk share one program.
// One texture sample, no light, no extra draw and nothing laid over the print.
import {DoubleSide,MeshBasicMaterial} from 'three'

export function coverGlass(map){
  const material=new MeshBasicMaterial({map,side:DoubleSide,toneMapped:false})
  material.customProgramCacheKey=()=>'vigilant-cover-glass'
  material.onBeforeCompile=shader=>{
    const shared='varying vec3 glassRay,glassNormal;\n'
    shader.vertexShader=shared+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      glassRay=cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz;
      glassNormal=mat3(modelMatrix)*normal;
    `)
    shader.fragmentShader=shared+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 glassEye=normalize(glassRay);
      vec3 glassFace=normalize(glassNormal+vec3(0.,1.e-5,0.));
      if(dot(glassFace,glassEye)<0.)glassFace=-glassFace;
      float glassFacing=clamp(dot(glassFace,glassEye),0.,1.);

      // Picture units per metre along the surface. The ray is short, so its
      // derivatives keep their precision at the far end of a 96 m hull.
      vec3 glassX=-dFdx(glassRay),glassY=-dFdy(glassRay);
      vec3 glassP=cross(glassY,glassFace),glassQ=cross(glassFace,glassX);
      float glassArea=dot(glassX,glassP);
      glassArea=abs(glassArea)<1.e-12?1.e-12:glassArea;
      vec2 glassDx=dFdx(vMapUv),glassDy=dFdy(vMapUv);
      vec3 glassU=(glassDx.x*glassP+glassDy.x*glassQ)/glassArea;
      vec3 glassV=(glassDx.y*glassP+glassDy.y*glassQ)/glassArea;

      // Refracted ray through 2.6 mm at an index of 1.5. The slight bias keeps
      // fine print crisp once the plate is smaller than its texture.
      vec3 glassSlide=(glassFace*glassFacing-glassEye)*(.0026/sqrt(1.25+glassFacing*glassFacing));
      vec2 glassUv=vMapUv+vec2(dot(glassU,glassSlide),dot(glassV,glassSlide));
      diffuseColor*=texture2D(map,glassUv,-.35);

      // Lit deckhead with two lamp lines above, dark desk and sole below.
      float glassReturn=.014+.52*pow(1.-glassFacing,5.);
      vec3 glassBack=reflect(-glassEye,glassFace);
      float glassAbove=smoothstep(.05,.92,glassBack.y);
      float glassLamp=1.-smoothstep(.015,.085,abs(abs(glassBack.x)/max(glassBack.y,.2)-.44));
      // The luminance of the coaming breaks between a pale upper
      // bulkhead and the dark equipment below. This room approximation
      // responds to eye and pane angle, independent of the face artwork.
      float glassSill=smoothstep(-.30,.18,glassBack.y);
      float glassSeam=1.-smoothstep(.025,.115,abs(glassBack.x+.26*glassBack.y-.32));
      vec3 glassRoom=mix(vec3(.018,.022,.030),vec3(.24,.29,.32),glassSill)
        * (1.-.65*glassSeam) + vec3(1.9,2.2,2.4)*glassLamp*glassAbove;
      vec3 glassCoat=mix(vec3(.60,.82,1.),vec3(1.,.84,.94),smoothstep(.05,.65,1.-glassFacing));
      diffuseColor.rgb=diffuseColor.rgb*(1.-glassReturn)+glassRoom*glassCoat*glassReturn;

      // Ground edge, 0.8 mm. It thins out with distance instead of crawling.
      vec2 glassInset=min(vMapUv,1.-vMapUv)/max(vec2(length(glassU),length(glassV)),vec2(1.e-4));
      float glassRim=abs(min(glassInset.x,glassInset.y));
      float glassWide=max(.0008,fwidth(glassRim));
      // Bonded dark surround under the ground edge. At macro range the
      // LCD fill factor becomes visible. Suppress grid frequencies well
      // before they reach Nyquist instead of aliasing when the eye moves.
      vec2 glassCells=glassUv/max(vec2(length(glassU),length(glassV)),vec2(1.e-4))/.00042;
      vec2 glassFootprint=fwidth(glassCells);
      vec2 resolve=1.-smoothstep(vec2(.18),vec2(.44),glassFootprint);
      float glassMatrix=dot(resolve,cos(6.283185*glassCells))*.045;
      diffuseColor.rgb*=(1.+glassMatrix)*(.64+.36*smoothstep(0.,.005,glassRim));
      float glassLip=(1.-smoothstep(0.,glassWide,glassRim))*(.0008/glassWide);
      diffuseColor.rgb+=vec3(.050,.064,.072)*glassLip*(.35+.65*glassAbove);
    `)
  }
  return material
}
