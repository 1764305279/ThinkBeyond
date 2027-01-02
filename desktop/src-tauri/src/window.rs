//! One Win32 window per session. The worker owns its window, message queue and
//! drawing resources. No state pointers cross the Win32 callback boundary.
use crate::player::{self, Player, Session};
use crate::project::Revision;
use std::{cell::Cell, mem::size_of, ptr::null_mut, sync::OnceLock, time::Instant};
use weft_engine::Outcome;
use weft_spec::{EntityKind, Item, Mode, Theme};
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM},
    Graphics::Gdi::*,
    System::LibraryLoader::GetModuleHandleW,
    UI::{Input::KeyboardAndMouse::*, WindowsAndMessaging::*},
};

const W: i32 = 960;
const H: i32 = 540;
const CLOSE: u32 = WM_APP + 10;
const DARK: u32 = 0x352318;
const MINT: u32 = 0xabe875;
const WHITE: u32 = 0xfffaf2;

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

thread_local! {static LOST:Cell<bool>=const {Cell::new(false)};}

unsafe extern "system" fn proc(hwnd: HWND, msg: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    // SAFETY: only use the window and message supplied by the OS, synchronously.
    unsafe {
        match msg {
            WM_CLOSE => {
                PostMessageW(hwnd, CLOSE, 0, 0);
                0
            }
            WM_KILLFOCUS | WM_ENTERSIZEMOVE | WM_ENTERMENULOOP => {
                LOST.set(true);
                DefWindowProcW(hwnd, msg, w, l)
            }
            WM_ERASEBKGND => 1,
            _ => DefWindowProcW(hwnd, msg, w, l),
        }
    }
}

struct Window(HWND);
impl Drop for Window {
    fn drop(&mut self) {
        // SAFETY: created and dropped on this message thread.
        unsafe {
            KillTimer(self.0, 1);
            DestroyWindow(self.0);
        }
    }
}

impl Window {
    fn create(title: &str) -> Result<Self, String> {
        static CLASS: OnceLock<u16> = OnceLock::new();
        let name = wide("ThinkBeyond.NativePlayer");
        let caption = wide(&format!("{title}   ·   思无界 ThinkBeyond"));
        // SAFETY: strings live through the calls. The registered callback is static.
        unsafe {
            let module = GetModuleHandleW(null_mut());
            let class = *CLASS.get_or_init(|| {
                RegisterClassW(&WNDCLASSW {
                    lpfnWndProc: Some(proc),
                    hInstance: module,
                    lpszClassName: name.as_ptr(),
                    hCursor: LoadCursorW(null_mut(), IDC_ARROW),
                    ..Default::default()
                })
            });
            if class == 0 {
                return Err("无法注册原生游戏窗口。".into());
            }
            let width = (GetSystemMetrics(SM_CXSCREEN) - 80).clamp(720, 1280);
            let height = (width * 9 / 16 + 40)
                .min(GetSystemMetrics(SM_CYSCREEN) - 72)
                .max(400);
            let hwnd = CreateWindowExW(
                0,
                name.as_ptr(),
                caption.as_ptr(),
                WS_OVERLAPPEDWINDOW,
                (GetSystemMetrics(SM_CXSCREEN) - width) / 2,
                (GetSystemMetrics(SM_CYSCREEN) - height) / 2,
                width,
                height,
                null_mut(),
                null_mut(),
                module,
                null_mut(),
            );
            if hwnd.is_null() {
                return Err("无法创建游戏窗口。".into());
            }
            let window = Window(hwnd);
            if SetTimer(hwnd, 1, 16, None) == 0 {
                return Err("无法启动游戏时钟。".into());
            }
            Ok(window)
        }
    }
    fn view(&self) -> RECT {
        let mut bounds = RECT::default();
        // SAFETY: valid client bounds for this live window.
        unsafe {
            GetClientRect(self.0, &mut bounds);
        }
        viewport(bounds.right, bounds.bottom)
    }
}

fn viewport(w: i32, h: i32) -> RECT {
    let width = w.min(h * 16 / 9);
    let height = width * 9 / 16;
    let (left, top) = ((w - width) / 2, (h - height) / 2);
    RECT {
        left,
        top,
        right: left + width,
        bottom: top + height,
    }
}
fn point(v: RECT, l: LPARAM) -> Option<(f64, f64)> {
    let x = l as i16 as i32 - v.left;
    let y = (l >> 16) as i16 as i32 - v.top;
    let (w, h) = (v.right - v.left, v.bottom - v.top);
    if !(0..w).contains(&x) || !(0..h).contains(&y) {
        return None;
    }
    Some(((x * W) as f64 / w as f64, (y * H) as f64 / h as f64))
}

struct Surface {
    dc: HDC,
    bitmap: HBITMAP,
    old: HGDIOBJ,
    font: HFONT,
    large: HFONT,
    pixels: Vec<u8>,
}
impl Drop for Surface {
    fn drop(&mut self) {
        // SAFETY: reselect the borrowed bitmap before releasing our GDI objects.
        unsafe {
            SelectObject(self.dc, self.old);
            DeleteObject(self.bitmap);
            DeleteObject(self.font);
            DeleteObject(self.large);
            DeleteDC(self.dc);
        }
    }
}

impl Surface {
    fn new(window: &Window) -> Result<Self, String> {
        // SAFETY: the memory DC and its selected bitmap live together until Drop.
        unsafe {
            let screen = GetDC(window.0);
            if screen.is_null() {
                return Err("无法访问显示设备。".into());
            }
            let dc = CreateCompatibleDC(screen);
            let bitmap = CreateCompatibleBitmap(screen, W, H);
            ReleaseDC(window.0, screen);
            let font = |size| {
                CreateFontW(
                    size,
                    0,
                    0,
                    0,
                    600,
                    0,
                    0,
                    0,
                    1,
                    0,
                    0,
                    5,
                    0,
                    wide("Microsoft YaHei UI").as_ptr(),
                )
            };
            let surface = Self {
                dc,
                bitmap,
                old: SelectObject(dc, bitmap),
                font: font(-18),
                large: font(-34),
                pixels: vec![0; (W * H * 4) as usize],
            };
            if dc.is_null()
                || bitmap.is_null()
                || surface.old.is_null()
                || surface.font.is_null()
                || surface.large.is_null()
            {
                return Err("无法创建游戏画面。".into());
            }
            SetBkMode(dc, TRANSPARENT as i32);
            Ok(surface)
        }
    }

    fn label(&self, x: i32, y: i32, w: i32, h: i32, text: &str, color: u32) {
        let mut rect = RECT {
            left: x,
            top: y,
            right: x + w,
            bottom: y + h,
        };
        let chars = wide(text);
        // SAFETY: all objects are selected temporarily. No brush remains selected at deletion.
        unsafe {
            let brush = CreateSolidBrush(DARK);
            let prev = SelectObject(self.dc, brush);
            let pen = SelectObject(self.dc, GetStockObject(NULL_PEN));
            RoundRect(self.dc, x, y, x + w, y + h, 22, 22);
            SelectObject(self.dc, prev);
            SelectObject(self.dc, pen);
            DeleteObject(brush);
            let font = SelectObject(self.dc, if h > 60 { self.large } else { self.font });
            SetTextColor(self.dc, color);
            DrawTextW(
                self.dc,
                chars.as_ptr(),
                -1,
                &mut rect,
                DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX,
            );
            SelectObject(self.dc, font);
        }
    }

    fn sprite(&mut self, name: &str, x: f64, y: f64, scale: i32) {
        let (w, h, colors) = player::sprite(name);
        let left = x.round() as i32 - w as i32 * scale / 2;
        let top = y.round() as i32 - h as i32 * scale / 2;
        for (i, color) in colors.iter().enumerate() {
            if *color == 0 {
                continue;
            }
            let px = left + (i % w) as i32 * scale;
            let py = top + (i / w) as i32 * scale;
            for row in py.max(0)..(py + scale).min(H) {
                for col in px.max(0)..(px + scale).min(W) {
                    let offset = ((row * W + col) * 4) as usize;
                    self.pixels[offset..offset + 4].copy_from_slice(&color.to_le_bytes());
                }
            }
        }
    }

    fn draw(&mut self, p: &mut Player) -> Result<(), String> {
        p.background(&mut self.pixels)?;
        if let (Revision::Legacy(c), Session::Classic(g)) = (&p.cfg, &p.session) {
            let s = g.snapshot();
            if c.mode != Mode::Tap && (s.inv <= 0. || (s.inv * 12.) as i32 % 2 == 0) {
                self.sprite(
                    if c.theme == Theme::Sea {
                        "sub"
                    } else {
                        "plane"
                    },
                    s.player.x,
                    s.player.y,
                    4,
                );
            }
            for o in s.objects {
                let item = match c.item {
                    Item::Star => "star",
                    Item::Light => "light",
                    Item::Gem => "gem",
                    Item::Mail => "mail",
                    Item::Bullseye => unreachable!("unsupported native mode"),
                };
                self.sprite(
                    if o.bad { "trap" } else { item },
                    o.x,
                    o.y,
                    if c.mode == Mode::Tap { 5 } else { 3 },
                );
            }
        }
        let info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: W,
                biHeight: -H,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                ..Default::default()
            },
            ..Default::default()
        };
        // SAFETY: the top-down RGB bitmap has exactly W * H * 4 initialized bytes.
        let lines = unsafe {
            SetDIBitsToDevice(
                self.dc,
                0,
                0,
                W as u32,
                H as u32,
                0,
                0,
                0,
                H as u32,
                self.pixels.as_ptr().cast(),
                &info,
                DIB_RGB_COLORS,
            )
        };
        if lines == 0 {
            return Err("游戏画面传输失败。".into());
        }
        if let (Revision::Scene(c), Session::Scene(g)) = (&p.cfg, &p.session) {
            for (e, state) in c.entities.iter().zip(g.snapshot().entities) {
                if !state.visible {
                    continue;
                }
                let title = match e.kind {
                    EntityKind::Key => "钥匙",
                    EntityKind::Door => "大门",
                    EntityKind::Beacon => "灯塔",
                    EntityKind::Boat => "救援船",
                    EntityKind::Star => "星星",
                    EntityKind::Gem => "宝石",
                };
                let text = if state.active {
                    format!("✓ {title}")
                } else if !state.enabled {
                    format!("锁定{title}")
                } else {
                    title.into()
                };
                self.label(
                    e.x - 42,
                    e.y - 24,
                    84,
                    48,
                    &text,
                    if state.enabled { MINT } else { WHITE },
                );
            }
        }
        let s = p.status();
        let progress = if s.target > 0 {
            format!("目标   {} / {}", s.count, s.target)
        } else {
            "躲开尖刺".into()
        };
        self.label(14, 12, 142, 38, &progress, MINT);
        if let Some(hp) = s.hp {
            self.label(164, 12, 100, 38, &format!("生命  {hp}"), WHITE)
        }
        self.label(822, 12, 124, 38, &format!("剩余  {} 秒", s.seconds), WHITE);
        let help = match &p.cfg {
            Revision::Spatial(_) if s.nearby => "按 E 交互",
            Revision::Spatial(_) => "WASD 移动，面向目标按 E",
            Revision::Scene(_) => "点击目标，达标后点击终点",
            Revision::Legacy(c) if c.mode == Mode::Tap => "点击目标，避开红色尖刺",
            Revision::Legacy(_) => "方向键移动或拖动角色",
            _ => "请在内嵌画面中游玩",
        };
        self.label(
            200,
            494,
            560,
            36,
            &format!("{help}    ·    空格暂停    R 重开    Esc 返回"),
            if s.nearby { MINT } else { WHITE },
        );
        if !p.running() {
            let title = match s.outcome {
                Outcome::Won => "挑战成功",
                Outcome::Lost => "挑战结束",
                Outcome::Draw => "平局",
                Outcome::Running => "已暂停",
            };
            self.label(295, 201, 370, 78, title, MINT);
            self.label(
                295,
                285,
                370,
                48,
                if p.paused {
                    "空格继续    R 重开    Esc 返回"
                } else {
                    "R 再玩一次    Esc 返回"
                },
                WHITE,
            )
        }
        Ok(())
    }
    fn present(&self, window: &Window) {
        let v = window.view();
        let mut bounds = RECT::default();
        // SAFETY: the destination DC is acquired and released on the owning thread.
        unsafe {
            GetClientRect(window.0, &mut bounds);
            let dc = GetDC(window.0);
            if dc.is_null() {
                return;
            }
            ExcludeClipRect(dc, v.left, v.top, v.right, v.bottom);
            FillRect(dc, &bounds, GetStockObject(BLACK_BRUSH));
            SelectClipRgn(dc, null_mut());
            StretchBlt(
                dc,
                v.left,
                v.top,
                v.right - v.left,
                v.bottom - v.top,
                self.dc,
                0,
                0,
                W,
                H,
                SRCCOPY,
            );
            ReleaseDC(window.0, dc);
        }
    }
}

pub fn play(cfg: Revision, title: &str) -> Result<bool, String> {
    let seed = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .subsec_nanos();
    let mut p = Player::new(cfg, seed)?;
    let window = Window::create(title)?;
    let mut surface = Surface::new(&window)?;
    surface.draw(&mut p)?;
    // SAFETY: both calls reference this thread's live top-level window.
    unsafe {
        ShowWindow(window.0, SW_SHOW);
        SetForegroundWindow(window.0);
    }
    run(&window, &mut surface, &mut p)
}

fn run(window: &Window, surface: &mut Surface, p: &mut Player) -> Result<bool, String> {
    let mut keys = [false; 256];
    let mut now = Instant::now();
    LOST.set(false);
    loop {
        let mut msg = MSG::default();
        // SAFETY: MSG storage remains valid until DispatchMessageW returns. Only
        // consume input addressed to our window, dispatch all other OS messages.
        let result = unsafe { GetMessageW(&mut msg, null_mut(), 0, 0) };
        if result < 0 {
            return Err("无法读取游戏输入。".into());
        }
        if result == 0 {
            break;
        }
        let mut dirty = false;
        if LOST.replace(false) {
            keys.fill(false);
            p.pause();
            dirty = true;
        }
        if msg.hwnd == window.0 {
            match msg.message {
                CLOSE => break,
                WM_KEYDOWN | WM_KEYUP if msg.wParam < 256 => {
                    let key = msg.wParam;
                    let pressed = msg.message == WM_KEYDOWN;
                    if pressed && msg.lParam & (1 << 30) == 0 {
                        match key as u16 {
                            VK_ESCAPE => break,
                            VK_SPACE if p.status().outcome == Outcome::Running => {
                                keys.fill(false);
                                if p.paused {
                                    p.paused = false
                                } else {
                                    p.pause()
                                }
                                now = Instant::now();
                                dirty = true;
                            }
                            VK_R => {
                                p.restart()?;
                                keys.fill(false);
                                now = Instant::now();
                                dirty = true;
                            }
                            VK_E if p.running() => p.input.interact = true,
                            _ => {}
                        }
                    }
                    keys[key] = pressed && p.running();
                    if pressed {
                        p.input.drag = None
                    }
                }
                WM_LBUTTONDOWN => {
                    if let Some((x, y)) = point(window.view(), msg.lParam) {
                        p.press(x, y);
                        dirty = true;
                    }
                }
                WM_MOUSEMOVE if p.input.drag.is_some() => {
                    p.input.drag = if msg.wParam & 1 != 0 {
                        point(window.view(), msg.lParam)
                    } else {
                        None
                    };
                }
                WM_LBUTTONUP => p.input.drag = None,
                WM_TIMER => {
                    if p.running() {
                        let down = |a: u16, b: u16| i32::from(keys[a as usize] || keys[b as usize]);
                        p.input.dx = down(VK_RIGHT, VK_D) - down(VK_LEFT, VK_A);
                        p.input.dy = down(VK_DOWN, VK_S) - down(VK_UP, VK_W);
                        p.advance(now.elapsed().as_secs_f64())?;
                        if p.paused {
                            keys.fill(false)
                        }
                        dirty = true;
                    }
                    now = Instant::now();
                }
                WM_PAINT => surface.present(window),
                _ => {}
            }
        }
        if dirty {
            surface.draw(p)?;
            surface.present(window)
        }
        // SAFETY: standard dispatch for messages from this thread's queue.
        unsafe {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    Ok(p.tested)
}

#[cfg(test)]
mod tests {
    use super::*;
    use weft_spec::GameSpec;
    #[test]
    fn actual_native_window_processes_mouse_and_presents_models() {
        let w = Window::create("测试作品").unwrap();
        let mut surface = Surface::new(&w).unwrap();
        let mut player = Player::new(
            Revision::Legacy(GameSpec {
                mode: Mode::Tap,
                ..GameSpec::default()
            }),
            7,
        )
        .unwrap();
        surface.draw(&mut player).unwrap();
        let v = w.view();
        let x = v.left + 290 * (v.right - v.left) / W;
        let y = v.top + 280 * (v.bottom - v.top) / H;
        // SAFETY: messages are posted only to this test's hidden window.
        unsafe {
            PostMessageW(w.0, WM_LBUTTONDOWN, 0, (x | (y << 16)) as isize);
            PostMessageW(w.0, CLOSE, 0, 0);
        }
        assert!(run(&w, &mut surface, &mut player).unwrap());
        assert_eq!(player.status().count, 1);
        for island in [true, false] {
            let mut p =
                Player::new(Revision::Spatial(weft_rules::spatial::preset(island)), 7).unwrap();
            surface.draw(&mut p).unwrap();
            surface.present(&w);
        }
    }
}
