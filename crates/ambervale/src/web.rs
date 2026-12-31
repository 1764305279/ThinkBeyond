use crate::*;
use serde_json::json;
use std::cell::RefCell;
struct Client {
    g: Game,
    v: View,
    out: Vec<u8>,
    input: Vec<u8>,
}
thread_local! {static WEB:RefCell<Client>=RefCell::new(Client{g:Game::new(),v:View::new(),out:vec![],input:vec![]});}
#[unsafe(no_mangle)]
pub fn step(x: f32, y: f32, attack: i32) {
    WEB.with_borrow_mut(|s| s.g.tick(P(x, y), attack != 0))
}
#[unsafe(no_mangle)]
pub fn act(n: i32, x: f32, y: f32) {
    WEB.with_borrow_mut(|s| {
        let g = &mut s.g;
        g.fx.started = true;
        match n {
            101 => g.interact(),
            102 => g.attack(),
            103 => g.use_tool(),
            104 => g.dodge(P(x, y)),
            105 => g.click(s.v.cam.offset(x, y)),
            106 => s.g = Game::new(),
            _ => g.command(n),
        }
    })
}
#[unsafe(no_mangle)]
pub fn pixels(w: i32, h: i32) -> *const u32 {
    WEB.with_borrow_mut(|s| match w {
        -1 => s.v.icons.v.as_ptr(),
        -2 => s.v.map.v.as_ptr(),
        _ => {
            s.v.draw(&s.g, w.clamp(1, 620), h.clamp(1, 480));
            s.v.scene.v.as_ptr()
        }
    })
}
#[unsafe(no_mangle)]
pub fn info(save: i32) -> *const u8 {
    WEB.with_borrow_mut(|s|{
        let g=&mut s.g;
        if save==1{s.out=serde_json::to_vec(g).unwrap();}
        else{
            let hint=if g.fx.fishing>0{if g.fx.fishing>61{"等鱼上钩"}else{"立刻收竿"}.into()}else{g.nearby().map_or(String::new(),|a|g.hint(a))};
            let (title,goal,_,details)=g.objective();
            let (item,amount,price)=g.order();
            let min=(420+g.time/5)%1440;
            let mut data=json!({
                "hp":g.hp,"max":g.max_hp(),"energy":g.energy,"xp":g.xp,"next":g.need(),"level":g.level,"damage":g.damage(),
                "day":g.day,"time":format!("{:02}:{:02}",min/60,min%60),"gold":g.gold,"weather":if g.rain(){"雨"}else if g.night(){"夜"}else{"晴"},
                "zone":PLACE[g.p.zone()],"quest":title,"stage":g.quests,"goal":goal,"tool":g.tool,"seed":g.seed,
                "hint":hint,"bag":g.bag,"text":if g.fx.toast>0{&g.fx.text}else{""},"menu":g.fx.menu,"sfx":g.fx.sound,
                "nav":g.fx.route.len(),"pos":g.p,"floats":g.fx.floats,"peace":g.peaceful,"started":g.fx.started,
                "boss":g.mobs.iter().find(|m|m.ty==3&&m.alive()&&m.p.d(g.p)<170.).map(|m|(m.hp,m.max)),
            });
            if save==2||g.fx.menu!=0{
                data["more"]=json!({"tools":TOOLS,"names":BAG,"places":PLACE,"dest":DEST,"details":details,
                    "order":[BAG[item],amount,price,g.sold],"sword":g.sword,"coat":g.coat,"kills":g.kills,
                    "fish":g.fish,"orders":g.orders,"harvest":g.harvest,"plots":g.plots.len(),"seeds":NAMES})
            }
            s.out=serde_json::to_vec(&data).unwrap();
            g.fx.sound=0;
        }
        s.out.as_ptr()
    })
}
#[unsafe(no_mangle)]
pub fn length() -> usize {
    WEB.with_borrow(|s| s.out.len())
}
#[unsafe(no_mangle)]
pub fn reserve(n: usize) -> *mut u8 {
    WEB.with_borrow_mut(|s| {
        s.input.resize(n.min(1_000_000), 0);
        s.input.as_mut_ptr()
    })
}
#[unsafe(no_mangle)]
pub fn restore() -> i32 {
    WEB.with_borrow_mut(|s| {
        if let Ok(g) = serde_json::from_slice::<Game>(&s.input)
            && g.ok()
            && g.p.0.abs() <= LIMIT.0
            && g.p.1.abs() <= LIMIT.1
        {
            s.g = g;
            return 1;
        }
        0
    })
}
