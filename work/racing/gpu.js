// A thin WebGL2 host. Shaders, matrices, draw order and cameras come from Rust.
function device(canvas) {
  const gl = canvas.getContext('webgl2', {alpha:true, antialias:true, preserveDrawingBuffer:true})
  if (!gl) throw Error('请在支持 WebGL 2 的浏览器中开启图形加速。')
  const meshes = []
  const u = {}
  const floats = (ptr,n)=>new Float32Array(engine.memory.buffer,ptr,n)
  const decoder = new TextDecoder()
  const str = (ptr,n)=>decoder.decode(new Uint8Array(engine.memory.buffer,ptr,n))
  let engine
  const gpu = {
    init(v,vl,f,fl) {
      const program = gl.createProgram()
      for (const [type,source] of [[gl.VERTEX_SHADER,str(v,vl)],[gl.FRAGMENT_SHADER,str(f,fl)]]) {
        const shader = gl.createShader(type)
        gl.shaderSource(shader,source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
        gl.attachShader(program,shader)
        gl.deleteShader(shader)
      }
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
      gl.useProgram(program)
      for (const k of ['eye','lens','center','pose','effect']) u[k]=gl.getUniformLocation(program,k)
      gl.enable(gl.DEPTH_TEST)
    },
    mesh(id,ptr,n) {
      const vao=gl.createVertexArray()
      gl.bindVertexArray(vao)
      const vbo=gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
      gl.bufferData(gl.ARRAY_BUFFER,floats(ptr,n),gl.STATIC_DRAW)
      for(let i=0;i<3;i++){
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i)
      }
      meshes[id]={vao,count:n/9}
    },
    view(x,y,w,h,ptr,fx) {
      gl.viewport(x,y,w,h)
      gl.uniform4fv(u.eye,floats(ptr,4))
      gl.uniform4fv(u.lens,floats(ptr+16,4))
      gl.uniform2fv(u.effect,floats(fx,2))
    },
    draw(id,pos,pose) {
      gl.uniform3fv(u.center,floats(pos,3))
      gl.uniform4fv(u.pose,floats(pose,4))
      gl.bindVertexArray(meshes[id]?.vao??null)
      gl.drawArrays(gl.TRIANGLES,0,meshes[id]?.count??3)
    }
  }
  const bytes = value=>Uint8Array.fromBase64 ? Uint8Array.fromBase64(value) : Uint8Array.from(atob(value),c=>c.charCodeAt(0))
  const input = data=>{
    const ptr=engine.prepare(data.length)
    if(!ptr)throw Error('资源大小异常')
    new Uint8Array(engine.memory.buffer,ptr,data.length).set(data)
  }
  const read=()=>str(engine.output(),engine.size())
  const loaded=new Set()
  function upload(id) {
    if (loaded.has(id))return
    input(bytes(bundle.models[id]))
    if (!engine.upload(id))throw Error(read())
    loaded.add(id)
  }
  function clear() {
    const r=Math.min(devicePixelRatio,2,1920/Math.max(innerWidth,innerHeight))
    const w=Math.round(innerWidth*r/2)*2, h=Math.round(innerHeight*r/2)*2
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h}
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  }
  return {
    async boot() {
      engine=(await WebAssembly.instantiate(bytes(bundle.wasm),{gpu})).instance.exports
      engine.setup()
      upload(0)
      return engine
    },
    menu(pvp,completed) {
      engine.menu(pvp,completed)
      return JSON.parse(read())
    },
    start(stage,pvp,cars) {
      upload(stage+1)
      input(new TextEncoder().encode(JSON.stringify(bundle.tracks[stage])))
      if (!engine.start(stage,pvp,...cars)) throw Error('赛道参数不匹配')
    },
    leave(){engine.leave()},
    frame(ticks,a,b) {
      clear()
      engine.frame(ticks,a,b,canvas.width,canvas.height)
      return JSON.parse(read())
    },
    preview(elements) {
      clear()
      for(const {element,id,angle} of elements) {
        const {left,bottom,width,height}=element.getBoundingClientRect()
        const x=canvas.width/innerWidth, y=canvas.height/innerHeight
        engine.garage(left*x,(innerHeight-bottom)*y,width*x,height*y,id,angle)
      }
    }
  }
}
