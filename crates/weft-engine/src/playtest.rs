//! Fixed-step playtest inputs. Tick zero includes actions before the first step.
//! Neither the mutable world nor rendered frames are kept after play ends.
use std::rc::Rc;

pub const STEP: f64 = 1. / 60.;
const MAX_BYTES: usize = 8 * 1024 * 1024;
type Entry = (u32, Box<[u8]>);

#[derive(Default)]
pub struct Recording {
    entries: Vec<Entry>,
    tick: u32,
    bytes: usize,
}

impl Recording {
    /// Preserve the exact wire representation of each accepted input. If full,
    /// the caller drops the whole recording and lets the live game continue.
    pub fn record(&mut self, advances: bool, input: &[u8]) -> bool {
        let size = input.len() + size_of::<Entry>();
        if size > MAX_BYTES - self.bytes {
            return false;
        }
        self.bytes += size;
        self.tick += u32::from(advances);
        self.entries.push((self.tick, input.into()));
        true
    }

    pub fn steps(&self) -> u32 {
        self.tick
    }

    pub fn inputs(&self) -> usize {
        self.entries.len()
    }

    pub fn playback(self: &Rc<Self>) -> Playback {
        Playback {
            recording: Rc::clone(self),
            index: 0,
            tick: 0,
        }
    }
}

pub struct Playback {
    recording: Rc<Recording>,
    index: usize,
    tick: u32,
}

impl Playback {
    /// Each call consumes exactly one logical tick, irrespective of display FPS.
    pub fn next_tick(&mut self) -> Option<(u32, &[Entry])> {
        if self.tick > self.recording.tick {
            return None;
        }
        let start = self.index;
        let tick = self.tick;
        while self
            .recording
            .entries
            .get(self.index)
            .is_some_and(|e| e.0 == tick)
        {
            self.index += 1;
        }
        self.tick += 1;
        Some((tick, &self.recording.entries[start..self.index]))
    }

    pub fn done(&self) -> bool {
        self.tick > self.recording.tick
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tick_zero_order_end_and_independent_cursors() {
        let mut log = Recording::default();
        for (step, input) in [(false, 1), (true, 2), (false, 3), (true, 4)] {
            assert!(log.record(step, &[input]));
        }
        let log = Rc::new(log);
        let mut a = log.playback();
        let mut b = log.playback();
        assert_eq!(a.next_tick().unwrap().1[0].1[0], 1);
        let (tick, inputs) = a.next_tick().unwrap();
        assert_eq!(tick, 1);
        assert_eq!((inputs[0].1[0], inputs[1].1[0]), (2, 3));
        assert_eq!(b.next_tick().unwrap().0, 0);
        assert_eq!(a.next_tick().unwrap().0, 2);
        assert!(a.done() && a.next_tick().is_none() && !b.done());
    }

    #[test]
    fn empty_and_full_recordings_have_no_phantom_steps() {
        let mut log = Recording::default();
        assert!(!log.record(true, &vec![0; MAX_BYTES]));
        let mut replay = Rc::new(log).playback();
        assert!(replay.next_tick().unwrap().1.is_empty());
        assert!(replay.done());
    }
}
