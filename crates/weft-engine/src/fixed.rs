//! Integer ticks are derived from active elapsed time, never from draw count.
use weft_spec::input::TICKS_PER_SECOND;

pub(crate) const STEP: f64 = 1. / TICKS_PER_SECOND as f64;
const EPS: f64 = 1e-8;

#[derive(Default)]
pub(crate) struct Clock {
    active_ms: f64,
    previous_ms: f64,
}

impl Clock {
    pub(crate) fn pause(&mut self) {
        self.active_ms += self.previous_ms;
        self.previous_ms = 0.;
    }

    fn units(&self, ms: f64) -> Result<f64, String> {
        if !ms.is_finite() || ms < self.previous_ms {
            return Err("游戏时间必须单调递增。".into());
        }
        Ok((self.active_ms + ms) * f64::from(TICKS_PER_SECOND) / 1000.)
    }

    // Half-open intervals put a key transition on a draw boundary in the
    // following tick. The very last interval also includes the exact deadline.
    pub(crate) fn event_tick(&self, ms: f64, deadline: u32) -> Result<u32, String> {
        let units = self.units(ms)?;
        if units > f64::from(deadline) + EPS {
            return Ok(deadline + 1);
        }
        Ok(((units + EPS).floor() as u32 + 1).min(deadline))
    }

    pub(crate) fn frame(&mut self, ms: f64) -> Result<Option<u32>, String> {
        let units = self.units(ms)?;
        if ms - self.previous_ms > 500. + EPS {
            return Ok(None);
        }
        self.previous_ms = ms;
        Ok(Some((units + EPS).floor() as u32))
    }

    // The original spatial API supplies a delta, not an absolute timestamp.
    pub(crate) fn delta(&mut self, seconds: f64) -> Result<u32, String> {
        self.frame(self.previous_ms + seconds * 1000.)?
            .ok_or_else(|| "时间间隔过长。".into())
    }
}
