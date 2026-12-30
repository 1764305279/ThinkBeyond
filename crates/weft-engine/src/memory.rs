use super::{EPS, Hit, Random};
use serde::Serialize;

#[derive(Debug, PartialEq, Serialize)]
pub struct Card {
    pub x: f64,
    pub y: f64,
    pub face: Option<u8>,
    pub paired: bool,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Memory {
    pub cards: Vec<Card>,
    pub preview: f64,
    #[serde(skip)]
    deck: Vec<u8>,
    #[serde(skip)]
    first: Option<usize>,
    #[serde(skip)]
    delay: f64,
    #[serde(skip)]
    speed: usize,
}

impl Memory {
    pub(super) fn new(speed: usize, target: i32, rng: &mut Random) -> Self {
        let mut board = Self {
            cards: Vec::new(),
            preview: 0.,
            deck: Vec::new(),
            first: None,
            delay: 0.,
            speed,
        };
        board.deal(target, rng);
        board
    }

    fn deal(&mut self, remaining: i32, rng: &mut Random) {
        let pairs = remaining.min(6) as usize;
        let mut symbols = [0, 1, 2, 3, 4, 5];
        rng.shuffle(&mut symbols);
        self.deck = symbols[..pairs].repeat(2);
        rng.shuffle(&mut self.deck);
        // Up to three rows of four. Center partial rows for small goals.
        let columns = match pairs {
            1 | 2 => 2,
            3 => 3,
            _ => 4,
        };
        let rows = self.deck.len().div_ceil(columns);
        self.cards = self
            .deck
            .iter()
            .enumerate()
            .map(|(i, &face)| {
                let row = i / columns;
                let width = columns.min(self.deck.len() - row * columns);
                Card {
                    x: 480. + (i % columns) as f64 * 179. - (width - 1) as f64 * 89.5,
                    y: 300. + row as f64 * 144. - (rows - 1) as f64 * 72.,
                    face: Some(face),
                    paired: false,
                }
            })
            .collect();
        self.preview = [3.5, 2.6, 1.8][self.speed];
        self.first = None;
        self.delay = 0.;
    }

    pub(super) fn step(&mut self, dt: f64, remaining: i32, rng: &mut Random) {
        if self.preview > 0. {
            self.preview = (self.preview - dt).max(0.);
            if self.preview > EPS {
                return;
            }
            self.preview = 0.;
        } else if self.delay > 0. {
            self.delay = (self.delay - dt).max(0.);
            if self.delay > EPS {
                return;
            }
            self.delay = 0.;
            if self.cards.iter().all(|c| c.paired) {
                self.deal(remaining, rng);
                return;
            }
        } else {
            return;
        }
        for card in self.cards.iter_mut().filter(|c| !c.paired) {
            card.face = None;
        }
    }

    pub(super) fn tap(&mut self, x: f64, y: f64) -> Option<Hit> {
        if self.preview > 0. || self.delay > 0. {
            return None;
        }
        let i = self
            .cards
            .iter()
            .position(|c| c.face.is_none() && (x - c.x).abs() <= 80. && (y - c.y).abs() <= 64.)?;
        self.cards[i].face = Some(self.deck[i]);
        let Some(first) = self.first.take() else {
            self.first = Some(i);
            return None;
        };
        let bad = self.deck[first] != self.deck[i];
        if bad {
            self.delay = 0.72;
        } else {
            self.cards[first].paired = true;
            self.cards[i].paired = true;
            if self.cards.iter().all(|c| c.paired) {
                self.delay = 0.5;
            }
        }
        Some(Hit {
            x: self.cards[i].x,
            y: self.cards[i].y,
            bad,
        })
    }
}
