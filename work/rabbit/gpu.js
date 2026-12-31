'use strict'
// Generic host for the indexed meshes and command stream supplied by WASM.
// One immutable GPU upload, one typed-array view per frame, no JS scene graph.
function graphics(canvas, wasm, model) {
  const gl = canvas.getContext('webgl2', {alpha:true,antialias:true,premultipliedAlpha:true})
  if (!gl) throw new Error('请启用硬件加速，使用支持 WebGL 2 的浏览器。')
  const program = gl.createProgram()
  for (const [id,type] of [[0,gl.VERTEX_SHADER],[1,gl.FRAGMENT_SHADER]]) {
    const shader=gl.createShader(type)
    const bytes=new Uint8Array(wasm.memory.buffer,wasm.shader(id),wasm.shader_len(id))
    gl.shaderSource(shader,new TextDecoder().decode(bytes))
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const [eye,lens,world,tint]=['eye','lens','world','tint'].map(k=>gl.getUniformLocation(program,k))
  const buffers=[gl.ARRAY_BUFFER,gl.ELEMENT_ARRAY_BUFFER].map(type=>{
    const buffer=gl.createBuffer()
    gl.bindBuffer(type,buffer)
    gl.bufferData(type,model,gl.STATIC_DRAW)
    return buffer
  })
  for (let i=0;i<3;i++) gl.enableVertexAttribArray(i)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  function draw() {
    const w=canvas.clientWidth, h=canvas.clientHeight
    if(!w || !h) return
    const ratio=Math.min(devicePixelRatio,2,Math.sqrt(2100000/(w*h)))
    const width=Math.round(w*ratio), height=Math.round(h*ratio)
    if(canvas.width!==width || canvas.height!==height){
      canvas.width=width; canvas.height=height
      gl.viewport(0,0,width,height)
    }
    const ptr=wasm.render(w/h)
    if(!ptr) throw new Error('无法绘制赛道')
    const stream=new Float32Array(wasm.memory.buffer,ptr,wasm.size())
    gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT)
    gl.uniform4fv(eye,stream,0,4)
    gl.uniform4fv(lens,stream,4,4)
    for(let k=8;k<stream.length;k+=25) {
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,stream[k])
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,stream[k+1])
      gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,true,0,stream[k+2])
      gl.uniformMatrix4fv(world,false,stream,k+5,16)
      gl.uniform4fv(tint,stream,k+21,4)
      gl.depthMask(stream[k+24]<1.5)
      gl.drawElements(gl.TRIANGLES,stream[k+4],gl.UNSIGNED_SHORT,stream[k+3])
      gl.depthMask(true)
    }
  }
  return {draw,dispose(){
    buffers.forEach(b=>gl.deleteBuffer(b))
    gl.deleteProgram(program)
  }}
}
