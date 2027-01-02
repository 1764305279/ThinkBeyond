mod abi;
pub use abi::{ABI_VERSION, MAX_REQUEST, MAX_RESPONSE, SessionBridge};

use crate::assistant::{Assistant, Context, Draft};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use weft_engine::badminton::{Badminton, Input as BadmintonInput};
use weft_engine::bubble::Input as BubbleInput;
use weft_engine::cow_run::{Command as CowCommand, Run as CowRun};
use weft_engine::dive::{Controls, Dive, PRICES, Phase, Profile};
use weft_engine::dorm::{Action as DormAction, Dorm};
use weft_engine::duel::{Duel, Input as DuelInput};
use weft_engine::duo::{self, DuoGame};
use weft_engine::heist::{Command, Heist};
use weft_engine::hotpot::Kitchen;
use weft_engine::model::{self, Model};
use weft_engine::physics::PhysicsGame;
use weft_engine::render::Frame;
use weft_engine::run::{Project, Run, World};
use weft_engine::sausage::{Defense, Order};
use weft_engine::scene;
use weft_engine::ski::{Ski, SkiInput};
use weft_engine::snack::{Defense as SnackDefense, Input as SnackInput};
use weft_engine::spatial::{self, Intent};
use weft_engine::starfall::{Keys, Starfall};
use weft_engine::turtle::{Action as TurtleAction, Race};
use weft_engine::village::{Action, Save, Village};
use weft_engine::water::WaterGame;
use weft_engine::{Feedback, Game, PadInput, Preview, Snapshot};
use weft_engine::{
    capy::{Capy, aim},
    chick::{Chick, Pilot},
    cloudstride::Cloudstride,
    flight::{Control, Flight},
    legday::{Buttons, Run as LegRun},
    overtime::{Input, Overtime},
};
use weft_rules::{FieldSource, FieldSources};
use weft_spec::PhysicsPresetRef;
use weft_spec::Scene3dSpec;
use weft_spec::effects::{Effects, Event};
use weft_spec::input::TimedInput;
use weft_spec::{BadmintonSpec, DuelSpec, DuoSpec, GameSpec, Mode, SceneSpec, WaterSpec};
use weft_spec::{ModelRef, ModelView};

mod playtest;

pub const MAX_INPUT: usize = 16 * 1024;
const INVALID_INPUT: &str = "请检查玩法、场景、目标物和参数是否有效，数值需为整数。";
const GAME_MISSING: &str = "本局游戏已结束，请重新开始。";

#[derive(Deserialize)]
struct Point {
    x: f64,
    y: f64,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
enum Request {
    PreviewEdit {
        context: Box<Context>,
        candidate: Option<Box<Draft>>,
        text: Option<String>,
    },
    ApplyEdit {
        id: u32,
        context: Box<Context>,
    },
    CancelEdit {
        id: u32,
    },
    Playtest {
        start: serde_json::Value,
    },
    Seal {
        id: u32,
    },
    TakeFeedback {
        id: u32,
    },
    Replay {
        id: u32,
    },
    ReplayStep {
        id: u32,
    },
    Decode3d {
        text: String,
        old: Option<Scene3dSpec>,
    },
    Upgrade3d {
        cfg: Scene3dSpec,
    },
    Validate3d {
        cfg: Scene3dSpec,
    },
    New3d {
        cfg: Scene3dSpec,
    },
    Advance3d {
        id: u32,
        dt: f64,
        input: Intent,
    },
    Camera3d {
        id: u32,
        action: weft_engine::spatial::CameraAction,
    },
    Pause3d {
        id: u32,
    },
    EditorView {
        id: u32,
        width: usize,
        height: usize,
    },
    NewView {
        cfg: ModelView,
    },
    LoadModel {
        id: u32,
        key: ModelRef,
    },
    InstallEffect {
        id: u32,
        asset: String,
        width: usize,
    },
    SetReducedMotion {
        id: u32,
        reduced: bool,
    },
    PreviewEffect {
        id: u32,
        event: spatial::Cue,
        progress: f32,
        reduced: bool,
        width: usize,
        height: usize,
    },
    Draw {
        id: u32,
        width: usize,
        height: usize,
        yaw: f32,
    },
    Defaults,
    AnalyzeCreation {
        text: String,
        selected: Option<Mode>,
    },
    AnalyzeEdit {
        text: String,
        old: GameSpec,
        forced: Option<Mode>,
    },
    Validate {
        cfg: GameSpec,
    },
    ValidateScene {
        cfg: SceneSpec,
    },
    NewScene {
        cfg: SceneSpec,
    },
    ValidateDuel {
        cfg: DuelSpec,
    },
    DecodeDuel {
        text: String,
        #[serde(default)]
        old: DuelSpec,
    },
    NewDuel {
        cfg: DuelSpec,
    },
    Duel {
        id: u32,
        inputs: [DuelInput; 2],
    },
    MentionsPhysics {
        text: String,
    },
    DecodePhysics {
        text: String,
        old: Option<PhysicsPresetRef>,
    },
    ValidatePhysics {
        cfg: PhysicsPresetRef,
    },
    NewPhysics {
        cfg: PhysicsPresetRef,
    },
    PhysicsFrame {
        id: u32,
        ms: f64,
        shot: Option<[f64; 2]>,
    },
    PhysicsAim {
        id: u32,
        delta: [f64; 2],
    },
    ValidateBadminton {
        cfg: BadmintonSpec,
    },
    DecodeBadminton {
        text: String,
        #[serde(default)]
        old: BadmintonSpec,
    },
    NewBadminton {
        cfg: BadmintonSpec,
    },
    Badminton {
        id: u32,
        inputs: [BadmintonInput; 2],
    },
    GenerateTerrain {
        cfg: weft_spec::TerrainSpec,
    },
    ValidateWater {
        cfg: WaterSpec,
    },
    NewWater {
        cfg: WaterSpec,
    },
    DecodeWater {
        text: String,
        old: Option<WaterSpec>,
        forced: bool,
        seed: Option<u32>,
    },
    ValidateDuo {
        cfg: DuoSpec,
    },
    NewDuo {
        cfg: DuoSpec,
    },
    StepDuo {
        id: u32,
        dt: f64,
        axes: [i32; 2],
        jumps: [bool; 2],
    },
    Classify {
        text: String,
        kind: weft_rules::usage::Task,
        old: Option<GameSpec>,
        forced: Option<Mode>,
    },
    SplitPreview {
        text: String,
        target: u32,
    },
    Decode {
        text: String,
        old: GameSpec,
        forced: Option<Mode>,
    },
    EffectCatalog {
        cfg: GameSpec,
    },
    PlanEffects {
        cfg: GameSpec,
        #[serde(default)]
        effects: Effects,
        revision: u32,
        request: weft_rules::effect_library::Request,
    },
    NormalizeEffects {
        effects: Effects,
        resolve: bool,
    },
    PreviewEffects {
        effects: Effects,
        event: Event,
        #[serde(rename = "reducedMotion")]
        reduced_motion: bool,
    },
    PreviewFrame {
        id: u32,
        dt: f64,
    },
    NewGame {
        cfg: GameSpec,
        seed: u32,
        #[serde(default)]
        portrait: bool,
        effects: Option<Effects>,
        #[serde(default, rename = "reducedMotion")]
        reduced_motion: bool,
    },
    Settle {
        id: u32,
        dt: f64,
    },
    NewStarfall {
        level: u8,
    },
    StarfallStep {
        id: u32,
        dt: f64,
        input: Keys,
    },
    StarfallRevive {
        id: u32,
    },
    StarfallSnapshot {
        id: u32,
    },
    NewDefense {
        map: u8,
        seed: u32,
    },
    DefenseStep {
        id: u32,
        dt: f64,
    },
    DefenseOrder {
        id: u32,
        order: Order,
    },
    DefenseSnapshot {
        id: u32,
    },
    NewSnackDefense {
        stage: usize,
        seed: u32,
    },
    Defend {
        id: u32,
        dt: f64,
        input: SnackInput,
    },
    NewHeist {
        level: u8,
    },
    Heist {
        id: u32,
        ticks: u8,
        command: Option<Command>,
    },
    NewVillage {
        save: Option<Save>,
    },
    Village {
        id: u32,
        action: Action,
    },
    NewKitchen {
        level: u8,
    },
    KitchenStep {
        id: u32,
        dt: f64,
        input: [(i32, bool); 2],
    },
    NewDive {
        seed: u32,
        profile: Profile,
    },
    Swim {
        id: u32,
        steps: u8,
        controls: Controls,
    },
    Serve {
        id: u32,
    },
    Buy {
        id: u32,
        index: usize,
    },
    NewTurtle {
        seed: u32,
    },
    TurtleStep {
        id: u32,
        dt: f64,
        action: Option<TurtleAction>,
    },
    NewRun {
        bird: u8,
        seed: u32,
    },
    RunStep {
        id: u32,
        dt: f64,
        input: Buttons,
    },
    RunSnapshot {
        id: u32,
    },
    NewCowRun {
        seed: u32,
    },
    CowRunStep {
        id: u32,
        dt: f64,
        input: CowCommand,
    },
    CowRunSnapshot {
        id: u32,
    },
    NewDorm {
        stage: usize,
        seed: u32,
    },
    DormAction {
        id: u32,
        action: DormAction,
    },
    DormStep {
        id: u32,
        ticks: u8,
    },
    NewSki {
        level: u8,
    },
    SkiStep {
        id: u32,
        dt: f64,
        input: SkiInput,
    },
    SkiSnapshot {
        id: u32,
    },
    NewChick {
        hull: u8,
        seed: u32,
    },
    ChickStep {
        id: u32,
        dt: f64,
        input: Pilot,
    },
    ChickSnapshot {
        id: u32,
    },
    ChickRevive {
        id: u32,
    },
    NewFlight {
        players: u8,
        seed: u32,
    },
    NewOvertime {
        hero: u8,
        seed: u32,
    },
    NewCapy {
        level: u8,
    },
    NewCloud {
        level: u8,
        ordeal: bool,
        seed: u32,
    },
    CloudSnapshot {
        id: u32,
    },
    CloudStep {
        id: u32,
        dt: f64,
        input: u8,
    },
    CloudPick {
        id: u32,
        perk: usize,
    },
    CapyAim {
        x: f64,
        y: f64,
    },
    CapyLaunch {
        id: u32,
        x: f64,
        y: f64,
    },
    CapyStep {
        id: u32,
        dt: f64,
        skill: bool,
    },
    CapySnapshot {
        id: u32,
    },
    OvertimeStep {
        id: u32,
        dt: f64,
        input: Input,
    },
    OvertimePick {
        id: u32,
        perk: usize,
    },
    OvertimeSnapshot {
        id: u32,
    },
    FlightStep {
        id: u32,
        dt: f64,
        controls: Vec<Control>,
    },
    FlightSnapshot {
        id: u32,
    },
    Input {
        id: u32,
        event: TimedInput,
    },
    Frame {
        id: u32,
        ms: f64,
    },
    Pause {
        id: u32,
    },
    Resume {
        id: u32,
    },
    TimedReplay {
        id: u32,
    },
    VerifyReplay {
        id: u32,
    },
    Snapshot {
        id: u32,
    },
    Step {
        id: u32,
        dt: f64,
        dx: i32,
        dy: i32,
        touch: Option<Point>,
        #[serde(default)]
        pad: PadInput,
    },
    BubbleStep {
        id: u32,
        dt: f64,
        first: BubbleInput,
        second: Option<BubbleInput>,
    },
    PlatformStep {
        id: u32,
        dt: f64,
        dx: i32,
        jump: bool,
        dx2: i32,
        jump2: bool,
    },
    Tap {
        id: u32,
        x: f64,
        y: f64,
    },
    Dig {
        id: u32,
        from: Point,
        to: Point,
    },
    NextLevel {
        id: u32,
    },
    Cast {
        id: u32,
    },
    Free {
        id: u32,
    },
}

enum Session {
    Play(Box<Run>),
    View(ModelView, Option<Model>),
    Turtle(Box<Race>),
    Duel(Duel),
    Badminton(Badminton),
    Physics(PhysicsGame),
    Water(Box<WaterGame>),
    Duo(Box<DuoGame>),
}

impl Session {
    fn play(&mut self) -> Result<&mut Run, String> {
        match self {
            Self::Play(run) => Ok(run),
            Self::View(..) => Err("模型预览不支持游戏操作。".into()),
            _ => Err(INVALID_INPUT.into()),
        }
    }
    fn snapshot(&self) -> Reply {
        match self {
            Self::Play(run) => world_frame(run.world()),
            Self::View(..) => Err("模型预览不支持游戏操作。".into()),
            Self::Turtle(game) => encode(game.snapshot()),
            Self::Duel(game) => encode(game.snapshot()),
            Self::Badminton(game) => encode(game.snapshot()),
            Self::Physics(game) => encode(game.snapshot()),
            Self::Water(game) => encode(game.snapshot()),
            Self::Duo(game) => encode(game.snapshot()),
        }
    }
}

#[derive(Default)]
pub struct Bridge {
    assistant: Assistant,
    playtests: playtest::Playtests,
    binary: Vec<u8>,
    atlas: Vec<u8>,
    frame: Frame,
    games: BTreeMap<u32, Session>,
    previews: BTreeMap<u32, Preview>,
    starfall: BTreeMap<u32, Starfall>,
    defenses: BTreeMap<u32, Defense>,
    snack_defenses: BTreeMap<u32, SnackDefense>,
    heists: BTreeMap<u32, Heist>,
    villages: BTreeMap<u32, Village>,
    kitchens: BTreeMap<u32, Kitchen>,
    dives: BTreeMap<u32, Dive>,
    runs: BTreeMap<u32, LegRun>,
    cow_runs: BTreeMap<u32, CowRun>,
    dorms: BTreeMap<u32, Dorm>,
    skis: BTreeMap<u32, Ski>,
    chicks: BTreeMap<u32, Chick>,
    flights: BTreeMap<u32, Flight>,
    overtime: BTreeMap<u32, Overtime>,
    capy: BTreeMap<u32, Capy>,
    cloud: BTreeMap<u32, Cloudstride>,
    serial: u32,
}

type Reply = Result<String, String>;

#[derive(Serialize)]
struct EffectFrame<'a> {
    #[serde(flatten)]
    game: Snapshot<'a>,
    #[serde(skip_serializing_if = "Option::is_none")]
    feedback: Option<&'a Feedback>,
}

fn feedback(game: &Game) -> Option<&Feedback> {
    game.feedback().active().then(|| game.feedback())
}

fn world_frame(world: &World) -> Reply {
    let World::Classic(game) = world else {
        return encode(world.snapshot());
    };

    encode(EffectFrame {
        game: game.snapshot(),
        feedback: feedback(game),
    })
}

fn encode(value: impl Serialize) -> Reply {
    serde_json::to_string(&value).map_err(|_| "游戏状态暂时无法读取。".into())
}

fn source_name(source: FieldSource) -> &'static str {
    match source {
        FieldSource::Explicit => "explicit",
        FieldSource::Recommended => "recommended",
    }
}

fn encode_sources(sources: FieldSources) -> serde_json::Value {
    json!({
        "theme": source_name(sources.theme),
        "mode": source_name(sources.mode),
        "time": source_name(sources.time),
        "target": source_name(sources.target),
        "lives": source_name(sources.lives),
        "speed": source_name(sources.speed),
        "item": source_name(sources.item),
    })
}

fn creation_options(mode: Mode) -> serde_json::Value {
    let fields: &[&str] = match mode {
        Mode::Avoid => &["theme", "time", "lives", "speed"],
        Mode::Collect | Mode::Tap => &["theme", "time", "target", "lives", "speed", "item"],
        _ => &[],
    };
    json!({
        "modes": ["collect", "tap", "avoid"],
        "fields": fields,
    })
}

fn analyze(text: &str, old: Option<&GameSpec>, selected: Option<Mode>) -> Reply {
    let (result, report) = weft_rules::analyze_intent(text, old, selected);
    let coverage = json!({
        "covered": report.covered,
        "ignored": report.ignored,
        "unsupported": report.unsupported,
    });
    match result {
        Ok(a) => encode(json!({
            "cfg": a.candidate, "coverage": coverage,
            "sources": encode_sources(a.sources),
            "options": creation_options(a.candidate.mode),
            "validation": { "error": "" }, "error": "",
        })),
        Err(error) => {
            encode(json!({"error":error,"coverage":coverage,"validation":{"error":error}}))
        }
    }
}

impl Bridge {
    /// Independent staging area. Consume a supplied file exactly once.
    pub fn prepare_model(&mut self, len: usize) -> Option<&mut [u8]> {
        self.binary.clear();
        if !(1..=model::MAX_MODEL).contains(&len) {
            return None;
        }
        self.binary.resize(len, 0);
        Some(&mut self.binary)
    }

    /// Decoded RGBA is larger than a GLB. Keep the two upload limits independent.
    pub fn prepare_atlas(&mut self, len: usize) -> Option<&mut [u8]> {
        self.atlas.clear();
        if !(1..=spatial::MAX_ATLAS_BYTES).contains(&len) || !len.is_multiple_of(4) {
            return None;
        }
        self.atlas.resize(len, 0);
        Some(&mut self.atlas)
    }

    pub fn pixels(&self) -> &[u8] {
        self.frame.pixels()
    }

    pub fn selection(&self) -> &[u8] {
        self.frame.selection()
    }

    pub fn call(&mut self, bytes: &[u8]) -> String {
        let result = if bytes.len() > MAX_INPUT {
            Err("输入过长，请缩短描述。".into())
        } else {
            serde_json::from_slice(bytes)
                .map_err(|_| INVALID_INPUT.to_owned())
                .and_then(|req| self.dispatch_input(req, bytes))
        };
        // Only the immediately following request can adopt staged RGBA.
        self.atlas = Vec::new();
        result.unwrap_or_else(|error| json!({ "error": error }).to_string())
    }

    fn dive(&mut self, id: u32) -> Result<&mut Dive, String> {
        self.dives
            .get_mut(&id)
            .ok_or_else(|| GAME_MISSING.to_owned())
    }

    fn game(&mut self, id: u32) -> Result<&mut Session, String> {
        self.games
            .get_mut(&id)
            .ok_or_else(|| GAME_MISSING.to_owned())
    }

    fn insert(&mut self, session: Session) -> Reply {
        self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
        self.games.insert(self.serial, session);
        encode(json!({ "id": self.serial }))
    }

    fn start(&mut self, project: Project, seed: u32) -> Reply {
        self.insert(Session::Play(Box::new(Run::new(project, seed)?)))
    }

    fn handle(&mut self, req: Request) -> Reply {
        match req {
            Request::PreviewEdit {
                context,
                candidate,
                text,
            } => encode(
                self.assistant
                    .preview(*context, candidate.map(|c| *c), text)?,
            ),
            Request::ApplyEdit { id, context } => {
                let cfg = self.assistant.apply(id, *context)?;
                encode(json!({"cfg":cfg, "error":""}))
            }
            Request::CancelEdit { id } => {
                self.assistant.cancel(id);
                encode(json!({"error":""}))
            }
            Request::Playtest { start } => self.start_playtest(start),
            Request::Seal { id } => self.seal(id),
            Request::TakeFeedback { id } => self.take_feedback(id),
            Request::Replay { id } => self.replay(id),
            Request::ReplayStep { id } => self.replay_step(id),
            Request::Decode3d { text, old } => {
                let cfg = weft_rules::spatial::decode(&text, old.as_ref())?;
                spatial::validate(&cfg)?;
                encode(json!({"cfg":cfg,"error":""}))
            }
            Request::Upgrade3d { cfg } => encode(spatial::upgrade(&cfg)?),
            Request::Validate3d { cfg } => {
                spatial::validate(&cfg)?;
                encode(json!({"error":""}))
            }
            Request::New3d { cfg } => self.start(Project::Spatial(cfg), 0),
            Request::Advance3d { id, dt, input } => {
                let World::Spatial(game) = self.game(id)?.play()?.legacy()? else {
                    return Err(INVALID_INPUT.into());
                };
                game.advance(dt, input)?;
                encode(game.snapshot())
            }
            Request::Pause3d { id } => {
                let World::Spatial(game) = self.game(id)?.play()?.legacy()? else {
                    return Err(INVALID_INPUT.into());
                };
                game.pause();
                encode(())
            }
            Request::NewView { cfg } => {
                model::validate_view(&cfg)?;
                self.insert(Session::View(cfg, None))
            }
            Request::LoadModel { id, key } => {
                let bytes = std::mem::take(&mut self.binary);
                let asset = Model::load(&key, &bytes)?;
                match self.game(id)? {
                    Session::Play(run) => run.spatial()?.install(&key, asset)?,
                    Session::View(cfg, slot) if cfg.model == key => *slot = Some(asset),
                    _ => return Err(format!("资源 {} 与此场景不匹配。", key.id)),
                }
                encode(())
            }
            Request::Camera3d { id, action } => {
                self.game(id)?.play()?.spatial()?.adjust_camera(action);
                encode(())
            }
            Request::EditorView { id, width, height } => {
                let Some(Session::Play(run)) = self.games.get(&id) else {
                    return Err(INVALID_INPUT.into());
                };
                let World::Spatial(game) = run.world() else {
                    return Err(INVALID_INPUT.into());
                };
                self.frame.begin_editor(width, height)?;
                game.draw(&mut self.frame)?;
                encode(())
            }
            Request::InstallEffect { id, asset, width } => {
                let rgba = std::mem::take(&mut self.atlas);
                self.game(id)?
                    .play()?
                    .spatial()?
                    .install_effect(asset, width, rgba)?;
                encode(())
            }
            Request::SetReducedMotion { id, reduced } => {
                self.game(id)?
                    .play()?
                    .spatial()?
                    .set_reduced_motion(reduced);
                encode(())
            }
            Request::PreviewEffect {
                id,
                event,
                progress,
                reduced,
                width,
                height,
            } => {
                let Session::Play(run) = self.games.get(&id).ok_or(GAME_MISSING)? else {
                    return Err(INVALID_INPUT.into());
                };
                let World::Spatial(game) = run.world() else {
                    return Err(INVALID_INPUT.into());
                };
                self.frame.begin(width, height)?;
                game.preview_effect(&mut self.frame, event, progress, reduced)?;
                encode(())
            }
            Request::Draw {
                id,
                width,
                height,
                yaw,
            } => {
                if !yaw.is_finite() {
                    return Err("视角无效。".into());
                }
                match self.games.get(&id).ok_or(GAME_MISSING)? {
                    Session::Play(run) => {
                        let World::Spatial(game) = run.world() else {
                            return Err(INVALID_INPUT.into());
                        };
                        self.frame.begin(width, height)?;
                        game.draw(&mut self.frame)?;
                    }
                    Session::View(_, Some(model)) => {
                        self.frame.begin(width, height)?;
                        self.frame.preview(model, yaw);
                    }
                    Session::View(cfg, None) => {
                        return Err(format!("资源 {} 尚未加载。", cfg.model.id));
                    }
                    _ => return Err(INVALID_INPUT.into()),
                }
                encode(())
            }
            Request::Defaults => encode(GameSpec::default()),
            Request::AnalyzeCreation { text, selected } => analyze(&text, None, selected),
            Request::AnalyzeEdit { text, old, forced } => analyze(&text, Some(&old), forced),
            Request::Validate { cfg } => {
                weft_rules::validate(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::ValidateScene { cfg } => {
                scene::validate(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::NewScene { cfg } => self.start(Project::Scene(cfg), 0),
            Request::ValidateDuel { cfg } => {
                weft_rules::validate_duel(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::DecodeDuel { text, old } => {
                let cfg = weft_rules::decode_duel(&text, &old)?;
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::NewDuel { cfg } => {
                weft_rules::validate_duel(&cfg)?;
                self.insert(Session::Duel(Duel::new(cfg)))
            }
            Request::Duel { id, inputs } => {
                let Session::Duel(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                game.step(inputs);
                encode(game.snapshot())
            }
            Request::MentionsPhysics { text } => encode(weft_rules::mentions_physics(&text)),
            Request::DecodePhysics { text, old } => {
                let cfg = match old {
                    Some(old) => weft_rules::decode_physics(&text, &old)?,
                    None => weft_rules::analyze_physics(&text)?,
                };
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::ValidatePhysics { cfg } => {
                cfg.validate()?;
                encode(json!({ "error": "" }))
            }
            Request::NewPhysics { cfg } => self.insert(Session::Physics(PhysicsGame::new(&cfg)?)),
            Request::PhysicsFrame { id, ms, shot } => {
                let Session::Physics(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                encode(game.frame(ms, shot)?)
            }
            Request::PhysicsAim { id, delta } => {
                let Session::Physics(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                encode(game.aim(delta)?)
            }
            Request::ValidateBadminton { cfg } => {
                weft_rules::validate_badminton(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::DecodeBadminton { text, old } => {
                let cfg = weft_rules::decode_badminton(&text, &old)?;
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::NewBadminton { cfg } => {
                weft_rules::validate_badminton(&cfg)?;
                self.insert(Session::Badminton(Badminton::new(cfg)))
            }
            Request::Badminton { id, inputs } => {
                let Session::Badminton(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                encode(game.step(inputs))
            }
            Request::GenerateTerrain { cfg } => {
                encode(weft_engine::terrain::HeightMap::generate(cfg)?)
            }
            Request::ValidateWater { cfg } => {
                cfg.validate()?;
                encode(json!({ "error": "" }))
            }
            Request::NewWater { cfg } => {
                self.insert(Session::Water(Box::new(WaterGame::new(cfg)?)))
            }
            Request::DecodeWater {
                text,
                old,
                forced,
                seed,
            } => {
                let cfg = weft_rules::decode_water_with_seed(&text, old.as_ref(), forced, seed)?;
                encode(cfg.map(|cfg| json!({ "cfg": cfg, "error": "" })))
            }
            Request::ValidateDuo { cfg } => {
                duo::validate(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::NewDuo { cfg } => self.insert(Session::Duo(Box::new(DuoGame::new(cfg)?))),
            Request::StepDuo {
                id,
                dt,
                axes,
                jumps,
            } => {
                let Session::Duo(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                game.step(dt, axes, jumps);
                encode(game.snapshot())
            }
            Request::Classify {
                text,
                kind,
                old,
                forced,
            } => encode(weft_rules::usage::classify(&text, kind, old, forced)),
            Request::SplitPreview { text, target } => {
                let plan = weft_rules::preview::split_preview(&text, target)?;
                encode(json!({
                    "rules": plan.rules, "tone": plan.tone,
                    "keepTime": plan.keep_time, "keepTarget": plan.keep_target
                }))
            }
            Request::Decode { text, old, forced } => {
                let cfg = weft_rules::decode(&text, &old, forced)?;
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::EffectCatalog { cfg } => encode(weft_rules::effect_library::catalog(&cfg)?),
            Request::PlanEffects {
                cfg,
                effects,
                revision,
                request,
            } => encode(weft_rules::effect_library::plan(
                &cfg, &effects, revision, request,
            )?),
            Request::NormalizeEffects { effects, resolve } => {
                if resolve {
                    encode(effects.resolved()?)
                } else {
                    effects.validate()?;
                    encode(effects)
                }
            }
            Request::PreviewEffects {
                effects,
                event,
                reduced_motion,
            } => {
                let preview = Preview::new(effects, event, reduced_motion)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.previews.insert(self.serial, preview);
                encode(json!({"id":self.serial}))
            }
            Request::PreviewFrame { id, dt } => {
                let feedback = self.previews.get_mut(&id).ok_or(GAME_MISSING)?.advance(dt);
                encode(feedback.active().then_some(feedback))
            }
            Request::NewGame {
                portrait,
                cfg,
                seed,
                effects,
                reduced_motion,
            } => {
                weft_rules::validate(&cfg)?;
                let run = Run::with_effects(
                    if portrait {
                        if !matches!(
                            cfg.mode,
                            weft_spec::Mode::Collect
                                | weft_spec::Mode::Avoid
                                | weft_spec::Mode::Tap
                        ) {
                            return Err(INVALID_INPUT.into());
                        }
                        Project::Portrait { portrait: cfg }
                    } else {
                        Project::Classic(cfg)
                    },
                    seed,
                    effects.unwrap_or_default(),
                    reduced_motion,
                )?;
                self.insert(Session::Play(Box::new(run)))
            }
            Request::Settle { id, dt } => self.settle(id, dt),
            Request::Input { id, event } => {
                self.game(id)?.play()?.input(event)?;
                encode(())
            }
            Request::NewCapy { level } => {
                let game = Capy::new(level).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.capy.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::CapyAim { x, y } => encode(aim(x, y)),
            Request::NewCloud {
                level,
                ordeal,
                seed,
            } => {
                let game = Cloudstride::new(level, ordeal, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.cloud.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::CloudSnapshot { id } => encode(self.cloud.get(&id).ok_or(GAME_MISSING)?),
            Request::CloudStep { id, dt, input } => {
                let game = self.cloud.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input.into());
                encode(game)
            }
            Request::CloudPick { id, perk } => {
                let game = self.cloud.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.choose(perk) {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::CapyLaunch { id, x, y } => {
                let game = self.capy.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.launch(x, y) {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::CapyStep { id, dt, skill } => {
                let game = self.capy.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, skill);
                encode(game)
            }
            Request::CapySnapshot { id } => encode(self.capy.get(&id).ok_or(GAME_MISSING)?),
            Request::NewOvertime { hero, seed } => {
                let game = Overtime::new(hero, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.overtime.insert(self.serial, game);
                encode(json!({ "id": self.serial }))
            }
            Request::OvertimeStep { id, dt, input } => {
                let game = self.overtime.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::OvertimePick { id, perk } => {
                let game = self.overtime.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.pick(perk) {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::OvertimeSnapshot { id } => encode(self.overtime.get(&id).ok_or(GAME_MISSING)?),
            Request::NewStarfall { level } => {
                let game = Starfall::new(level).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.starfall.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::StarfallStep { id, dt, input } => {
                let game = self.starfall.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::StarfallRevive { id } => {
                let game = self.starfall.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.revive() {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::StarfallSnapshot { id } => encode(self.starfall.get(&id).ok_or(GAME_MISSING)?),
            Request::NewDefense { map, seed } => {
                let game = Defense::new(map, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.defenses.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::DefenseSnapshot { id } => encode(self.defenses.get(&id).ok_or(GAME_MISSING)?),
            Request::DefenseStep { id, dt } => {
                let game = self.defenses.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt);
                encode(game)
            }
            Request::DefenseOrder { id, order } => {
                let game = self.defenses.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.order(order) {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::NewSnackDefense { stage, seed } => {
                if stage > 2 {
                    return Err(INVALID_INPUT.into());
                }
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.snack_defenses
                    .insert(self.serial, SnackDefense::new(stage, seed));
                encode(json!({"id":self.serial}))
            }
            Request::Defend { id, dt, input } => {
                let game = self.snack_defenses.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::NewHeist { level } => {
                let game = Heist::new(level).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.heists.insert(self.serial, game);
                encode(json!({ "id": self.serial }))
            }
            Request::Heist { id, ticks, command } => {
                let game = self.heists.get_mut(&id).ok_or(GAME_MISSING)?;
                if let Some(cmd) = command {
                    game.command(cmd);
                }
                game.step(ticks);
                encode(game)
            }
            Request::NewVillage { save } => {
                let village = Village::new(save)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                #[derive(Serialize)]
                struct Open<'a> {
                    id: u32,
                    state: &'a Village,
                }
                let answer = encode(Open {
                    id: self.serial,
                    state: &village,
                })?;
                self.villages.insert(self.serial, village);
                Ok(answer)
            }
            Request::Village { id, action } => {
                let village = self.villages.get_mut(&id).ok_or(GAME_MISSING)?;
                village.apply(action)?;
                encode(village)
            }
            Request::NewKitchen { level } => {
                let game = Kitchen::new(level).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.kitchens.insert(self.serial, game);
                encode(json!({ "id": self.serial }))
            }
            Request::KitchenStep { id, dt, input } => {
                let game = self.kitchens.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::NewDive { seed, profile } => {
                if !profile.valid() {
                    return Err(INVALID_INPUT.into());
                }
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.dives.insert(self.serial, Dive::new(seed, profile));
                encode(json!({"id":self.serial,"prices":PRICES,"costs":weft_engine::dive::COSTS}))
            }
            Request::Swim {
                id,
                steps,
                controls,
            } => {
                let d = self.dive(id)?;
                d.advance(steps, controls);
                encode(d)
            }
            Request::Serve { id } => {
                let d = self.dive(id)?;
                d.serve();
                encode(d)
            }
            Request::Buy { id, index } => {
                let d = self.dive(id)?;
                if d.phase == Phase::Dock {
                    d.profile.buy(index);
                }
                encode(d)
            }
            Request::NewTurtle { seed } => self.insert(Session::Turtle(Box::new(Race::new(seed)))),
            Request::TurtleStep { id, dt, action } => {
                let Session::Turtle(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                game.advance(dt, action);
                encode(game.snapshot())
            }
            Request::NewRun { bird, seed } => {
                let game = LegRun::new(bird, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.runs.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::RunStep { id, dt, input } => {
                let game = self.runs.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::RunSnapshot { id } => encode(self.runs.get(&id).ok_or(GAME_MISSING)?),
            Request::NewCowRun { seed } => {
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.cow_runs.insert(self.serial, CowRun::new(seed));
                encode(json!({"id": self.serial}))
            }
            Request::CowRunStep { id, dt, input } => {
                let run = self.cow_runs.get_mut(&id).ok_or(GAME_MISSING)?;
                run.step(dt, input);
                encode(run)
            }
            Request::CowRunSnapshot { id } => encode(self.cow_runs.get(&id).ok_or(GAME_MISSING)?),
            Request::NewDorm { stage, seed } => {
                let dorm = Dorm::new(stage, seed)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.dorms.insert(self.serial, dorm);
                encode(json!({"id":self.serial}))
            }
            Request::DormStep { id, ticks } => {
                let dorm = self.dorms.get_mut(&id).ok_or(GAME_MISSING)?;
                dorm.advance(ticks);
                encode(dorm)
            }
            Request::DormAction { id, action } => {
                let dorm = self.dorms.get_mut(&id).ok_or(GAME_MISSING)?;
                dorm.act(action)?;
                encode(dorm)
            }
            Request::NewSki { level } => {
                let game = Ski::new(level).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                let response = encode(json!({"id": self.serial, "course": game.course}));
                self.skis.insert(self.serial, game);
                response
            }
            Request::SkiStep { id, dt, input } => {
                let game = self.skis.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::SkiSnapshot { id } => encode(self.skis.get(&id).ok_or(GAME_MISSING)?),
            Request::NewChick { hull, seed } => {
                let game = Chick::new(hull, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.chicks.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::ChickStep { id, dt, input } => {
                let game = self.chicks.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::ChickSnapshot { id } => encode(self.chicks.get(&id).ok_or(GAME_MISSING)?),
            Request::ChickRevive { id } => {
                let game = self.chicks.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.revive() {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::NewFlight { players, seed } => {
                let flight = Flight::new(players, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.flights.insert(self.serial, flight);
                encode(json!({ "id": self.serial }))
            }
            Request::FlightStep { id, dt, controls } => {
                let flight = self.flights.get_mut(&id).ok_or(GAME_MISSING)?;
                if !flight.step(dt, &controls) {
                    return Err(INVALID_INPUT.into());
                }
                encode(flight)
            }
            Request::FlightSnapshot { id } => encode(self.flights.get(&id).ok_or(GAME_MISSING)?),
            Request::Snapshot { id } => self.game(id)?.snapshot(),
            Request::Frame { id, ms } => encode(self.game(id)?.play()?.frame(ms)?),
            Request::Pause { id } => {
                match self.game(id)? {
                    Session::Physics(game) => game.pause(),
                    game => game.play()?.pause(),
                }
                encode(())
            }
            Request::Resume { id } => {
                match self.game(id)? {
                    Session::Physics(game) => game.resume(),
                    game => game.play()?.resume(),
                }
                encode(())
            }
            Request::TimedReplay { id } => encode(self.game(id)?.play()?.replay()?),
            Request::VerifyReplay { id } => encode(self.game(id)?.play()?.verify()?),
            Request::Step {
                id,
                dt,
                dx,
                dy,
                touch,
                pad,
            } => {
                let session = self.game(id)?;
                if let Session::Water(g) = session {
                    g.step(dt);
                    return encode(g.snapshot());
                }
                let game = session.play()?.legacy()?;
                match game {
                    World::Classic(g) => {
                        g.step_with_pad(dt, dx, dy, touch.map(|p| (p.x, p.y)), pad)
                    }
                    World::Scene(g) => g.step(dt),
                    _ => return Err(INVALID_INPUT.into()),
                }
                world_frame(game)
            }
            Request::BubbleStep {
                id,
                dt,
                first,
                second,
            } => {
                let World::Classic(game) = self.game(id)?.play()?.legacy()? else {
                    return Err(INVALID_INPUT.into());
                };
                if game.snapshot().arena.is_none()
                    || first.dir > 4
                    || second.is_some_and(|p| p.dir > 4)
                {
                    return Err(INVALID_INPUT.into());
                }
                game.step_bubble(dt, first, second);
                encode(game.snapshot())
            }
            Request::PlatformStep {
                id,
                dt,
                dx,
                jump,
                dx2,
                jump2,
            } => {
                let World::Classic(game) = self.game(id)?.play()?.legacy()? else {
                    return Err(INVALID_INPUT.into());
                };
                if game.snapshot().stage.is_none() {
                    return Err(INVALID_INPUT.into());
                }
                game.step_platform(dt, dx, jump, dx2, jump2);
                encode(game.snapshot())
            }
            Request::Cast { id } => {
                let World::Classic(game) = self.game(id)?.play()?.legacy()? else {
                    return Err(INVALID_INPUT.into());
                };
                if !matches!(
                    game.snapshot().arcade,
                    Some(weft_engine::Arcade::Salvage(_))
                ) {
                    return Err(INVALID_INPUT.into());
                }
                // A cast uses the current sweep angle, independent of pointer position.
                game.tap(0., 0.);
                encode(game.snapshot())
            }
            Request::Tap { id, x, y } => {
                let session = self.game(id)?;
                if let Session::Water(g) = session {
                    g.dig(x, y, x, y);
                    return encode(g.snapshot());
                }
                let game = session.play()?.legacy()?;
                match game {
                    World::Classic(g) => g.tap(x, y),
                    World::Scene(g) => g.tap(x, y),
                    _ => return Err(INVALID_INPUT.into()),
                }
                world_frame(game)
            }
            Request::Dig { id, from, to } => {
                let Session::Water(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                game.dig(from.x, from.y, to.x, to.y);
                encode(game.snapshot())
            }
            Request::NextLevel { id } => {
                let Session::Water(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                game.next_level();
                encode(game.snapshot())
            }
            Request::Free { id } => {
                self.playtests.free(id);
                self.games.remove(&id);
                self.previews.remove(&id);
                self.dives.remove(&id);
                self.kitchens.remove(&id);
                self.villages.remove(&id);
                self.heists.remove(&id);
                self.snack_defenses.remove(&id);
                self.defenses.remove(&id);
                self.starfall.remove(&id);
                self.runs.remove(&id);
                self.cow_runs.remove(&id);
                self.dorms.remove(&id);
                self.skis.remove(&id);
                self.chicks.remove(&id);
                self.flights.remove(&id);
                self.overtime.remove(&id);
                self.capy.remove(&id);
                self.cloud.remove(&id);
                if self.games.is_empty() {
                    self.frame = Frame::default();
                    self.binary = Vec::new();
                }
                encode(())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn run(bridge: &mut Bridge, value: Value) -> Value {
        serde_json::from_str(&bridge.call(value.to_string().as_bytes())).unwrap()
    }

    #[test]
    fn atlas_staging_is_separate_bounded_and_consumed_once() {
        let b = &mut Bridge::default();
        assert!(b.prepare_model(model::MAX_MODEL + 1).is_none());
        assert!(b.prepare_atlas(0).is_none());
        assert!(b.prepare_atlas(spatial::MAX_ATLAS_BYTES).is_some());
        assert!(b.prepare_atlas(spatial::MAX_ATLAS_BYTES + 1).is_none());
        assert_eq!(MAX_INPUT, 16 * 1024);
        let cfg = weft_rules::spatial::preset(false);
        let id = run(b, json!({"op":"new3d","cfg":cfg}))["id"].clone();
        assert!(id.is_number());
        let install = json!({"op":"installEffect","id":id,"width":288,
            "asset":cfg.fx3d.unwrap().interact.unwrap().asset});
        b.prepare_model(4).unwrap().copy_from_slice(b"glTF");
        b.prepare_atlas(288 * 48 * 4).unwrap().fill(255);
        assert!(run(b, install.clone()).is_null());
        assert_eq!(b.binary, b"glTF");
        assert!(run(b, install.clone())["error"].is_string());
        b.prepare_atlas(288 * 48 * 4).unwrap();
        let mut wrong = install.clone();
        wrong["id"] = json!(0);
        assert_eq!(run(b, wrong)["error"], GAME_MISSING);
        assert!(run(b, install)["error"].is_string());
    }

    #[test]
    fn turtle_controls_are_scoped_to_the_race() {
        let b = &mut Bridge::default();
        let id = run(b, json!({"op":"newTurtle","seed":9}))["id"].clone();
        let step = |action| json!({"op":"turtleStep","id":id,"action":action,"dt":0.05});
        assert_eq!(run(b, step("start"))["phase"], "run");
        assert_eq!(run(b, step("jump"))["jumps"], 1);
        assert_eq!(run(b, step("win"))["error"], INVALID_INPUT);
        let stopped = run(b, step("pause"));
        assert_eq!(run(b, step("dash")), stopped);
        assert!(run(b, json!({"op":"free","id":id})).is_null());
        assert_eq!(run(b, step("start"))["error"], GAME_MISSING);
    }

    #[test]
    fn dive_rejects_bad_saves_and_releases_handle() {
        let b = &mut Bridge::default();
        let invalid = run(
            b,
            json!({"op":"newDive","seed":9,"profile":{"gear":[4,0,0]}}),
        );
        assert_eq!(invalid["error"], INVALID_INPUT);
        let id = run(b, json!({"op":"newDive","seed":9,"profile":{}}))["id"].clone();
        let swim = json!({"op":"swim","id":id,"steps":6,"controls":{"dy":1}});
        assert_eq!(run(b, swim.clone())["tick"], 6);
        run(b, json!({"op":"free","id":id}));
        assert_eq!(run(b, swim)["error"], GAME_MISSING);
        assert!(b.dives.is_empty());
    }

    #[test]
    fn independent_snack_defenses() {
        let b = &mut Bridge::default();
        let create = |stage| json!({"op":"newSnackDefense","stage":stage,"seed":88});
        assert!(run(b, create(3))["error"].is_string());
        let first = run(b, create(0))["id"].clone();
        let second = run(b, create(1))["id"].clone();
        let turn = |id| json!({"op":"defend","id":id,"dt":0.01,"input":{"action":0,"dy":-1}});
        assert_eq!(
            run(b, turn(first.clone()))["shots"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        for _ in 0..2 {
            assert!(run(b, json!({"op":"free","id":first})).is_null());
        }
        assert!(run(b, turn(first))["error"].is_string());
        assert_eq!(run(b, turn(second))["stage"], 1);
        assert_eq!(b.snack_defenses.len(), 1);
    }

    #[test]
    fn cloud_handles_validate_actions_and_release_independently() {
        let b = &mut Bridge::default();
        let start = json!({"op":"newCloud","level":1,"ordeal":false,"seed":42});
        let id = run(b, start.clone())["id"].clone();
        let other = run(b, start)["id"].clone();
        let moved = run(b, json!({"op":"cloudStep","id":id,"dt":0.05,"input":2}));
        assert_eq!(moved["ticks"], 3);
        assert_eq!(
            run(b, json!({"op":"cloudPick","id":id,"perk":0}))["error"],
            INVALID_INPUT
        );
        assert_eq!(
            run(b, json!({"op":"cloudStep","id":id,"dt":0.1,"input":300}))["error"],
            INVALID_INPUT
        );
        run(b, json!({"op":"free","id":id}));
        assert_eq!(
            run(b, json!({"op":"cloudSnapshot","id":id}))["error"],
            GAME_MISSING
        );
        assert_eq!(run(b, json!({"op":"cloudSnapshot","id":other}))["ticks"], 0);
    }

    #[test]
    fn separate_handles_and_repeated_free() {
        let b = &mut Bridge::default();
        let cfg = run(b, json!({"op":"defaults"}));
        let spec = run(
            b,
            json!({"op":"decode","text":"森林里点击一只萤火虫","old":cfg}),
        );
        assert_eq!(spec["error"], "");
        let req = json!({"op":"newGame","cfg":spec["cfg"],"seed":77});
        let first = run(b, req.clone())["id"].clone();
        let second = run(b, req)["id"].clone();
        assert_ne!(first, second);
        let tap = run(b, json!({"op":"tap","id":first,"x":290,"y":280}));
        assert_eq!(tap["outcome"], "won");
        let state = run(b, json!({"op":"snapshot","id":second}));
        assert_eq!(state["count"], 0);
        assert_eq!(state["outcome"], "running");
        for _ in 0..2 {
            assert!(run(b, json!({"op":"free","id":first})).is_null());
        }
        let stale = run(b, json!({"op":"snapshot","id":first}));
        assert_eq!(stale["error"], GAME_MISSING);
        assert_eq!(b.games.len(), 1);
    }

    #[test]
    fn platform_input_is_atomic_and_does_not_advance_old_sessions() {
        let b = &mut Bridge::default();
        let old = run(
            b,
            json!({"op":"newGame","cfg":GameSpec::default(),"seed":5}),
        );
        let mut input = json!({
            "op":"platformStep","id":old["id"],"dt":0.04,
            "dx":1,"jump":true,"dx2":-1,"jump2":true
        });
        assert_eq!(run(b, input.clone())["error"], INVALID_INPUT);
        let classic = run(b, json!({"op":"snapshot","id":old["id"]}));
        assert!(classic.get("stage").is_none());
        assert_eq!(classic["time"], 0.);

        let cfg = GameSpec {
            mode: Mode::Duo,
            target: 3,
            ..GameSpec::default()
        };
        let duo = run(b, json!({"op":"newGame","cfg":cfg,"seed":1}));
        input["id"] = duo["id"].clone();
        let mut invalid = input.clone();
        invalid["jump2"] = json!(1);
        assert_eq!(run(b, invalid)["error"], INVALID_INPUT);
        let frame = run(b, input.clone());
        assert_eq!(frame["time"], 0.04);
        let players = &frame["stage"]["actors"];
        assert_eq!(players.as_array().unwrap().len(), 2);
        for actor in players.as_array().unwrap() {
            assert!(actor["vy"].as_f64().unwrap() < 0.);
        }
        run(b, json!({"op":"free","id":duo["id"]}));
        assert_eq!(run(b, input)["error"], GAME_MISSING);
    }

    #[test]
    fn duo_checks_both_inputs_and_shares_snapshot_and_free() {
        let b = &mut Bridge::default();
        let mut cfg = json!({
            "version":3,"mode":"duo","theme":"wood","time":120,"lives":5,"level":1
        });
        assert_eq!(run(b, json!({"op":"validateDuo","cfg":cfg}))["error"], "");
        let id = run(b, json!({"op":"newDuo","cfg":cfg}))["id"].clone();
        let snapshot = json!({"op":"snapshot","id":id});
        let start = run(b, snapshot.clone());
        assert_eq!(start["target"], 4);
        let step = json!({"op":"stepDuo","id":id,"dt":0.02,"axes":[1,-1],"jumps":[true,false]});
        let moved = run(b, step.clone());
        let players = &moved["players"];
        assert_eq!(players[0]["x"], 62.4);
        assert_eq!(players[1]["x"], 897.6);
        assert_eq!(players[0]["grounded"], false);
        assert_eq!(players[1]["grounded"], true);
        for req in [
            json!({"op":"tap","id":id,"x":50,"y":50}),
            json!({"op":"step","id":id,"dt":0.02,"dx":1,"dy":0}),
            json!({"op":"stepDuo","id":id,"dt":0.02,"axes":[1],"jumps":[false,false]}),
        ] {
            assert!(run(b, req)["error"].is_string());
        }
        assert_eq!(run(b, snapshot), moved);
        assert!(run(b, json!({"op":"free","id":id})).is_null());
        assert_eq!(run(b, step)["error"], GAME_MISSING);
        cfg["level"] = json!(3);
        for op in ["validateDuo", "newDuo"] {
            assert!(run(b, json!({"op":op,"cfg":cfg}))["error"].is_string());
        }
    }

    #[test]
    fn mode_specific_state_and_inputs_stay_isolated() {
        let b = &mut Bridge::default();
        for (mode, expected) in [
            ("collect", None),
            ("avoid", None),
            ("tap", None),
            ("jump", Some("stage")),
            ("traps", Some("stage")),
            ("duo", Some("stage")),
            ("snake", Some("arcade")),
            ("bricks", Some("arcade")),
            ("memory", Some("arcade")),
            ("mole", Some("arcade")),
            ("chop", Some("fish")),
            ("bubble", Some("arena")),
        ] {
            let mut cfg = json!(GameSpec::default());
            cfg["mode"] = json!(mode);
            cfg["target"] = json!(2);
            let session = run(b, json!({"op":"newGame","cfg":cfg,"seed":17}));
            let id = session["id"].as_u64().expect(mode);
            let snapshot = json!({"op":"snapshot","id":id});
            let initial = run(b, snapshot.clone());
            for key in ["stage", "arcade", "fish", "arena"] {
                assert_eq!(initial.get(key).is_some(), expected == Some(key), "{mode}");
            }
            if expected != Some("stage") {
                let request = json!({"op":"platformStep","id":id,"dt":0.04,
                    "dx":1,"jump":true,"dx2":-1,"jump2":true});
                assert_eq!(run(b, request)["error"], INVALID_INPUT, "{mode}");
            }
            if expected != Some("arena") {
                let request = json!({"op":"bubbleStep","id":id,"dt":0.04,
                    "first":{"dir":1,"drop":true},"second":{"dir":3,"drop":true}});
                assert_eq!(run(b, request)["error"], INVALID_INPUT, "{mode}");
            }
            assert_eq!(run(b, snapshot), initial, "{mode}");
            assert!(run(b, json!({"op":"free","id":id})).is_null());
        }
        assert!(b.games.is_empty());
    }

    #[test]
    fn cast_only_controls_the_live_harbour() {
        let b = &mut Bridge::default();
        let mut cfg = GameSpec::default();
        let other = run(b, json!({"op":"newGame","cfg":cfg,"seed":0}));
        assert_eq!(
            run(b, json!({"op":"cast","id":other["id"]}))["error"],
            INVALID_INPUT
        );
        cfg.mode = Mode::Salvage;
        let id = run(b, json!({"op":"newGame","cfg":cfg,"seed":0}))["id"].clone();
        let cast = json!({"op":"cast","id":id});
        let frame = run(b, cast.clone());
        assert_eq!(frame["arcade"]["phase"], "extend");
        assert_eq!(frame["arcade"]["cast"]["id"], 1);
        assert_eq!(frame, run(b, cast.clone()));
        run(b, json!({"op":"free","id":id}));
        assert_eq!(run(b, cast)["error"], GAME_MISSING);
    }

    #[test]
    fn rejects_bad_requests_without_allocating_game() {
        let b = &mut Bridge::default();
        for (key, value) in [
            ("speed", json!(0)),
            ("time", json!(-1)),
            ("lives", json!(1.5)),
            ("theme", json!("unknown")),
            ("extra", json!(true)),
        ] {
            let mut cfg = json!(GameSpec::default());
            cfg[key] = value;
            for req in [
                json!({"op":"validate","cfg":cfg}),
                json!({"op":"newGame","cfg":cfg,"seed":0}),
            ] {
                assert!(!run(b, req)["error"].as_str().unwrap().is_empty());
            }
        }
        assert!(b.call(b"{").contains(INVALID_INPUT));
        assert!(b.call(&vec![0; MAX_INPUT + 1]).contains("过长"));
        assert!(b.games.is_empty());
    }

    #[test]
    fn analyzes_guided_creation_with_sources_options_and_validation() {
        let b = &mut Bridge::default();
        let result = run(
            b,
            json!({"op":"analyzeCreation","text":"森林，限时 30 秒，点击 12 只萤火虫"}),
        );
        assert_eq!(result["error"], "");
        assert_eq!(result["cfg"]["mode"], "tap");
        assert_eq!(result["cfg"]["target"], 12);
        assert_eq!(result["sources"]["theme"], "explicit");
        assert_eq!(result["sources"]["mode"], "explicit");
        assert_eq!(result["sources"]["target"], "explicit");
        assert_eq!(result["validation"]["error"], "");
        assert_eq!(result["options"]["modes"].as_array().unwrap().len(), 3);
        assert!(
            result["options"]["fields"]
                .as_array()
                .unwrap()
                .iter()
                .any(|field| field == "target")
        );

        let avoid = run(b, json!({"op":"analyzeCreation","text":"森林，坚持 30 秒"}));
        assert_eq!(avoid["cfg"]["mode"], "avoid");
        assert!(
            !avoid["options"]["fields"]
                .as_array()
                .unwrap()
                .iter()
                .any(|field| field == "target")
        );
    }

    #[test]
    fn analyzes_creation_rejects_invalid_input_and_keeps_decode_legacy() {
        let b = &mut Bridge::default();
        for request in [
            json!({"op":"analyzeCreation","text":"森林，10 秒，点击 12 只萤火虫"}),
            json!({"op":"analyzeCreation","text":"森林，联网点击萤火虫"}),
            json!({"op":"analyzeCreation","text":"森林，目标 12","selected":"avoid"}),
        ] {
            assert!(!run(b, request)["error"].as_str().unwrap().is_empty());
        }
        let old = run(b, json!({"op":"defaults"}));
        let decoded = run(
            b,
            json!({
                "op":"decode",
                "text":"森林里点击 8 只萤火虫，限时 30 秒",
                "old":old,
                "forced":null
            }),
        );
        assert_eq!(decoded["error"], "");
        assert_eq!(decoded["cfg"]["mode"], "tap");
        assert_eq!(decoded["cfg"]["target"], 8);
    }

    #[test]
    fn dorm_handles_are_independent_and_released() {
        let mut b = Bridge::default();
        let new = json!({"op":"newDorm","stage":0,"seed":3});
        let a = run(&mut b, new.clone())["id"].clone();
        let c = run(&mut b, new)["id"].clone();
        let cost = run(
            &mut b,
            json!({"op":"dormAction","id":a,"action":{"kind":"bed"}}),
        );
        assert_eq!(cost["gold"], 50);
        let step = |id| json!({"op":"dormStep","id":id,"ticks":5});
        assert_eq!(run(&mut b, step(c))["gold"], 105);
        assert_eq!(run(&mut b, step(a.clone()))["income"], 9);
        assert!(run(&mut b, json!({"op":"free","id":a})).is_null());
        assert_eq!(run(&mut b, step(a))["error"], GAME_MISSING);
    }
}
