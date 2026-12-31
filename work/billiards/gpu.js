// The Rust module owns the scene, shader sources, uniforms and draw order.
// WebGL copies these views immediately. Never cache one across WASM calls
// because growing the linear memory invalidates existing typed arrays.
async function createBilliards(canvas) {
  const gl = canvas.getContext('webgl2', {alpha: false, depth: true, antialias: true})
  if (!gl) throw new Error('无法启用 WebGL 2。请开启浏览器的硬件加速后重试。')
  if (typeof DecompressionStream !== 'function') throw new Error('请使用新版浏览器打开游戏。')

  async function unpack(encoded) {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    const data = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(data).arrayBuffer())
  }

  const decoder = new TextDecoder()
  const text = (ptr, len) => decoder.decode(new Uint8Array(wasm.memory.buffer, ptr, len))
  const floats = (ptr, len) => new Float32Array(wasm.memory.buffer, ptr, len)
  const meshes = []
  const uniforms = {}

  function compile(type, ptr, len) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, text(ptr, len))
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error('着色器编译失败。' + gl.getShaderInfoLog(shader))
    }
    return shader
  }

  const gpu = {
    pipeline(v, nv, f, nf) {
      const program = gl.createProgram()
      for (const shader of [compile(gl.VERTEX_SHADER, v, nv), compile(gl.FRAGMENT_SHADER, f, nf)]) {
        gl.attachShader(program, shader)
        gl.deleteShader(shader)
      }
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error('无法链接着色器。' + gl.getProgramInfoLog(program))
      }
      gl.useProgram(program)
      for (const name of ['camera', 'guide', 'points', 'rotation', 'offset', 'slot', 'id']) {
        uniforms[name] = gl.getUniformLocation(program, name)
      }
      gl.enable(gl.DEPTH_TEST)
      gl.clearColor(.039, .06, .07, 1)
    },
    upload(slot, data, count) {
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, floats(data, count), gl.STATIC_DRAW)
      // weft-model packs three vec3s per vertex: position, normal, linear RGB.
      for (let index = 0; index < 3; index++) {
        gl.enableVertexAttribArray(index)
        gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 36, 12 * index)
      }
      meshes[slot] = {vao, vertices: count / 9}
    },
    begin(camera, guide, balls) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform4fv(uniforms.camera, floats(camera, 16))
      gl.uniform4fv(uniforms.guide, floats(guide, 16))
      gl.uniform2fv(uniforms.points, floats(balls, 32))
    },
    draw(slot, id, pos, rotation) {
      const mesh = meshes[slot]
      gl.bindVertexArray(mesh.vao)
      gl.uniform1i(uniforms.slot, slot)
      gl.uniform1i(uniforms.id, id)
      gl.uniform3fv(uniforms.offset, floats(pos, 3))
      gl.uniform4fv(uniforms.rotation, floats(rotation, 4))
      gl.drawArrays(gl.TRIANGLES, 0, mesh.vertices)
    }
  }

  const [binary, club] = await Promise.all([unpack('/*WASM*/'), unpack('/*CLUB*/')])
  const {instance} = await WebAssembly.instantiate(binary, {gpu})
  const wasm = instance.exports
  function load() {
    const ptr = wasm.prepare(club.length)
    if (!ptr) throw new Error('球房模型大小超出限制。')
    new Uint8Array(wasm.memory.buffer, ptr, club.length).set(club)
    if (!wasm.load()) throw new Error('球房模型未通过校验。')
  }
  load()
  // Restore only the GPU assets after an interruption, preserving the match.
  canvas.addEventListener('webglcontextlost', event => event.preventDefault())
  canvas.addEventListener('webglcontextrestored', load)
  return {
    command(id, x = 0, y = 0) {
      wasm.command(id, x, y)
    },
    frame(dt, aspect, available, center, force = false) {
      if (gl.isContextLost()) return null
      const ptr = wasm.frame(dt, aspect, available, center, force)
      return ptr ? JSON.parse(text(ptr, wasm.state_len())) : null
    }
  }
}
