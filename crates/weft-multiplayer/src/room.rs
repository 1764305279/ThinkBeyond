//! The network clock drives the same deterministic Duel as the offline player.
//! A seat belongs to its connection. No client message selects a fighter.
use serde::Serialize;
use std::collections::VecDeque;
use weft_engine::duel::{Duel, Input, Outcome, Snapshot};
use weft_spec::DuelSpec;

pub const HZ: u32 = 60;
const COUNTDOWN: u32 = 3 * HZ;
const LEASE: u32 = HZ / 4;

#[derive(Default)]
struct Controller {
    pending: VecDeque<(u32, Input)>,
    last: u32,
    ack: u32,
    held: Input,
    lease: u32,
}

impl Controller {
    fn submit(&mut self, seq: u32, input: Input) {
        if seq <= self.last || !(-1..=1).contains(&input.dx) {
            return;
        }
        // Keep taps that arrive together, but never replay a long backlog.
        if self.pending.len() == 4 {
            self.pending.pop_back();
        }
        self.pending.push_back((seq, input));
        self.last = seq;
    }

    fn sample(&mut self) -> Input {
        if let Some((seq, input)) = self.pending.pop_front() {
            self.ack = seq;
            self.held = input;
            self.lease = LEASE;
        }
        if self.lease == 0 {
            return Input::default();
        }
        self.lease -= 1;
        self.held
    }
}

pub struct Room {
    cfg: DuelSpec,
    game: Duel,
    controls: [Controller; 2],
    ready: [bool; 2],
    countdown: u32,
    epoch: u32,
    round: u32,
    tick: u32,
}

#[derive(Serialize)]
pub struct State<'a> {
    #[serde(rename = "type")]
    kind: &'static str,
    version: &'static str,
    cfg: DuelSpec,
    online: [bool; 2],
    ready: [bool; 2],
    phase: &'static str,
    countdown: u32,
    epoch: u32,
    round: u32,
    tick: u32,
    ack: [u32; 2],
    game: Snapshot<'a>,
}

impl Room {
    pub fn config(&self) -> DuelSpec {
        self.cfg
    }

    pub fn new(cfg: DuelSpec) -> Self {
        Self {
            cfg,
            game: Duel::new(cfg),
            controls: Default::default(),
            ready: [false; 2],
            countdown: 0,
            epoch: 1,
            round: 1,
            tick: 0,
        }
    }

    pub fn state(&self, online: [bool; 2], paused: bool) -> State<'_> {
        let game = self.game.snapshot();
        let phase = if paused {
            "paused"
        } else if game.outcome != Outcome::Running {
            "finished"
        } else if self.countdown > 0 {
            "countdown"
        } else if self.ready == [true; 2] {
            "playing"
        } else {
            "waiting"
        };
        State {
            kind: "state",
            version: "duel-v1",
            cfg: self.cfg,
            online,
            ready: self.ready,
            phase,
            countdown: self.countdown.div_ceil(HZ),
            round: self.round,
            epoch: self.epoch,
            tick: self.tick,
            ack: self.controls.each_ref().map(|c| c.ack),
            game,
        }
    }

    pub fn pause(&mut self) {
        self.epoch += 1;
        self.controls = Default::default();
        self.ready = [false; 2];
        self.countdown = 0;
    }

    pub fn ready(&mut self, seat: usize, epoch: u32) -> bool {
        if self.epoch != epoch || self.ready[seat] {
            return false;
        }
        self.ready[seat] = true;
        if self.ready == [true; 2] {
            if self.game.snapshot().outcome != Outcome::Running {
                self.game = Duel::new(self.cfg);
                self.tick = 0;
                self.round += 1;
                self.epoch += 1;
                self.controls = Default::default();
            }
            self.countdown = COUNTDOWN;
        }
        true
    }

    pub fn input(&mut self, seat: usize, epoch: u32, seq: u32, input: Input) {
        if epoch == self.epoch && self.ready == [true; 2] && self.countdown == 0 {
            self.controls[seat].submit(seq, input);
        }
    }

    /// True when the gateway should send a fresh snapshot. Send hits and
    /// results immediately, even if they fall between normal 30 Hz updates.
    pub fn advance(&mut self) -> bool {
        if self.ready != [true; 2] {
            return false;
        }
        if self.countdown > 0 {
            self.countdown -= 1;
            return self.countdown.is_multiple_of(HZ);
        }
        self.game
            .step(self.controls.each_mut().map(Controller::sample));
        self.tick += 1;
        let state = self.game.snapshot();
        if state.outcome != Outcome::Running {
            self.ready = [false; 2];
            return true;
        }
        self.tick.is_multiple_of(2) || !state.events.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_players_must_be_ready_and_only_the_server_can_finish() {
        let mut room = Room::new(DuelSpec {
            hp: 10,
            ..Default::default()
        });
        room.ready(0, 1);
        for _ in 0..200 {
            room.advance();
        }
        assert_eq!(room.tick, 0);
        room.ready(1, 1);
        for _ in 0..COUNTDOWN {
            room.advance();
        }
        assert_eq!(room.tick, 0);
        room.input(
            0,
            1,
            1,
            Input {
                skill: true,
                ..Default::default()
            },
        );
        for _ in 0..90 {
            room.advance();
        }
        assert_eq!(room.game.snapshot().outcome, Outcome::P1);
        let end = room.tick;
        room.advance();
        room.ready(0, 1);
        assert_eq!(room.tick, end);
        room.ready(1, 1);
        assert_eq!(room.tick, 0);
        assert_eq!(room.epoch, 2);
    }

    fn start() -> Room {
        let mut room = Room::new(DuelSpec::default());
        for seat in 0..2 {
            assert!(room.ready(seat, 1));
            assert!(!room.ready(seat, 1));
        }
        for _ in 0..COUNTDOWN {
            room.advance();
        }
        room
    }

    #[test]
    fn burst_taps_are_preserved_and_stuck_inputs_expire() {
        let mut room = start();
        let right = Input {
            dx: 1,
            ..Default::default()
        };
        let left = Input {
            dx: -1,
            ..Default::default()
        };
        room.input(0, 1, 1, right);
        room.input(0, 1, 1, left);
        room.input(0, 1, 2, Input::default());
        room.input(0, 1, 1, left);
        room.advance();
        assert_eq!(room.state([true; 2], false).ack, [1, 0]);
        room.advance();
        assert_eq!(room.game.snapshot().fighters[0].x, 247);
        room.input(1, 1, 10, left);
        for _ in 0..HZ {
            room.advance();
        }
        assert_eq!(room.game.snapshot().fighters[1].x, 718 - 5 * LEASE as i32);
    }

    #[test]
    fn resume_invalidates_both_queues_and_freezes_the_match() {
        let mut room = start();
        let right = Input {
            dx: 1,
            ..Default::default()
        };
        room.input(0, 1, 1, right);
        room.advance();
        room.input(1, 1, 1, right);
        room.pause();
        for _ in 0..300 {
            room.advance();
        }
        assert_eq!(room.tick, 1);
        assert!(!room.ready(0, 1));
        for seat in 0..2 {
            room.ready(seat, 2);
        }
        room.input(0, 2, 1, right); // countdown
        for _ in 0..COUNTDOWN {
            room.advance();
        }
        room.input(0, 1, 2, right);
        room.advance();
        assert_eq!(room.tick, 2);
        assert_eq!(room.game.snapshot().fighters.map(|f| f.x), [247, 718]);
        assert_eq!(room.state([true; 2], false).ack, [0, 0]);
    }

    #[test]
    fn same_inputs_replay_exactly_in_the_offline_engine_through_timeout() {
        let mut room = start();
        let mut replay = Duel::new(DuelSpec::default());
        for seq in 1..=60 * HZ {
            let inputs = [
                Input {
                    jump: seq % 77 == 0,
                    ..Default::default()
                },
                Input {
                    guard: seq % 45 < 20,
                    ..Default::default()
                },
            ];
            for (seat, input) in inputs.into_iter().enumerate() {
                room.input(seat, 1, seq, input);
            }
            room.advance();
            replay.step(inputs);
            assert_eq!(room.game.snapshot(), replay.snapshot(), "tick {seq}");
        }
        assert_eq!(room.game.snapshot().outcome, Outcome::Draw);
        assert!(!room.advance());
    }
}
