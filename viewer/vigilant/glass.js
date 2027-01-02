// Bonded cover glass over an emissive picture. The picture stays unlit and
// exact. Five things make it read as glass: it lies behind a real thickness,
// so it slides under the bezel as the eye moves; a coated face returns well
// over one per cent head-on and takes a faint tint as the angle opens; a lit
// stroke spreads a little in the bond line; hands leave a film that shows
// only where a lamp crosses it; and the ground edge catches the deckhead.
// Every length is in metres, recovered from the fitted UVs, so a 540 mm feed
// pane and a curved desk share one program. No light, no uniform, no extra
// draw and nothing laid over the print.
import {DoubleSide,MeshBasicMaterial} from 'three'

const shared='varying vec3 glassRay,glassNormal,glassLocal;\n'

// Value noise for the film on the outer face.
const film=`
float glassHash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float glassGrain(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(glassHash(i),glassHash(i+vec2(1.,0.)),f.x),
    mix(glassHash(i+vec2(0.,1.)),glassHash(i+vec2(1.,1.)),f.x),f.y);
}
`

// Inside arm's length the pane is larger than its picture. The canvas set its
// type in display code, so each pixel is rebuilt there from sixteen texels on
// a Catmull-Rom patch. A stroke keeps its drawn weight instead of swelling in
// linear light, and a curve stays a curve. The plain sample takes over again
// as the two come level. A phone keeps the plain sample throughout.
const closeUp=`
      float glassClose=1.-smoothstep(.5,.92,glassTexels);
      if(glassClose>0.){
        vec2 glassAt=glassUv*glassSize-.5,glassCell=floor(glassAt),glassPart=glassAt-glassCell;
        vec2 glassSq=glassPart*glassPart,glassCu=glassSq*glassPart;
        vec4 glassWx=vec4(glassSq.x-.5*(glassCu.x+glassPart.x),1.5*glassCu.x-2.5*glassSq.x+1.,
          2.*glassSq.x-1.5*glassCu.x+.5*glassPart.x,.5*(glassCu.x-glassSq.x));
        vec4 glassWy=vec4(glassSq.y-.5*(glassCu.y+glassPart.y),1.5*glassCu.y-2.5*glassSq.y+1.,
          2.*glassSq.y-1.5*glassCu.y+.5*glassPart.y,.5*(glassCu.y-glassSq.y));
        ivec2 glassLast=textureSize(map,0)-1,glassFirst=ivec2(glassCell)-1;
        vec3 glassSum=vec3(0.);
        for(int j=0;j<4;j++)for(int i=0;i<4;i++)
          glassSum+=sqrt(texelFetch(map,clamp(glassFirst+ivec2(i,j),ivec2(0),glassLast),0).rgb)*(glassWx[i]*glassWy[j]);
        glassSum=max(glassSum,0.);
        glassPicture.rgb=mix(glassPicture.rgb,glassSum*glassSum,glassClose);
      }
`

export function coverGlass(map){
  const material=new MeshBasicMaterial({map,side:DoubleSide,toneMapped:false})
  const near=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches?'':closeUp
  material.customProgramCacheKey=()=>'vigilant-cover-glass'
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shared+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      glassRay=cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz;
      glassNormal=mat3(modelMatrix)*normal;
      glassLocal=transformed;
    `)
    shader.fragmentShader=shared+film+shader.fragmentShader.replace('#include <map_fragment>',`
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
      vec2 glassPerMetre=max(vec2(length(glassU),length(glassV)),vec2(1.e-4));

      // Refracted ray through 2.6 mm at an index of 1.5. The slight bias keeps
      // fine print crisp once the plate is smaller than its texture.
      vec3 glassSlide=(glassFace*glassFacing-glassEye)*(.0026/sqrt(1.25+glassFacing*glassFacing));
      vec2 glassUv=vMapUv+vec2(dot(glassU,glassSlide),dot(glassV,glassSlide));
      vec4 glassPicture=texture2D(map,glassUv,-.35);
      vec2 glassSize=vec2(textureSize(map,0));
      float glassTexels=max(length(glassDx*glassSize),length(glassDy*glassSize));
      ${near}
      // Light from a lit stroke scatters in the bond line: a halo 1.6 mm
      // across and a fainter veil about it, both read from the coarser levels
      // of the same picture, so a dark pane stays dark. Past arm's length the
      // halo is finer than a pixel and a stroke has lost its peak to the
      // average. Part of that comes back, upward only and never below the
      // print, so small legends hold their contrast from the next seat.
      float glassSpread=max(log2(max(.0016*glassPerMetre.x*glassSize.x,1.)),log2(max(glassTexels,.001)));
      vec3 glassHalo=textureLod(map,glassUv,glassSpread+.5).rgb;
      vec3 glassVeil=textureLod(map,glassUv,glassSpread+2.2).rgb;
      glassPicture.rgb+=.03*(glassHalo+glassVeil)
        +.3*smoothstep(.9,1.7,glassTexels)*max(glassPicture.rgb-glassVeil,0.);

      // Bonded dark surround under the ground edge. At macro range the
      // LCD fill factor becomes visible. Suppress grid frequencies well
      // before they reach Nyquist instead of aliasing when the eye moves.
      // Both belong to the panel, so neither touches what the face returns.
      vec2 glassCells=glassUv/glassPerMetre/.00042;
      vec2 glassResolve=1.-smoothstep(vec2(.18),vec2(.44),fwidth(glassCells));
      vec2 glassInset=min(vMapUv,1.-vMapUv)/glassPerMetre;
      float glassRim=abs(min(glassInset.x,glassInset.y));
      glassPicture.rgb*=(1.+.045*dot(glassResolve,cos(6.283185*glassCells)))*(.64+.36*smoothstep(0.,.005,glassRim));
      diffuseColor*=glassPicture;

      // Film left by hands and a cloth on the outer face. It stays with the
      // glass while the picture slides beneath, and the fitted position gives
      // every pane its own. Blots a few centimetres across carry fine wipe
      // marks, which fade out before they can alias.
      vec2 glassPane=vMapUv*vec2(11.,4.2)+1.9*glassLocal.zx+1.3*glassLocal.y;
      float glassBlot=glassGrain(glassPane);
      float glassSmear=smoothstep(.44,.88,.6*glassBlot+.4*glassGrain(2.7*glassPane+2.9*glassBlot));
      float glassWipe=17.*dot(glassPane,vec2(-.55,.83));
      glassSmear*=1.+(1.-smoothstep(.2,.5,fwidth(glassWipe)))
        *(.9*glassGrain(vec2(1.3*dot(glassPane,vec2(.83,.55)),glassWipe))-.45);

      // Lit deckhead with two lamp lines above, dark desk and sole below.
      // The film spoils the coating a little and scatters each lamp into a
      // low haze beside its own line. Clean glass shows neither.
      float glassReturn=(.014+.52*pow(1.-glassFacing,5.))*(1.+.8*glassSmear);
      vec3 glassBack=reflect(-glassEye,glassFace);
      float glassAbove=smoothstep(.05,.92,glassBack.y);
      float glassSpan=abs(abs(glassBack.x)/max(glassBack.y,.2)-.44);
      float glassLamp=1.-smoothstep(.015,.085,glassSpan);
      float glassHaze=.2*glassSmear*(1.-smoothstep(.03,.46,glassSpan));
      // The luminance of the coaming breaks between a pale upper
      // bulkhead and the dark equipment below. This room approximation
      // responds to eye and pane angle, independent of the face artwork.
      float glassSill=smoothstep(-.30,.18,glassBack.y);
      float glassSeam=1.-smoothstep(.025,.115,abs(glassBack.x+.26*glassBack.y-.32));
      vec3 glassRoom=mix(vec3(.018,.022,.030),vec3(.24,.29,.32),glassSill)
        * (1.-.65*glassSeam) + vec3(1.9,2.2,2.4)*glassAbove*(glassLamp+glassHaze);
      vec3 glassCoat=mix(vec3(.60,.82,1.),vec3(1.,.84,.94),smoothstep(.05,.65,1.-glassFacing));
      diffuseColor.rgb=diffuseColor.rgb*(1.-glassReturn)+glassRoom*glassCoat*glassReturn;

      // Ground edge, 0.8 mm. It thins out with distance instead of crawling.
      float glassWide=max(.0008,fwidth(glassRim));
      float glassLip=(1.-smoothstep(0.,glassWide,glassRim))*(.0008/glassWide);
      diffuseColor.rgb+=vec3(.050,.064,.072)*glassLip*(.35+.65*glassAbove);
    `)
  }
  return material
}
