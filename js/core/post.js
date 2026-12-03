// Hand-rolled post chain: MSAA HDR target -> bloom pyramid -> composite (speed blur, vignette, grain, ACES).
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class Post {
  constructor(renderer) {
    this.r = renderer; this.bloomOn = true;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.mips = []; for (let i = 0; i < 5; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
      void main(){ vec3 c = texture2D(t,vUv).rgb*.25;
        c += (texture2D(t,vUv+px*vec2(1.,1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,-1.)).rgb)*.1875;
        if(first>.5){ c = clamp(c, vec3(0.), vec3(24.)); float b = max(c.r,max(c.g,c.b)); c *= smoothstep(.9,2.2,b); }
        gl_FragColor = vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = texture2D(t,vUv).rgb*4.; c += (texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*2.;
        c += texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb; gl_FragColor = vec4(c/16.,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    Object.assign(this.up, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.comp = new THREE.ShaderMaterial({
      vertexShader: VS, depthTest: false, depthWrite: false,
      uniforms: { t: { value: null }, b: { value: null }, time: { value: 0 }, blur: { value: 0 }, center: { value: new THREE.Vector2(0.5, 0.5) }, hurt: { value: 0 }, flash: { value: 0 }, bloom: { value: 0.16 }, aspect: { value: 1.6 }, grain: { value: 0.03 } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t,b; uniform float time,blur,hurt,flash,bloom,aspect,grain; uniform vec2 center;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 d = vUv-center; float r = length(d*vec2(aspect,1.)); float k = blur*smoothstep(.25,.95,r);
        vec3 c = vec3(0.); float j = h(vUv*vec2(913.,717.)+fract(time));
        if(k<.01) c = texture2D(t,vUv).rgb; else { for(int i=0;i<5;i++){ float f = (float(i)+j)/5.; c += texture2D(t, vUv - d*k*f*.14).rgb; } c /= 5.; }
        c += texture2D(b,vUv).rgb*bloom;
        c *= 1.+flash;
        float vig = smoothstep(1.3,.35,r); c *= mix(.55,1.,vig);
        c = mix(c, c*vec3(1.2,.4,.4)+vec3(.14,.0,.01)*(1.-vig), clamp(hurt,0.,1.)*(1.-vig*.65));
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (h(vUv*vec2(1731.,1193.)+fract(time*1.7))-.5)*grain;
      }`,
    });
  }
  /** MSAA level; changing it rebuilds the target on next use. */
  setSamples(n) { if (this.main.samples !== n) { this.main.samples = n; this.main.dispose(); } }
  setSize(w, h, pr) {
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    this.main.setSize(W, H);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    this.comp.uniforms.aspect.value = W / H;
  }
  pass(mat, target, clear) { const r = this.r; this.quad.material = mat; r.setRenderTarget(target); if (clear) r.clear(); r.render(this.scene, this.cam); }
  render(scene, camera) {
    const r = this.r, ac = r.autoClear;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    r.autoClear = false;
    if (this.bloomOn) {
      let src = this.main;
      for (let i = 0; i < this.mips.length; i++) { const m = this.mips[i], u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i === 0 ? 1 : 0; this.pass(this.down, m, true); src = m; }
      for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i], u = this.up.uniforms; u.t.value = s.texture; u.px.value.set(1 / s.width, 1 / s.height); this.pass(this.up, this.mips[i - 1], false); }
    }
    this.comp.uniforms.t.value = this.main.texture; this.comp.uniforms.b.value = this.mips[0].texture;
    this.pass(this.comp, null, true);
    r.autoClear = ac;
  }
}
