use super::runtime::Engine;
use crate::project::{Project, Revision};
use serde_json::{Value, json};
use std::sync::OnceLock;
use weft_rules::effect_library;
use weft_spec::GameSpec;
use weft_spec::effects::Effects;

pub(super) type Reply = Result<Value, String>;

struct Tool {
    spec: Value,
    run: fn(&mut Engine, &Value) -> Reply,
}

fn tool(
    name: &str,
    description: &str,
    read_only: bool,
    required: &[&str],
    properties: Value,
    run: fn(&mut Engine, &Value) -> Reply,
) -> Tool {
    Tool {
        spec: json!({
            "name":name,"description":description,
            "inputSchema":{"type":"object","properties":properties,
                "required":required,"additionalProperties":false},
            "annotations":{"readOnlyHint":read_only,"openWorldHint":false,
                "destructiveHint":name == "thinkbeyond_close"}
        }),
        run,
    }
}

fn catalog() -> &'static [Tool] {
    static TOOLS: OnceLock<Vec<Tool>> = OnceLock::new();
    TOOLS.get_or_init(|| {
        let cfg = json!({"type":"object","description":"thinkbeyond_decode 返回的 cfg 或桌面工程 versions 中的一项。"});
        let id = json!({"type":"integer","minimum":1,"maximum":u32::MAX,"description":"当前连接内 start 返回的游戏编号。"});
        let x = json!({"type":"number","minimum":0,"maximum":960});
        let y = json!({"type":"number","minimum":0,"maximum":540});
        let effects = json!({"type":"object","description":"与 cfg 并列的 v1 特效绑定，可原样使用 thinkbeyond_effects 返回的 effects。省略则沿用旧版默认。"});
        let revision_schema = json!({"type":"integer","minimum":1,"maximum":u32::MAX,"description":"当前草稿版本，新作传 1。"});
        let event = json!({"type":"string","enum":["pickup","damage","win","loss"]});
        let operation = json!({"oneOf":[
            {"type":"object","required":["op"],"properties":{"op":{"const":"complete"}},"additionalProperties":false,
             "description":"按主题补齐缺少的事件，保留手动设置和显式关闭。"},
            {"type":"object","required":["op","event","id","version"],"properties":{"op":{"const":"usePreset"},"event":event,"id":{"type":"string"},"version":{"const":1}},"additionalProperties":false},
            {"type":"object","required":["op","text"],"properties":{"op":{"const":"describe"},"event":event,"text":{"type":"string","maxLength":240}},"additionalProperties":false},
            {"type":"object","required":["op","event","id","params"],"properties":{"op":{"const":"updateLayer"},"event":event,"id":{"type":"string"},"params":{"type":"object","additionalProperties":false,"required":["count"],"properties":{"count":{"type":"integer","minimum":1,"maximum":64}}}},"additionalProperties":false},
            {"type":"object","required":["op","event","anchor","layers"],"properties":{"op":{"const":"setBinding"},"event":event,"anchor":{"enum":["hitPoint","screen"]},"layers":{"type":"array","maxItems":4,"items":{"type":"object"}}},"additionalProperties":false}
        ]});
        vec![
            tool("thinkbeyond_decode","用本机中文模板生成或调整游戏规则，返回 cfg。示例「森林里点击 8 只萤火虫」。",true,&["text"],
                json!({
                    "text":{"type":"string","minLength":1,"maxLength":2048},
                    "template":{"type":"string","enum":["classic","scene3d","water","duel","badminton"],
                        "description":"新建默认为 classic。三维密室或灯塔用 scene3d。传 old 时默认沿用原模板。"},
                    "old":cfg
                }), |_,args| decode(args)),
            tool("thinkbeyond_validate","用桌面引擎校验一份规则。成功返回 valid 和 cfg。",true,&["cfg"],
                json!({"cfg":cfg}), |_,args| Ok(json!({"valid":true,"cfg":revision(&args["cfg"])?}))),
            tool("thinkbeyond_effect_catalog","查询飞行收集、点选寻宝或极限躲避可用的特效组合，返回预设 id、version、事件、锚点、推荐和可编辑图层。",true,&["cfg"],
                json!({"cfg":cfg}), |_,args| Ok(json!({"presets":effect_library::catalog(&classic(args)?)?}))),
            tool("thinkbeyond_effects","生成特效候选。新作传 revision=1，request 为 {\"schemaVersion\":1,\"baseRevision\":1,\"operations\":[{\"op\":\"complete\"}]}。续改传当前 effects。确认后将返回的 effects 用于试玩和工程。",true,&["cfg","revision","request"],
                json!({"cfg":cfg,"effects":effects,"revision":revision_schema,
                    "request":{"type":"object","required":["schemaVersion","baseRevision","operations"],"additionalProperties":false,
                        "properties":{"schemaVersion":{"const":1},"baseRevision":revision_schema,
                            "operations":{"type":"array","minItems":1,"maxItems":8,"items":operation}}}}), |_,args| plan(args)),
            tool("thinkbeyond_project","生成一个新作品的单版本工程。把 project 对象另存为 UTF-8 .thinkbeyond 文件，即可在桌面版打开。服务不写文件。",true,&["title","cfg"],
                json!({"title":{"type":"string","minLength":1,"maxLength":24},"cfg":cfg,"effects":effects}), |_,args| project(args)),
            tool("thinkbeyond_start","从 cfg 开始独立试玩，返回 id、初始 snapshot 和每帧 input 示例。最多同时保留 8 局。",false,&["cfg"],
                json!({"cfg":cfg,"effects":effects,"seed":{"type":"integer","minimum":0,"maximum":u32::MAX,"default":1,"description":"七字段玩法的随机种子。"}}),
                |engine,args| engine.start(revision(&args["cfg"])?,args.get("seed"),bindings(args)?)),
            tool("thinkbeyond_snapshot","只读当前游戏快照。未调用 step 时游戏时间停止。",true,&["id"],
                json!({"id":id}), Engine::snapshot),
            tool("thinkbeyond_step","按相同输入推进 1 至 120 帧，返回末帧快照。input 可省略或按 start 给出的示例填写。",false,&["id"],
                json!({"id":id,
                    "frames":{"type":"integer","minimum":1,"maximum":120,"default":1},
                    "dt":{"type":"number","exclusiveMinimum":0,"maximum":0.06,"description":"每帧秒数，默认 1/60。对战和羽毛球使用固定步长，请省略。"},
                    "input":{"type":"object","description":"按当前玩法填写，如 {\"dx\":1} 或三维 {\"dx\":1,\"dz\":0,\"interact\":false}。"}
                }), Engine::step),
            tool("thinkbeyond_tap","在 960×540 逻辑画布上点击，适用于普通二维游戏、二维互动场景和挖土引水。",false,&["id","x","y"],
                json!({"id":id,"x":x,"y":y}), Engine::tap),
            tool("thinkbeyond_dig","挖土引水中从 (x,y) 挖到 (toX,toY)。",false,&["id","x","y","toX","toY"],
                json!({"id":id,"x":x,"y":y,"toX":x,"toY":y}), Engine::dig),
            tool("thinkbeyond_next_level","挖土引水过关后进入下一关。",false,&["id"],
                json!({"id":id}), Engine::next_level),
            tool("thinkbeyond_close","释放一局试玩，编号随即失效。",false,&["id"],
                json!({"id":id}), Engine::close),
        ]
    })
}

pub(super) fn list() -> Vec<&'static Value> {
    catalog().iter().map(|t| &t.spec).collect()
}

pub(super) fn call(engine: &mut Engine, name: &str, args: &Value) -> Option<Reply> {
    let tool = catalog().iter().find(|t| t.spec["name"] == name)?;
    let schema = &tool.spec["inputSchema"];
    if args
        .as_object()?
        .keys()
        .any(|k| schema["properties"].get(k).is_none())
        || schema["required"]
            .as_array()?
            .iter()
            .any(|k| args.get(k.as_str().unwrap()).is_none())
    {
        return Some(Err(
            "工具参数缺失或多余，请按 tools/list 的 inputSchema 调用。".into(),
        ));
    }
    Some((tool.run)(engine, args))
}

fn revision(value: &Value) -> Result<Revision, String> {
    let cfg: Revision = serde_json::from_value(value.clone())
        .map_err(|_| "请传入完整的游戏规则 cfg，可用 thinkbeyond_decode 生成。")?;
    cfg.check_rules()?;
    Ok(cfg)
}

fn decode(args: &Value) -> Reply {
    let text = args["text"]
        .as_str()
        .filter(|s| !s.trim().is_empty() && s.chars().count() <= 2048)
        .ok_or("描述不能为空或超过 2048 个字符。")?;
    let old = args.get("old").map(revision).transpose()?;
    let template = match &old {
        None => args
            .get("template")
            .map_or(Some("classic"), Value::as_str)
            .ok_or("请指定有效的模板名。")?,
        Some(Revision::Legacy(_)) => "classic",
        Some(Revision::Spatial(_)) => "scene3d",
        Some(Revision::Water(_)) => "water",
        Some(Revision::Duel(_)) => "duel",
        Some(Revision::Badminton(_)) => "badminton",
        Some(_) => return Err("此类工程请直接编辑 cfg，再用 thinkbeyond_validate 校验。".into()),
    };
    if args.get("template").is_some_and(|t| t != template) {
        return Err("原规则与指定模板不匹配。".into());
    }
    let cfg = match template {
        "classic" => {
            let base = if let Some(Revision::Legacy(cfg)) = old {
                cfg
            } else {
                GameSpec::default()
            };
            Revision::Legacy(weft_rules::decode(text, &base, None)?)
        }
        "scene3d" => {
            let base = if let Some(Revision::Spatial(cfg)) = &old {
                Some(cfg)
            } else {
                None
            };
            Revision::Spatial(weft_rules::spatial::decode(text, base)?)
        }
        "water" => {
            let base = if let Some(Revision::Water(cfg)) = &old {
                Some(cfg)
            } else {
                None
            };
            Revision::Water(
                weft_rules::decode_water(text, base, true)?.ok_or("无法识别引水规则。")?,
            )
        }
        "duel" => {
            let base = if let Some(Revision::Duel(cfg)) = old {
                cfg
            } else {
                Default::default()
            };
            Revision::Duel(weft_rules::decode_duel(text, &base)?)
        }
        "badminton" => {
            let base = if let Some(Revision::Badminton(cfg)) = old {
                cfg
            } else {
                Default::default()
            };
            Revision::Badminton(weft_rules::decode_badminton(text, &base)?)
        }
        _ => return Err("未知模板，请查看 thinkbeyond_decode 的 template 选项。".into()),
    };
    cfg.check_rules()?;
    Ok(json!({"cfg":cfg}))
}

fn classic(args: &Value) -> Result<GameSpec, String> {
    match revision(&args["cfg"])? {
        Revision::Legacy(cfg) => Ok(cfg),
        _ => Err("当前玩法不支持特效组合。".into()),
    }
}

fn bindings(args: &Value) -> Result<Option<Effects>, String> {
    let Some(raw) = args.get("effects") else {
        return Ok(None);
    };
    effect_library::catalog(&classic(args)?)?;
    let effects: Effects =
        serde_json::from_value(raw.clone()).map_err(|_| "请使用有效的 v1 特效绑定。")?;
    effects.validate()?;
    Ok(Some(effects))
}

fn plan(args: &Value) -> Reply {
    let revision =
        serde_json::from_value(args["revision"].clone()).map_err(|_| "请指定草稿版本。")?;
    let request = serde_json::from_value(args["request"].clone())
        .map_err(|_| "特效操作无效，请按工具说明传入。")?;
    let proposed = effect_library::plan(
        &classic(args)?,
        &bindings(args)?.unwrap_or_default(),
        revision,
        request,
    )?;
    Ok(json!(proposed))
}

fn project(args: &Value) -> Reply {
    let mut data = json!({
        "format":"ThinkBeyond","version":1,"title":args["title"],
        "line":[],"versions":[revision(&args["cfg"])?]
    });
    if let Some(effects) = bindings(args)? {
        data["effects"] = json!([effects]);
    }
    let doc = Project::decode(data.to_string().as_bytes())?;
    Ok(json!({"fileName":doc.file_name(),"project":doc}))
}
