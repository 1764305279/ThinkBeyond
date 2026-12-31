// Thin synchronous WebGL2 bridge. Programs, pass dependencies and uniforms are
// supplied by the owning Rust instance. No Three.js dependency at runtime.
export async function createViewport(canvas, wasm, model) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true})
  if (!gl?.getExtension('EXT_color_buffer_float')) throw Error('请启用支持浮点渲染的 WebGL 2 硬件加速。')
  const targets=[],programs=[],decoder=new TextDecoder(),encoder=new TextEncoder()
  const samplers=['shadowMap','mirrorTex','bedTex','sceneTex','farTex','nearTex']
  const buffer=gl.createBuffer()
  const decode=(ptr,n)=>decoder.decode(new Uint8Array(api.memory.buffer,ptr,n))
  function compile(type,ptr,len) {
    const shader=gl.createShader(type)
    gl.shaderSource(shader,decode(ptr,len))
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    return shader
  }
  function texture(width,height,depth) {
    const tex=gl.createTexture(), t=gl.TEXTURE_2D
    gl.bindTexture(t,tex)
    gl.texStorage2D(t,1,depth?gl.DEPTH_COMPONENT24:gl.RGBA16F,width,height)
    for(const mode of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(t,mode,depth?gl.NEAREST:gl.LINEAR)
    for(const mode of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(t,mode,gl.CLAMP_TO_EDGE)
    return tex
  }
  function release(item) {
    if(!item) return
    for(const t of item.textures) gl.deleteTexture(t)
    gl.deleteFramebuffer(item.fbo)
  }
  const gpu={
    pipeline(id,v,vl,f,fl) {
      const p=gl.createProgram()
      for(const shader of [compile(gl.VERTEX_SHADER,v,vl),compile(gl.FRAGMENT_SHADER,f,fl)]) {
        gl.attachShader(p,shader)
        gl.deleteShader(shader)
      }
      gl.linkProgram(p)
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
      gl.useProgram(p)
      samplers.forEach((name,unit)=>gl.uniform1i(gl.getUniformLocation(p,name),unit))
      programs[id]={p,uniform:gl.getUniformLocation(p,'u[0]')}
    },
    upload(ptr,len) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(api.memory.buffer,ptr,len),gl.STATIC_DRAW)
      for(let i=0;i<3;i++) {
        gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12)
        gl.enableVertexAttribArray(i)
      }
    },
    target(id,w,h,n,depth) {
      release(targets[id])
      const fbo=gl.createFramebuffer(),textures=[],attachments=[]
      targets[id]={fbo,w,h,textures}
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
      for(let i=0;i<n+depth;i++) {
        const t=texture(w,h,i===n)
        textures.push(t)
        const a=i===n?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0+i
        gl.framebufferTexture2D(gl.FRAMEBUFFER,a,gl.TEXTURE_2D,t,0)
        if(i<n) attachments.push(a)
      }
      gl.drawBuffers(n?attachments:[gl.NONE])
      if(!n) gl.readBuffer(gl.NONE)
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('浮点渲染目标不可用')
    },
    begin(id,mask,copy) {
      const {fbo,w,h}=targets[id]||{fbo:null,w:canvas.width,h:canvas.height}
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
      gl.viewport(0,0,w,h)
      for(let i=0;i<6;i++) {
        gl.activeTexture(gl.TEXTURE0+i)
        const source=Math.min(i+1,5)
        gl.bindTexture(gl.TEXTURE_2D,mask&(1<<source)?targets[source].textures[i===5?1:0]:null)
      }
      if(copy) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,targets[copy].fbo)
        gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fbo)
      } else gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    },
    draw(id,first,count,instances,ptr) {
      const {p,uniform}=programs[id]
      gl.useProgram(p)
      if(id===1) gl.enable(gl.DEPTH_TEST)
      else gl.disable(gl.DEPTH_TEST)
      gl.uniform4fv(uniform,new Float32Array(api.memory.buffer,ptr,36))
      gl.drawArraysInstanced(gl.TRIANGLES,first,count,instances)
    }
  }
  const {instance:{exports:api}}=await WebAssembly.instantiate(wasm,{gpu})
  function send(bytes) {
    const ptr=api.reserve(bytes.length)
    if(!ptr) throw Error('输入过大')
    new Uint8Array(api.memory.buffer,ptr,bytes.length).set(bytes)
  }
  send(model)
  if(!api.open()) throw Error(decode(api.output(),api.length()))
  const command=(op,x=0,y=0)=>{
    if (!api.command(op,canvas.width/canvas.height,x,y)) return null
    return JSON.parse(decode(api.output(),api.length()))
  }
  return {
    get:()=>command(7), reset:()=>command(0),
    set(camera){send(encoder.encode(JSON.stringify(camera)));return command(6)},
    orbit:(dx,dy)=>command(1,dx,dy),pan:(dx,dy)=>command(2,dx,dy),
    dolly:factor=>command(3,factor),focus:(x,y,zoom)=>command(zoom?5:4,x,y),
    render(t,night,grid){api.frame(canvas.width,canvas.height,t,night,+grid)},
    dispose() {
      targets.forEach(release)
      programs.forEach(({p})=>gl.deleteProgram(p))
      gl.deleteBuffer(buffer)
    }
  }
}
