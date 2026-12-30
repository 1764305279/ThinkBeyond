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
  return {
    openai: route('OpenAI', 'https://api.openai.com/v1/chat/completions', env.WEFT_OPENAI_KEY, 'WEFT_OPENAI_KEY'),
    deepseek: route('DeepSeek', 'https://api.deepseek.com/chat/completions', env.WEFT_DEEPSEEK_KEY, 'WEFT_DEEPSEEK_KEY'),
    compatible: route('自定义兼容接口', custom, env.WEFT_COMPAT_KEY, 'WEFT_COMPAT_URL · WEFT_COMPAT_KEY')
  }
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

async function boundedJSON(response) {
  check(response.body, '模型返回内容为空。', 502, 'format')
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    check(size <= 65536, '模型响应过大。', 502, 'format')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const tokens = n => Number.isSafeInteger(n) && n >= 0 && n < 10000000 ? n : null

function makeAdapter(channels, engine, send = fetch, timeout = 45000) {
  return async function generate(model, input, usage) {
    const channel = channels[model.channel]
    check(channel?.ready, '模型渠道尚未配置。', 503, 'unavailable')
    if (model.channel === 'sandbox') {
      await new Promise(resolve => setTimeout(resolve, 450))
      // Let the job validator see any conflict with the selected genre.
      const result = engine.decode(input.prompt, input.base, input.guided ? '' : input.forced)
      check(!result.error, result.error, 422, 'unsupported')
      return result.cfg
    }
    const signal = AbortSignal.timeout(timeout)
    let data
    try {
      const response = await send(channel.url, {
        method: 'POST', redirect: 'error', signal,
        headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + channel.key},
        body: JSON.stringify({
          model: model.upstream,
          messages: [{role: 'system', content: system}, {role: 'user', content: JSON.stringify(input)}],
          response_format: {type: 'json_object'}, stream: false,
          ...(model.channel === 'openai' ? {max_completion_tokens: 1024, store: false} : {max_tokens: 1024})
        })
      })
      if (!response.ok || response.status === 206) {
        // A failed cleanup must not mask the status already returned by the provider.
        try { await response.body?.cancel() } catch {}
        if (response.status === 206) throw new Problem(502, '模型未返回完整规则。', 'format')
        if (response.status === 429) throw new Problem(503, '上游忙，请稍后重试。', 'limited')
        if ([401, 403].includes(response.status)) throw new Problem(503, '渠道授权异常，请联系管理员。', 'auth')
        throw new Problem(502, '模型服务暂不可用。', 'upstream')
      }
      data = await boundedJSON(response)
      usage.input = tokens(data?.usage?.prompt_tokens)
      usage.output = tokens(data?.usage?.completion_tokens)
      const choice = Array.isArray(data?.choices) ? data.choices[0] : null
      check(!choice?.message?.refusal && choice?.finish_reason === 'stop' &&
        typeof choice.message?.content === 'string', '模型未返回完整规则。', 502, 'format')
      const cfg = JSON.parse(choice.message.content)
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

module.exports = {routes, makeAdapter}
