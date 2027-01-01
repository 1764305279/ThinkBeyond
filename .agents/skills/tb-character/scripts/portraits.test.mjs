import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { portraitCamera, portraitShots } from './portraits.mjs';

const regions = ['body', 'head', 'tips', 'chest', 'leftElbow', 'rightElbow',
  'leftCuff', 'rightCuff', 'waist', 'hem'];
const marks = Object.fromEntries(regions.map(name => [name, [.1, 1, .3, .4]]));
const shots = portraitShots(marks);
const camera = id => portraitCamera(shots.find(s => s.id === id));

test('机位记录完整、互异且可从 JSON 复用', () => {
  assert.equal(new Set(shots.map(s => s.id)).size, 34);
  for (const shot of JSON.parse(JSON.stringify(shots))) {
    const cam = portraitCamera(shot, 3 / 2);
    assert.ok(new Vector3(...shot.target).project(cam).length() < 1e-10);
    assert.equal(cam.top - cam.bottom, .4);
    assert.equal(cam.right - cam.left, .4 * 1.5);
  }
});

test('正面、斜面、正俯视与低角度无镜像和翻转', () => {
  assert.ok(camera('body-front').position.z > 0 && camera('body-back').position.z < 0);
  assert.ok(camera('tips-left45').position.x < 0 && camera('tips-right45').position.x > 0);
  const top = camera('head-top');
  assert.ok(top.getWorldDirection(new Vector3()).distanceTo(new Vector3(0, -1, 0)) < 1e-10);
  assert.ok(new Vector3(.1, 1, 0).project(top).y > 0);
  assert.ok(camera('leftCuff-low').position.y < 1 && camera('rightCuff-low').position.y < 1);
});

test('只拍指定区域，标记改动不影响已保存的机位', () => {
  const mark = [0, .1, .2, .3];
  const group = portraitShots({ chest: mark });
  mark[0] = .4;
  assert.equal(group.length, 5);
  assert.equal(group[0].target[0], 0);
});

test('拒绝错误区域、坐标、取景范围和相机尺寸', () => {
  for (const bad of [{ unknown: marks.body }, { hem: [0, 0] },
    { head: [0, NaN, 0, 1] }, { body: [0, 0, 0, 0] }])
    assert.throws(() => portraitShots(bad), RangeError);
  assert.throws(() => portraitCamera(shots[0], 0), RangeError);
  assert.throws(() => portraitCamera(shots[0], 1, Infinity), RangeError);
});
