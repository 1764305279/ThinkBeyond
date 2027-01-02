// Rust owns the buffers. Reacquire memory.buffer after every call that may grow it.
function createWeft(source) {
  const bytes = typeof source === 'string' ? Uint8Array.from(atob(source), char => char.charCodeAt(0)) : source
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
  const encoder = new TextEncoder(), decoder = new TextDecoder()
  function call(request) {
    const data = encoder.encode(JSON.stringify(request))
    const start = wasm.prepare(data.length)
    if (!start) return {error: '输入过长，请缩短描述。'}
    new Uint8Array(wasm.memory.buffer, start, data.length).set(data)
    const ptr = wasm.dispatch(), size = wasm.response_len()
    return JSON.parse(decoder.decode(new Uint8Array(wasm.memory.buffer, ptr, size)))
  }
  function checked(request) {
    const reply = call(request)
    if (reply?.error) throw new Error(reply.error)
    return reply
  }
  function timed(id) {
    return {
      snapshot: () => checked({op:'snapshot',id}),
      input: event => checked({op:'input',id,event}),
      frame: ms => checked({op:'frame',id,ms}),
      pause: () => checked({op:'pause',id}),
      resume: () => checked({op:'resume',id}),
      replay: () => checked({op:'timedReplay',id}),
      verifyReplay: () => checked({op:'verifyReplay',id})
    }
  }
  // Valid until the next call into WASM. Present immediately.
  function pixels(request) {
    checked(request)
    const start=wasm.pixels()
    return new Uint8ClampedArray(wasm.memory.buffer,start,request.width*request.height*4)
  }
  function graphics(id) {
    return {
      load(key, data) {
        const start = wasm.prepare_model(data.length)
        if (!start) throw new Error('资源 '+key.id+' 缺失或超过 1 MiB。')
        new Uint8Array(wasm.memory.buffer, start, data.length).set(data)
        checked({op:'loadModel',id,key})
      },
      pixels: (width,height,yaw=0) => pixels({op:'draw',id,width,height,yaw}),
      free: () => checked({op:'free', id})
    }
  }
  function specRequest(op, cfg, seed) {
    if (cfg?.preset !== undefined) return {op: op + 'Physics', cfg}
    // Legacy duo uses the seven-field platform spec. Only forest courses carry a version and level.
    if (cfg?.mode === 'duo' && ('version' in cfg || 'level' in cfg)) return {op: op + 'Duo', cfg}
    if (cfg?.mode === 'scene3d' && op === 'validate') return {op: 'validate3d', cfg}
    if (cfg?.mode === 'scene') return {op: op + 'Scene', cfg}
    if (cfg?.mode === 'duel') return {op: op + 'Duel', cfg}
    if (cfg?.mode === 'water') return {op: op + 'Water', cfg}
    if (cfg?.mode === 'badminton') return {op: op + 'Badminton', cfg}
    if (op === 'new') return {op: 'newGame', cfg, seed: seed >>> 0}
    return {op, cfg}
  }
  function controls(id) {
    return {
      ...timed(id),
      settle: dt => checked({op: 'settle', id, dt}),
      step: (dt, dx, dy, touch, pad) => checked({op: 'step', id, dt, dx, dy, touch, pad}),
      bubbleStep: (dt, first, second = null) => checked({op: 'bubbleStep', id, dt, first, second}),
      duel: inputs => checked({op: 'duel', id, inputs}),
      platformStep: (dt, dx, jump, dx2 = 0, jump2 = false) =>
        checked({op: 'platformStep', id, dt, dx, jump, dx2, jump2}),
      badminton: inputs => checked({op: 'badminton', id, inputs}),
      physicsFrame: (ms, shot = null) => checked({op: 'physicsFrame', id, ms, shot}),
      physicsAim: delta => checked({op: 'physicsAim', id, delta}),
      stepDuo: (dt, axes, jumps) => checked({op: 'stepDuo', id, dt, axes, jumps}),
      tap: (x, y) => checked({op: 'tap', id, x, y}),
      cast: () => checked({op: 'cast', id}),
      dig: (from, to) => checked({op:'dig', id, from, to}),
      nextLevel: () => checked({op:'nextLevel', id}),
      free: () => checked({op: 'free', id})
    }
  }
  function spatialSession(id,cfg,assets,visuals) {
    const renderer=graphics(id)
    function upload(asset,width,rgba){
      const start=wasm.prepare_atlas(rgba.length)
      if(!start)throw new Error('特效图集缺失、格式不符或超过 5 MiB。')
      new Uint8Array(wasm.memory.buffer,start,rgba.length).set(rgba)
      checked({op:'installEffect',id,asset,width})
    }
    try {
      for(const [name,key] of modelRefs(cfg)){
        const data=assets[name]
        if(!data)throw new Error('资源 '+name+' 缺失。')
        renderer.load(key,Uint8Array.from(atob(data),c=>c.charCodeAt(0)))
      }
      if(visuals){
        if(visuals.reduced)checked({op:'setReducedMotion',id,reduced:true})
        for(const [asset,{width,rgba}] of visuals.atlases)upload(asset,width,rgba)
      }
      return {...renderer,...timed(id),
        camera:action=>checked({op:'camera3d',id,action}),
        editorView(width,height){
          checked({op:'editorView',id,width,height})
          // Both planes must outlive this temporary session. Never retain WASM views.
          const pixels=new Uint8ClampedArray(wasm.memory.buffer,wasm.pixels(),width*height*4).slice()
          const slots=new Uint8Array(wasm.memory.buffer,wasm.selection(),width*height).slice()
          const ids=cfg.entities.map(e=>e.id)
          return {pixels,slots,ids,pick(x,y){
            if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=width||y<0||y>=height)return null
            return ids[slots[y*width+x]-1]??null
          }}
        },
        installEffect(asset,width,rgba){
          upload(asset,width,rgba)
          if(visuals)visuals.atlases.set(asset,{width,rgba:new Uint8Array(rgba)})
        },
        setReducedMotion(reduced){
          checked({op:'setReducedMotion',id,reduced})
          if(visuals)visuals.reduced=reduced
        },
        previewEffect:(event,progress,reduced,width,height)=>
          pixels({op:'previewEffect',id,event,progress,reduced,width,height}),
        advance:(dt,input)=>checked({op:'advance3d',id,dt,input})}
    } catch(err) {
      renderer.free()
      throw err
    }
  }
  return Object.freeze({
    playtest(cfg,seed,assets,{effects,reducedMotion=false}={}) {
      const spatial=cfg.mode==='scene3d'
      const start=spatial?{op:'new3d',cfg}:specRequest('new',cfg,seed)
      if(start.op==='newGame')Object.assign(start,{effects,reducedMotion})
      const {id}=checked({op:'playtest',start})
      // Keep the selected sheets with the recording, outside the gameplay input log.
      const visuals=spatial?{reduced:reducedMotion,atlases:new Map()}:null
      const open=handle=>spatial?spatialSession(handle,cfg,assets,visuals):controls(handle)
      const live=open(id)
      function release(){
        visuals?.atlases.clear()
        live.free()
      }
      let sealed=false
      return {...live,
        free(){if(!sealed)release()},
        takeFeedback(){
          const tail=checked({op:'takeFeedback',id}).id
          return {
            settle:dt=>checked({op:'settle',id:tail,dt}),
            free:()=>checked({op:'free',id:tail})
          }
        },
        seal(){
          const info=checked({op:'seal',id})
          sealed=true
          if(!info){visuals?.atlases.clear();return null}
          return Object.freeze({...info,free:release,
            play(){
              const copy=checked({op:'replay',id}).id
              const viewer=open(copy)
              return {pixels:viewer.pixels,free:viewer.free,
                next:()=>checked({op:'replayStep',id:copy})}
            }
          })
        }
      }
    },
    view: model => graphics(checked({op:'newView',cfg:{version:1,model}}).id),
    decode3d: (text,old) => call({op:'decode3d',text,old}),
    upgrade3d: cfg => checked({op:'upgrade3d',cfg}),
    spatial(cfg,assets) {
      const {id}=checked({op:'new3d',cfg})
      return spatialSession(id,cfg,assets)
    },
    defaults: () => checked({op: 'defaults'}),
    analyzeCreation: (text, selected) => call({
      op: 'analyzeCreation', text, selected: selected || null
    }),
    analyzeEdit: (text, old, forced) => call({op:'analyzeEdit', text, old, forced:forced || null}),
    previewEdit: (context, candidate) => call({op:'previewEdit', context, candidate}),
    previewSelection: (context, text) => call({op:'previewEdit', context, text}),
    applyEdit: (id, context) => call({op:'applyEdit', id, context}),
    cancelEdit: id => call({op:'cancelEdit', id}),
    classify: (text, kind, old, forced) => checked({op:'classify', text, kind, old, forced:forced || null}),
    splitPreview: (text, target) => call({op:'splitPreview',text,target}),
    decode: (text, old, forced) => call({op: 'decode', text, old, forced: forced || null}),
    decodeWater: (text, old, forced, seed = Math.floor(Math.random() * 0x100000000)) => call({op:'decodeWater', text, seed,
      old:old?.mode==='water' ? old : null, forced:forced==='water'}),
    decodeDuel: (text, old) => call({op: 'decodeDuel', text, old}),
    decodeBadminton: (text, old) => call({op: 'decodeBadminton', text, old}),
    mentionsPhysics: text => checked({op: 'mentionsPhysics', text}),
    decodePhysics: (text, old = null) => call({op: 'decodePhysics', text, old}),
    moduleSource: () => source,
    validate: cfg => call(specRequest('validate', cfg)).error,
    generateTerrain: cfg => checked({op:'generateTerrain', cfg}),
    newCowRun(seed) {
      const {id} = checked({op: 'newCowRun', seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'cowRunSnapshot', id}),
        step: (dt, input = {}) => checked({op: 'cowRunStep', id, dt, input}),
        free: () => checked({op: 'free', id})
      }
    },
    newDorm(stage, seed) {
      const {id} = checked({op: 'newDorm', stage, seed: seed >>> 0})
      return {
        step: ticks => checked({op: 'dormStep', id, ticks}),
        act: action => checked({op: 'dormAction', id, action}),
        free: () => checked({op: 'free', id})
      }
    },
    newSki(level) {
      const {id, course} = checked({op: 'newSki', level})
      return {
        course,
        snapshot: () => checked({op: 'skiSnapshot', id}),
        step: (dt, input = {}) => checked({op: 'skiStep', id, dt, input}),
        free: () => checked({op: 'free', id})
      }
    },
    newStarfall(level) {
      const {id} = checked({op: 'newStarfall', level})
      return {
        snapshot: () => checked({op: 'starfallSnapshot', id}),
        step: (dt, input = {}) => checked({op: 'starfallStep', id, dt, input}),
        revive: () => checked({op: 'starfallRevive', id}),
        free: () => checked({op: 'free', id})
      }
    },
    newDefense(map, seed) {
      const {id} = checked({op: 'newDefense', map, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'defenseSnapshot', id}),
        step: dt => checked({op: 'defenseStep', id, dt}),
        order: order => checked({op: 'defenseOrder', id, order}),
        free: () => checked({op: 'free', id})
      }
    },
    newSnackDefense(stage, seed) {
      const {id} = checked({op: 'newSnackDefense', stage, seed: seed >>> 0})
      return {
        step: (dt, input = {}) => checked({op: 'defend', id, dt, input}),
        free: () => checked({op: 'free', id})
      }
    },
    newHeist(level) {
      const {id} = checked({op: 'newHeist', level})
      return {
        step: (ticks = 0, command = null) => checked({op: 'heist', id, ticks, command}),
        free: () => checked({op: 'free', id})
      }
    },
    newVillage(save = null) {
      const {id, state} = checked({op: 'newVillage', save})
      return {
        state,
        act: action => checked({op: 'village', id, action}),
        free: () => checked({op: 'free', id})
      }
    },
    newKitchen(level) {
      const {id} = checked({op: "newKitchen", level})
      return {
        step: (dt = 0, dx = 0, jump = false, dx2 = 0, jump2 = false) =>
          checked({op: "kitchenStep", id, dt, input: [[dx, jump], [dx2, jump2]]}),
        free: () => checked({op: "free", id})
      }
    },
    newDive(profile, seed) {
      const {id, prices, costs} = checked({op: 'newDive', profile, seed: seed >>> 0})
      return {
        prices, costs,
        swim: (steps = 0, controls = {}) => checked({op: 'swim', id, steps, controls}),
        serve: () => checked({op: 'serve', id}),
        buy: index => checked({op: 'buy', id, index}),
        free: () => checked({op: 'free', id})
      }
    },
    turtle(seed) {
      const {id} = checked({op:'newTurtle', seed:seed >>> 0})
      return {
        step: (dt, action) => checked({op:'turtleStep', id, dt, action}),
        free: () => checked({op:'free', id})
      }
    },
    newCloud(level, ordeal, seed) {
      const {id} = checked({op: 'newCloud', level, ordeal, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'cloudSnapshot', id}),
        step: (dt, input) => checked({op: 'cloudStep', id, dt, input}),
        pick: perk => checked({op: 'cloudPick', id, perk}),
        free: () => checked({op: 'free', id})
      }
    },
    capyAim: (x, y) => checked({op: 'capyAim', x, y}),
    newCapy(level) {
      const {id} = checked({op: 'newCapy', level})
      return {
        snapshot: () => checked({op: 'capySnapshot', id}),
        launch: (x, y) => checked({op: 'capyLaunch', id, x, y}),
        step: (dt, skill = false) => checked({op: 'capyStep', id, dt, skill}),
        free: () => checked({op: 'free', id})
      }
    },
    newOvertime(hero, seed) {
      const {id} = checked({op: 'newOvertime', hero, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'overtimeSnapshot', id}),
        step: (dt, input) => checked({op: 'overtimeStep', id, dt, input}),
        pick: perk => checked({op: 'overtimePick', id, perk}),
        free: () => checked({op: 'free', id})
      }
    },
    newRun(bird, seed) {
      const {id} = checked({op: 'newRun', bird, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'runSnapshot', id}),
        step: (dt, input = {}) => checked({op: 'runStep', id, dt, input}),
        free: () => checked({op: 'free', id})
      }
    },
    newChick(hull, seed) {
      const {id} = checked({op: 'newChick', hull, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'chickSnapshot', id}),
        step: (dt, input = {}) => checked({op: 'chickStep', id, dt, input}),
        revive: () => checked({op: 'chickRevive', id}),
        free: () => checked({op: 'free', id})
      }
    },
    newFlight(players, seed) {
      const {id} = checked({op: 'newFlight', players, seed: seed >>> 0})
      return {
        snapshot: () => checked({op: 'flightSnapshot', id}),
        step: (dt, controls) => checked({op: 'flightStep', id, dt, controls}),
        free: () => checked({op: 'free', id})
      }
    },
    effectCatalog: cfg => checked({op:'effectCatalog',cfg}),
    planEffects: (cfg,effects,revision,request) => checked({op:'planEffects',cfg,effects,revision,request}),
    normalizeEffects: (effects, resolve = false) => checked({op:'normalizeEffects', effects, resolve}),
    previewEffects(effects, event, reducedMotion = false) {
      const {id} = checked({op:'previewEffects', effects, event, reducedMotion})
      return {
        frame: dt => checked({op:'previewFrame', id, dt}),
        free: () => checked({op:'free', id})
      }
    },
    newGame(cfg, seed, options = {}) {
      const {effects,reducedMotion=false,portrait=false}=typeof options==='boolean'?{portrait:options}:options
      if(portrait&&!['collect','avoid','tap'].includes(cfg?.mode))throw new Error('这种玩法暂不支持竖屏。')
      const request=specRequest('new',cfg,seed)
      if(request.op==='newGame')Object.assign(request,{effects,reducedMotion,portrait})
      const {id}=checked(request)
      return controls(id)
    }
  })
}
const weft = createWeft('/*__WASM__*/')
function modelRefs(cfg){
  if(cfg?.mode!=='scene3d')return new Map()
  return new Map([cfg.stage,cfg.actor,cfg.marker,...(cfg.wall?[cfg.wall.model]:[]),...cfg.entities.map(e=>e.model)].map(key=>[key.id+'-v'+key.version,key]))
}
