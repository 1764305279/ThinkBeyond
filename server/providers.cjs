'use strict'

const {check, Problem} = require('./common.cjs')

// Addresses and credentials come exclusively from the server operator.
// A catalog editor may choose a named route, never an arbitrary destination.
function routes(env, demo = false) {
  if (demo) return {sandbox: {name: '本机模拟', ready: true, hint: '仅演练流程，不会请求云端'}}
  const custom = env.WEFT_COMPAT_URL
  if (custom) {
    const url = new URL(custom)
    check(url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash,
      '兼容渠道需配置 HTTPS 接口地址。')
  }
  const route = (name, url, key, hint) => ({name, url, key, hint, ready: !!(url && key?.trim())})
  const all = {
    openai: route('OpenAI', 'https://api.openai.com/v1/chat/completions', env.WEFT_OPENAI_KEY, 'WEFT_OPENAI_KEY'),
    deepseek: route('DeepSeek', 'https://api.deepseek.com/chat/completions', env.WEFT_DEEPSEEK_KEY, 'WEFT_DEEPSEEK_KEY'),
    compatible: route('自定义兼容接口', custom, env.WEFT_COMPAT_KEY, 'WEFT_COMPAT_URL · WEFT_COMPAT_KEY')
  }
  all.openai.directory = 'https://api.openai.com/v1/models'
  all.deepseek.directory = 'https://api.deepseek.com/models'
  all.compatible.directory = env.WEFT_COMPAT_MODELS_URL
  // Each operator-defined slot is independent of the original compatible endpoint.
  for (const id of (env.WEFT_CHANNELS || '').split(',').map(s=>s.trim()).filter(Boolean)) {
    check(/^[a-z][a-z0-9_]{0,23}$/.test(id) && !(id in all), '渠道 ID 无效或重复。')
    const prefix = 'WEFT_CHANNEL_' + id.toUpperCase()
    const protocol = env[prefix+'_PROTOCOL'] || 'compatible'
    check(['compatible','openai','deepseek'].includes(protocol), '不支持此渠道协议。')
    const name = (env[prefix+'_NAME'] || id).trim()
    check(name.length && name.length<=40, '请检查渠道名称。')
    const url = env[prefix+'_URL']
    if (url) {
      let parsed
      try { parsed = new URL(url) } catch {}
      check(parsed?.protocol === 'https:' && !parsed.username && !parsed.password &&
        !parsed.search && !parsed.hash && parsed.pathname !== '/', '渠道需要完整的 HTTPS 接口地址。')
    }
    all[id] = {...route(name,url,env[prefix+'_KEY'],prefix),protocol,optIn:true,directory:env[prefix+'_MODELS_URL']}
  }
  for (const {url,directory} of Object.values(all)) {
    if (!directory) continue
    let parsed
    try { parsed = new URL(directory) } catch {}
    check(parsed?.protocol === 'https:' && url && parsed.origin === new URL(url).origin &&
      !parsed.username && !parsed.password && !parsed.search && !parsed.hash && parsed.pathname !== '/',
      '模型目录需要与生成接口同源的完整 HTTPS 地址。')
  }
  return all
}

const system = `你是 ThinkBeyond 游戏规则编辑器。只返回一个 JSON 对象，不输出代码或说明。
输入包含本轮需求 prompt、基线 base、用途 kind（create 新建、edit 修改、remix 二创）和指定玩法 forced。
只修改需求涉及的属性，未提及的沿用基线。forced 非空时优先遵守。对无法实现的核心诉求或无关输入返回 {"unsupported":true}。
guided 为 true 时，创作者已选定玩法、风格和目标物。必须保留 base 的 mode、theme 和 item，仅可按需求调整 time、target、lives 和 speed。若需求与选择冲突，或要求调整躲避玩法的目标数量，返回 {"unsupported":true}。
支持 theme: sky 云海、wood 森林、neon 霓虹或赛博朋克、sea 深海、hellas 古希腊、modern 后现代、palace 古代宫廷、ink 水墨江湖、orbit 深空科幻、egypt 古埃及、aurora 极光雪境、gothic 哥特古堡。
mode: collect 飞行收集、tap 点选寻宝或点击标靶、avoid 躲避尖刺。item: star 星星、gem 宝石、mail 信封、light 萤火虫、bullseye 标靶。
speed 为 1 慢、2 标准、3 快。lives 为 1 至 9，time 为 10 至 120 秒，target 为 1 至 50。
收集目标不高于 (time-3)*0.75，点选不高于 (time-3)*1.3。躲避保留原目标。所有数值均为整数。
只允许以下七字段，示例 {"theme":"wood","mode":"tap","item":"light","time":30,"target":12,"lives":3,"speed":1}。`

async function boundedJSON(response, limit = 65536) {
  check(response.body, '模型返回内容为空。', 502, 'format')
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    check(size <= limit, '模型响应过大。', 502, 'format')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const modelId = id => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,99}$/.test(id)

async function directory(channels, id, send = fetch, timeout = 15000) {
  check(typeof id === 'string' && Object.hasOwn(channels,id), '请选择有效渠道。')
  const channel = channels[id]
  if (id === 'sandbox' && !channel.url) return {ids:['demo-light','demo-plus','demo-story','demo-art']}
  check(channel.ready && channel.directory, '渠道未配置目录，可手填模型 ID。', 409)
  try {
    const res = await send(channel.directory, {method:'GET',redirect:'error',signal:AbortSignal.timeout(timeout),
      headers:{Authorization:'Bearer ' + channel.key}})
    if (res.status !== 200) {
      await res.body?.cancel()
      throw new Error()
    }
    const {data} = await boundedJSON(res, 1024 * 1024)
    if (!Array.isArray(data)) throw new Error()
    return {ids:[...new Set(data.map(item=>item?.id).filter(modelId))].sort()}
  } catch {
    throw new Problem(502, '暂时无法读取目录，可手填模型 ID。', 'directory')
  }
}

const tokens = n => Number.isSafeInteger(n) && n >= 0 && n < 10000000 ? n : null

function recordUsage(usage, data) {
  usage.complete = true
  usage.responseId = modelId(data?.id) ? data.id : null
  usage.responseModel = modelId(data?.model) ? data.model : null
  const u = data?.usage || {}
  const details = u.prompt_tokens_details
  usage.input = tokens(u.prompt_tokens)
  usage.output = tokens(u.completion_tokens)
  usage.read = tokens(details?.cached_tokens ?? u.prompt_cache_hit_tokens)
  usage.write = tokens(details?.cache_write_tokens)
  const inconsistent = (value, expected) => value !== undefined && (tokens(value) == null || value !== expected)
  usage.invalid = usage.input == null || usage.output == null ||
    inconsistent(u.total_tokens,usage.input+usage.output) ||
    inconsistent(details?.cached_tokens,usage.read) || inconsistent(u.prompt_cache_hit_tokens,usage.read) ||
    inconsistent(details?.cache_write_tokens,usage.write) ||
    inconsistent(u.prompt_cache_miss_tokens,usage.input-usage.read) ||
    (usage.read ?? 0)+(usage.write ?? 0)>usage.input
  usage.inconsistent = usage.invalid && (usage.input != null && usage.output != null ||
    (u.prompt_tokens != null && usage.input == null) || (u.completion_tokens != null && usage.output == null))
  const reasoning = u.completion_tokens_details?.reasoning_tokens
  if (reasoning !== undefined && (tokens(reasoning) == null || reasoning>usage.output)) usage.inconsistent = usage.invalid = true
}

const maxOutput = 1024
function requestBody(model, input, channel) {
  return JSON.stringify({
    model: model.upstream,
    messages: [{role: 'system', content: input.agent
      ? system+'\n按 agent 的职位和启用技能提出完整规则。proposal 是上一位协作者的候选，仅供复核。负责人给出最终方案。所有角色均须遵守上述输出格式，不能执行工具或输出说明。'
      : system}, {role: 'user', content: JSON.stringify(input)}],
    response_format: {type: 'json_object'}, stream: false,
    ...((channel.protocol || model.channel) === 'openai' ? {max_completion_tokens: maxOutput, store: false} : {max_tokens: maxOutput})
  })
}

function makeAdapter(channels, engine, send = fetch, timeout = 45000, resolveChannel = model => channels[model.channel]) {
  return async function generate(model, input, usage) {
    const channel = resolveChannel(model) || channels[model.channel]
    check(channel?.ready, '模型渠道尚未配置。', 503, 'unavailable')
    if (model.channel === 'sandbox' && !channel.url) {
      await new Promise(resolve => setTimeout(resolve, 450))
      // Let the job validator see any conflict with the selected genre.
      const result = engine.decode(input.prompt, input.base, input.guided ? '' : input.forced)
      check(!result.error, result.error, 422, 'unsupported')
      usage.structured = 1
      return result.cfg
    }
    usage.connected = 0
    const signal = AbortSignal.timeout(timeout)
    let data
    try {
      const response = await send(channel.url, {
        method: 'POST', redirect: 'error', signal,
        headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + channel.key},
        body: requestBody(model,input,channel)
      })
      usage.connected = 1
      usage.structured = 0
      if (!response.ok || response.status === 206) {
        // A failed cleanup must not mask the status already returned by the provider.
        try { await response.body?.cancel() } catch {}
        if (response.status === 206) throw new Problem(502, '模型未返回完整规则。', 'format')
        if (response.status === 429) throw new Problem(503, '上游忙，请稍后重试。', 'limited')
        if ([401, 403].includes(response.status)) throw new Problem(503, '渠道授权异常，请联系管理员。', 'auth')
        throw new Problem(502, '模型服务暂不可用。', 'upstream')
      }
      data = await boundedJSON(response)
      recordUsage(usage,data)
      const choice = Array.isArray(data?.choices) && data.choices.length === 1 ? data.choices[0] : null
      check(!choice?.message?.refusal && !choice?.message?.tool_calls && !choice?.message?.function_call &&
        choice?.finish_reason === 'stop' &&
        typeof choice.message?.content === 'string', '模型未返回完整规则。', 502, 'format')
      const cfg = JSON.parse(choice.message.content)
      usage.structured = Number(!!cfg && typeof cfg === 'object' && !Array.isArray(cfg))
      check(!cfg?.unsupported, '当前游戏引擎暂不支持这项需求，请调整描述。', 422, 'unsupported')
      return cfg
    } catch (e) {
      if (e instanceof Problem) throw e
      if (signal.aborted) throw new Problem(504, '模型响应超时，请稍后重试。', 'timeout')
      if (e instanceof SyntaxError) throw new Problem(502, '模型返回格式无效。', 'format')
      throw new Problem(502, '暂时无法连接模型服务。', 'network')
    }
  }
}

module.exports = {routes, makeAdapter, modelId, directory, requestBody, maxOutput}
