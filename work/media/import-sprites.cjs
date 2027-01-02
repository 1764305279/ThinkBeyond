// Rebuild only on explicit invocation. Normal builds consume the checked-in WebP sheets.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const JSZip = require('jszip');
const sharp = require('sharp');

const destination = path.join(__dirname, 'sprites');
const cache = path.resolve(__dirname, '../../outputs/2d-sprites');
const side = 80;
const catalog = [];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sources = {
  square: ['square_characters_animated_8_directions_top_down_free_cc0.zip',
    '19ff6932e32f49d7e8c755515e27f9a70e5e4319ab0fb860cf8aef6bc92cb2dd'],
  fight: ['punchingqueen_gfx.zip',
    '76c4a4ad8c2af1a81d0314b1fee60fd8d155dcc18227aa126b34642596dba4c7'],
  urban: ['Urban%20Character%20Pack%20small%20transparent_0.png',
    '5536851cd4d1f1737043a3836c3cc9ad24cf47b72401179e9f54e26ecbb1c718'],
  vector: ['free_2d_animated_vector_game_character_sprites.zip',
    'b44bac3ee8d4be48b034677a3a40db402e2fc3787c416c7acd18d797d798d1d5']
};

async function original(source) {
  const [name, hash] = sources[source];
  const local = path.join(cache, name);
  let bytes;
  try {
    bytes = await fs.readFile(local);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const response = await fetch('https://opengameart.org/sites/default/files/' + name);
    assert(response.ok, name + ' HTTP ' + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(sha256(bytes), hash, name);
    await fs.writeFile(local, bytes);
  }
  assert.equal(sha256(bytes), hash, name);
  return name.endsWith('.zip') ? JSZip.loadAsync(bytes) : bytes;
}

async function sheet(pack, id, name, tags, fps, cells, pixelArt = false) {
  const cols = Math.min(cells.length, 4);
  const width = cols * side;
  const height = Math.ceil(cells.length / cols) * side;
  const layers = cells.map(({ input, x = 0, y = 0 }, index) => ({
    input, left: (index % cols) * side + x, top: Math.floor(index / cols) * side + y
  }));
  const data = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
    .composite(layers)
    .webp(pixelArt ? { lossless: true } : { quality: 90, alphaQuality: 100, smartSubsample: true })
    .toBuffer();
  const entry = { id: 'act-' + id, name, pack, tags, frames: cells.length, cols, fps };
  await fs.writeFile(path.join(destination, entry.id + '.webp'), data);
  catalog.push(entry);
}

async function squareCharacters() {
  const zip = await original('square');
  const prefix = 'Square characters animated 8 directions top down free cc0/Sprites/';
  const directions = {
    right: '向右', down: '向下', up: '向上', down_right: '右下', up_right: '右上',
    left: '向左', down_left: '左下', up_left: '左上'
  };
  for (const [folder, key, hero] of [
    ['Hero', 'hero', '方块勇者'], ['Skeleton', 'skeleton', '骷髅兵'],
    ['Monster', 'monster', '小怪兽'], ['Base Character', 'base', '方块人']
  ]) {
    for (const [motion, label, length, fps] of [['idle', '踏步', 4, 7], ['jump', '跳跃', 8, 12]]) {
      for (const [direction, facing] of Object.entries(directions)) {
        // Base Character uses the exact same source poses for up and right.
        if (key === 'base' && direction === 'up') continue;
        const cells = [];
        for (let i = 1; i <= length; i++) {
          const file = motion + '_' + direction.replace('left', 'right') + ' (' + i + ').png';
          const bytes = await zip.file(prefix + folder + '/' + file).async('nodebuffer');
          const image = sharp(bytes).resize(side, side, { fit: 'contain', background: '#00000000' });
          if (direction.includes('left')) image.flop();
          cells.push({ input: await image.png().toBuffer() });
        }
        await sheet('Square Characters', ['square', key, motion, direction.replace('_', '-')].join('-'),
          hero + '·' + (key === 'base' && direction === 'right' ? '向右或向上' : facing) + label, '手绘 俯视 八方向 ' + (motion === 'idle' ? '待机 行走' : '起跳 腾空'),
          fps, cells);
      }
    }
  }
}

async function fighters() {
  const zip = await original('fight');
  // These timelines combine the author's single poses (jab, hook, uppercut, etc.) into loops.
  for (const [actor, title, moves] of [
    ['queen', '拳击手', [
      ['walk', '前进', [0, 1, 2, 1]], ['combo', '三连拳', [0, 9, 0, 10, 0, 11, 11, 0]],
      ['jump', '腾空出拳', [0, 12, 13, 13, 12, 0]], ['fall', '倒地', [3, 4, 5, 6, 7, 8]],
      ['armed', '拳套前进', [15, 16, 17, 16]], ['power', '蓄力重拳', [15, 24, 24, 24, 25, 25, 15]],
      ['uppercut', '拳套连击', [15, 19, 15, 20, 15, 21, 21, 15]],
      ['air', '拳套空袭', [15, 22, 23, 23, 22, 15]], ['win', '欢呼', [26, 27, 26, 28]],
      ['throw', '投掷', [0, 1, 14, 14, 2, 0]], ['hit', '受击', [0, 3, 3, 0]],
      ['armed-hit', '拳套受击', [15, 18, 18, 15]]
    ]],
    ['fistbot', '铁拳机器人', [
      ['walk', '巡逻', [0, 1, 2, 1]], ['punch', '直拳', [0, 1, 4, 4, 1, 0]], ['hit', '受击', [0, 3, 3, 0]]
    ]]
  ]) {
    const stem = 'ingame_spritesheets/' + actor;
    const image = sharp(await zip.file(stem + '.png').async('nodebuffer'));
    const { frames, meta } = JSON.parse(await zip.file(stem + '.json').async('string'));
    const sprites = [];
    for (const { frame, rotated, trimmed } of Object.values(frames)) {
      assert(!rotated && !trimmed, stem);
      const { x, y, w, h } = frame;
      const input = await image.clone().extract({ left: x, top: y, width: w, height: h }).png().toBuffer();
      sprites.push({ input, x: Math.floor((side - w) / 2), y: Math.floor((side - h) / 2) });
    }
    for (const [key, label, sequence] of moves) {
      await sheet('Beat em Up', actor + '-' + key, title + '·' + label,
        '像素 格斗 横版 ' + key, 10, sequence.map(i => sprites[i]), true);
    }
    assert.equal(new Set(moves.flatMap(([, , sequence]) => sequence)).size, sprites.length, stem);
    if (actor === 'queen') {
      // Keep the original combo IDs. Give each separately tagged action its own
      // entry as well, with ready and recovery poses around single-frame attacks.
      const tags = new Map(meta.frameTags.map(tag => [tag.name, tag]));
      const singles = [
        ['Jab', 'jab', '刺拳'], ['Hook', 'hook', '摆拳'],
        ['Uppercut', 'rising-punch', '上勾拳'], ['Jump', 'leap', '起跳']
      ];
      for (const [tag, key, label, ready] of [
        ...singles.map(([tag, key, label]) => [tag, key, label, 0]),
        ...singles.map(([tag, key, label]) => [tag + '+Knuckles', 'armed-' + key, '拳套' + label, 15]),
        ['KnuckleBuster_Charge', 'charge', '拳套蓄力', 15],
        ['KnuckleBuster_Punch', 'smash', '拳套重击', 15],
        ['Win', 'victory', '胜利挥手', 26],
        ['Win_Jump', 'victory-jump', '胜利跳跃', 26]
      ]) {
        const { from, to } = tags.get(tag);
        const sequence = from === to ? [ready, from, from, ready] : [from, to, from, to];
        await sheet('Beat em Up', actor + '-' + key, title + '·' + label,
          '像素 格斗 横版 ' + tag + ' ' + tag.replace(/[+_]/g, ' '), 10, sequence.map(i => sprites[i]), true);
      }
    }
  }
}

// Match the hammer in the item row to the far hand, behind the gripping fingers.
// The white-cap sprite sits four pixels lower in its cell than the others.
async function hammerSwing(sprites, row, hammer, horizontal) {
  const poses = [
    [8, horizontal, 54, 48], [4, hammer, 58, 24], [5, hammer, 58, 20], [6, horizontal, 58, 36]
  ];
  const cells = [];
  for (const [index, tool, left, top] of poses) {
    const { input, x, y } = sprites[index];
    const frame = await sharp({ create: { width: side, height: side, channels: 4, background: '#00000000' } })
      .composite([{ input: tool, left, top: top + (row === 6 ? 4 : 0) }, { input, left: x, top: y }])
      .png().toBuffer();
    cells.push({ input: frame });
  }
  return [0, 1, 2, 2, 3, 3, 1, 0].map(i => cells[i]);
}

async function urban() {
  const image = sharp(await original('urban'));
  // In the transparent sheet, extended arms use wider cells. Anchor each pose at the torso.
  const columns = [[16, 36], [64, 36], [112, 36], [160, 36], [208, 48], [268, 48], [328, 48], [388, 56], [456, 36]];
  const hammer = await image.clone().extract({ left: 644, top: 2008, width: 12, height: 20 }).png().toBuffer();
  const horizontal = await sharp(hammer).rotate(90).png().toBuffer();
  const costumes = [
    [3, '青绿衫'], [6, '白帽客'], [7, '紫衣客'], [8, '黄衫客'],
    [10, '卡其衫'], [12, '白领客'], [13, '粉衫客'], [15, '赤衣客'],
    [19, '绿发客'], [20, '红发客'], [21, '粉衣客'], [22, '银发客'],
    [23, '条纹衫'], [24, '薄荷衫'], [25, '红外套'], [28, '蓝衫客'],
    [5, '灰紫夹克'], [9, '红棕衫'], [11, '粉领结'], [14, '紫围巾'],
    [16, '绿夹克'], [17, '黑衣客'], [18, '金发客'], [26, '红帽客'],
    [27, '绿衣客'], [29, '浅蓝衫'], [30, '宽檐帽']
  ];
  for (const [row, character] of costumes) {
    const sprites = [];
    for (const [left, width] of columns) {
      const input = await image.clone().extract({
        left, top: (row < 7 ? 8 : 12) + row * 64, width, height: 64
      }).png().toBuffer();
      sprites.push({ input, x: 22, y: 8 });
    }
    for (const [key, label, sequence] of [
      ['walk', '行走', [0, 1, 0, 2]], ['guard', '格斗步', [4, 5, 4, 6]],
      ['punch', '出拳', [4, 5, 7, 7, 6, 4]], ['jump', '跳跃', [0, 1, 3, 3, 2, 0]]
    ]) {
      await sheet('Urban Character Pack', 'urban-' + row + '-' + key, character + '·' + label,
        '街头 像素 横版 ' + key, 8, sequence.map(i => sprites[i]), true);
    }
    await sheet('Urban Character Pack', 'urban-' + row + '-hammer', character + '·挥锤',
      '街头 像素 横版 持物 攻击 举锤 hold hammer swing', 10,
      await hammerSwing(sprites, row, hammer, horizontal), true);
  }
}

async function vectorCharacters() {
  const zip = await original('vector');
  const prefix = 'Free 2D Animated Vector Game Character Sprites/Full body animated characters/';
  const moves = [
    ['walk', '行走', 12, ['walk']], ['idle', '待机', 8, ['idle']], ['roll', '翻滚', 11, ['roll']],
    ['jump', '跳跃', 12, ['jumpStart', 'fall', 'jumpEnd']], ['hit', '受击', 10, ['hit']],
    ['death', '倒地', 11, ['death']]
  ];
  const names = { idle: 6, walk: 8, roll: 5, hit: 3, death: 10, jumpStart: 2, fall: 5, jumpEnd: 3, fly: 6 };
  for (const kind of ['hero', 'enemy']) {
    for (let i = 1; i <= 4; i++) {
      const folder = kind === 'hero' ? 'Char ' + i + '/with hands/' : 'Enemies/Enemy ' + i + '/';
      const title = (kind === 'hero' ? '小勇士' : '小魔物') + '一二三四'[i - 1];
      const tracks = kind === 'enemy' && i === 3 ? [['fly', '飞行', 10, ['fly']]] : moves;
      // Retain one crop for all poses of a character, including airborne and prone poses.
      const bounds = { x: 256, y: 256, right: 0, bottom: 0 };
      const poses = new Map();
      for (const [motion, , , parts] of tracks) {
        const frames = [];
        for (const part of parts) {
          for (let f = 0; f < names[part]; f++) {
            const file = zip.file(prefix + folder + part + '_' + f + '.png');
            const rgba = await sharp(await file.async('nodebuffer')).resize(256, 256).ensureAlpha().raw().toBuffer();
            for (let a = 3; a < rgba.length; a += 4) {
              if (rgba[a] === 0) continue;
              const x = (a >> 2) % 256;
              const y = a >> 10;
              bounds.x = Math.min(bounds.x, x);
              bounds.y = Math.min(bounds.y, y);
              bounds.right = Math.max(bounds.right, x + 1);
              bounds.bottom = Math.max(bounds.bottom, y + 1);
            }
            frames.push(rgba);
          }
        }
        poses.set(motion, frames);
      }
      const crop = {
        left: bounds.x, top: bounds.y, width: bounds.right - bounds.x, height: bounds.bottom - bounds.y
      };
      for (const [motion, label, fps] of tracks) {
        const cells = [];
        for (const rgba of poses.get(motion)) {
          const input = await sharp(rgba, { raw: { width: 256, height: 256, channels: 4 } })
            .extract(crop).resize(side - 4, side - 4, { fit: 'contain', background: '#00000000' }).png().toBuffer();
          cells.push({ input, x: 2, y: 2 });
        }
        await sheet('Modular Characters', 'vector-' + kind + '-' + i + '-' + motion, title + '·' + label,
          '卡通 矢量 冒险 ' + motion, fps, cells);
        // Reuse the full jump's crop and timing so changing phases never shifts
        // the actor. The source names are also searchable in the editor.
        if (motion === 'jump') {
          let offset = 0;
          for (const [part, key, phase] of [
            ['jumpStart', 'jump-start', '起跳'], ['fall', 'fall', '下落'], ['jumpEnd', 'jump-end', '落地']
          ]) {
            const end = offset + names[part];
            await sheet('Modular Characters', 'vector-' + kind + '-' + i + '-' + key, title + '·' + phase,
              '卡通 矢量 冒险 ' + part, fps, cells.slice(offset, end));
            offset = end;
          }
          assert.equal(offset, cells.length);
        }
      }
    }
  }
}

async function verify(entries) {
  const ids = new Set();
  const hashes = new Set();
  const counts = {};
  let bytes = 0;
  let frames = 0;
  for (const { id, pack, frames: count, cols, fps } of entries) {
    assert(/^act-[a-z0-9-]+$/.test(id) && !ids.has(id), id);
    ids.add(id);
    assert(Number.isInteger(count) && count > 1 && cols === Math.min(count, 4) && fps > 0, id);
    const encoded = await fs.readFile(path.join(destination, id + '.webp'));
    const hash = sha256(encoded);
    assert(!hashes.has(hash), 'duplicate atlas ' + id);
    hashes.add(hash);
    const { data, info } = await sharp(encoded).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.channels, 4, id);
    assert.equal(info.width, cols * side, id);
    assert.equal(info.height, Math.ceil(count / cols) * side, id);
    const variants = new Set();
    const stride = info.width * 4;
    for (let f = 0; f < cols * Math.ceil(count / cols); f++) {
      const start = Math.floor(f / cols) * side * stride + f % cols * side * 4;
      const rows = [];
      let pixels = 0;
      for (let y = 0; y < side; y++) {
        const offset = start + y * stride;
        const row = data.subarray(offset, offset + side * 4);
        for (let a = 3; a < row.length; a += 4) if (row[a]) pixels++;
        rows.push(row);
      }
      assert(f < count ? pixels > 0 && pixels < side * side : pixels === 0, id + ' frame ' + f);
      if (f < count) variants.add(sha256(Buffer.concat(rows)));
    }
    assert(variants.size > 1, 'static pose ' + id);
    counts[pack] = (counts[pack] || 0) + 1;
    bytes += encoded.length;
    frames += count;
  }
  assert.equal((await fs.readdir(destination)).filter(file => file.endsWith('.webp')).length, entries.length);
  console.log({ counts, atlases: entries.length, frames, bytes });
}

async function main() {
  const index = path.join(destination, 'catalog.json');
  if (process.argv[2] === '--check') {
    return verify(JSON.parse(await fs.readFile(index, 'utf8')));
  }
  await fs.mkdir(cache, { recursive: true });
  await fs.mkdir(destination, { recursive: true });
  await squareCharacters();
  await fighters();
  await urban();
  await vectorCharacters();
  await verify(catalog);
  await fs.writeFile(index, JSON.stringify(catalog, null, 2) + '\n');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
