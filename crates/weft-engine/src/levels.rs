//! Hand-authored platform routes in the 960 × 540 design space. Ledges are
//! specified by left edge, top and width. Hazards use floor or centre anchors.
use crate::Point;
use crate::platform::{Actor, Exit, Hazard, HazardKind, Pad, Platform, Stage, Token};
use weft_spec::Mode;

fn ground(x: f64, y: f64, w: f64) -> Platform {
    Platform {
        x,
        y,
        w,
        h: 540. - y,
        bridge: false,
        active: true,
    }
}

fn ledge(x: f64, y: f64, w: f64) -> Platform {
    Platform {
        h: 26.,
        ..ground(x, y, w)
    }
}

fn spikes(x: f64, base: f64, w: f64) -> Hazard {
    let y = base - 26.;
    Hazard {
        x,
        y,
        w,
        h: 26.,
        kind: HazardKind::Spikes,
        origin: Point { x, y },
        swing: Point { x: 0., y: 0. },
    }
}

fn saw(cx: f64, cy: f64, dx: f64, dy: f64) -> Hazard {
    let (x, y) = (cx - 22., cy - 22.);
    Hazard {
        x,
        y,
        w: 44.,
        h: 44.,
        kind: HazardKind::Saw,
        origin: Point { x, y },
        swing: Point { x: dx, y: dy },
    }
}

impl Stage {
    fn route(number: i32, start: (f64, f64), exit: (f64, f64), platforms: Vec<Platform>) -> Self {
        Self {
            number,
            elapsed: 0.,
            actors: vec![Actor::new(start.0, start.1)],
            platforms,
            hazards: Vec::new(),
            tokens: Vec::new(),
            pads: Vec::new(),
            exit: Exit {
                x: exit.0,
                y: exit.1,
                open: false,
            },
        }
    }

    fn collect(mut self, locations: [(f64, f64); 3]) -> Self {
        self.tokens = locations
            .into_iter()
            .map(|(x, y)| Token { x, y, taken: false })
            .collect();
        self
    }

    fn dodge(mut self, hazards: Vec<Hazard>) -> Self {
        self.hazards = hazards;
        self.exit.open = true;
        self
    }

    fn cooperate(
        mut self,
        partner: (f64, f64),
        pads: [(f64, f64); 2],
        bridge: (f64, f64, f64),
    ) -> Self {
        self.actors.push(Actor::new(partner.0, partner.1));
        self.pads = pads
            .into_iter()
            .map(|(x, y)| Pad {
                x,
                y,
                active: false,
            })
            .collect();
        let (x, y, w) = bridge;
        self.platforms.push(Platform {
            x,
            y,
            w,
            h: 22.,
            bridge: true,
            active: false,
        });
        self
    }
}

pub(crate) fn load(mode: Mode, number: i32) -> Stage {
    match (mode, number) {
        // A gentle arch, a descending switch of direction, then a high return route.
        (Mode::Jump, 1) => Stage::route(
            number,
            (72., 460.),
            (906., 454.),
            vec![
                ground(0., 460., 210.),
                ledge(234., 386., 160.),
                ledge(426., 310., 150.),
                ledge(612., 384., 146.),
                ground(786., 454., 174.),
            ],
        )
        .collect([(314., 352.), (501., 276.), (685., 350.)]),
        (Mode::Jump, 2) => Stage::route(
            number,
            (884., 466.),
            (56., 280.),
            vec![
                ground(768., 466., 192.),
                ledge(602., 380., 128.),
                ledge(418., 456., 112.),
                ledge(248., 366., 126.),
                ledge(0., 280., 178.),
            ],
        )
        .collect([(666., 346.), (472., 422.), (310., 332.)]),
        (Mode::Jump, 3) => Stage::route(
            number,
            (64., 466.),
            (56., 272.),
            vec![
                ground(0., 466., 238.),
                ledge(278., 462., 138.),
                ledge(466., 462., 148.),
                ledge(684., 446., 132.),
                ledge(806., 354., 154.),
                ledge(618., 270., 136.),
                ledge(424., 300., 142.),
                ledge(236., 280., 116.),
                ledge(0., 272., 150.),
            ],
        )
        .collect([(340., 428.), (876., 320.), (498., 266.)]),

        // Start on level ground, then add gaps and moving vertical hazards.
        (Mode::Traps, 1) => Stage::route(
            number,
            (72., 460.),
            (906., 460.),
            vec![ground(0., 460., 960.)],
        )
        .dodge(vec![
            spikes(222., 460., 56.),
            saw(496., 436., 32., 0.),
            spikes(704., 460., 60.),
        ]),
        (Mode::Traps, 2) => Stage::route(
            number,
            (60., 460.),
            (906., 450.),
            vec![
                ground(0., 460., 318.),
                ledge(352., 384., 236.),
                ground(636., 450., 324.),
            ],
        )
        .dodge(vec![
            spikes(164., 460., 48.),
            saw(478., 338., 0., 22.),
            spikes(758., 450., 50.),
        ]),
        (Mode::Traps, 3) => Stage::route(
            number,
            (908., 462.),
            (54., 446.),
            vec![
                ground(708., 462., 252.),
                ledge(422., 414., 226.),
                ledge(164., 351., 196.),
                ground(0., 446., 132.),
            ],
        )
        .dodge(vec![
            saw(814., 438., 20., 0.),
            spikes(510., 414., 54.),
            saw(250., 311., 0., 16.),
        ]),

        // Split approaches share a central rendezvous. The second route asks
        // one player to turn back, the third adds hazards below the switches.
        (Mode::Duo, 1) => Stage::route(
            number,
            (64., 462.),
            (480., 288.),
            vec![
                ground(0., 462., 180.),
                ledge(180., 384., 118.),
                ledge(410., 288., 140.),
                ledge(662., 384., 118.),
                ground(780., 462., 180.),
            ],
        )
        .cooperate(
            (896., 462.),
            [(232., 384.), (728., 384.)],
            (298., 384., 364.),
        ),
        (Mode::Duo, 2) => Stage::route(
            number,
            (70., 468.),
            (516., 288.),
            vec![
                ground(0., 468., 158.),
                ledge(194., 380., 122.),
                ledge(50., 286., 116.),
                ledge(454., 288., 146.),
                ledge(630., 380., 108.),
                ground(780., 468., 180.),
            ],
        )
        .cooperate(
            (874., 468.),
            [(106., 286.), (690., 380.)],
            (316., 380., 314.),
        ),
        (Mode::Duo, 3) => {
            let mut stage = Stage::route(
                number,
                (64., 468.),
                (480., 286.),
                vec![
                    ground(0., 468., 336.),
                    ledge(208., 386., 120.),
                    ledge(40., 292., 118.),
                    ledge(408., 286., 144.),
                    ledge(796., 292., 120.),
                    ledge(632., 386., 120.),
                    ground(624., 468., 336.),
                ],
            )
            .cooperate(
                (896., 468.),
                [(100., 292.), (856., 292.)],
                (328., 386., 304.),
            );
            stage.hazards = vec![spikes(150., 468., 42.), spikes(768., 468., 42.)];
            stage
        }
        _ => unreachable!("only validated platform stages have maps"),
    }
}
