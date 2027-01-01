import { OrthographicCamera, Vector3 } from 'three';

// 固定复验机位。+Z 正面，+Y 朝上，正方位从正面转向观察者右手侧。
const side = [['front', 0], ['left', -90], ['right', 90]];
const front = [...side, ['left45', -45], ['right45', 45]];
const all = [...front, ['back', 180]];
const coat = [['front', 0], ['back', 180], ['oblique', -135], ['low', 35, -30]];
const views = {
  body: [...side, ['back', 180]],
  head: [...all, ['top', 0, 90]],
  tips: all,
  chest: front,
  leftElbow: [['oblique', -55]],
  rightElbow: [['oblique', 55]],
  leftCuff: [['low', -40, -35]],
  rightCuff: [['low', 40, -35]],
  waist: coat,
  hem: coat,
};

// 从同一份分区标记生成可保存的机位表。每区传入 [x, y, z, 视野高度]，单位米。
export function portraitShots(regions) {
  return Object.entries(regions).flatMap(([key, frame]) => {
    if (!Object.hasOwn(views, key)) throw new RangeError('未知区域 ' + key);
    if (!Array.isArray(frame) || frame.length !== 4 || !frame.every(Number.isFinite) || frame[3] <= 0)
      throw new RangeError('请核对分区中心和视野高度 ' + key);
    return views[key].map(([name, yaw, pitch = 0]) => ({
      id: key + '-' + name, target: frame.slice(0, 3), span: frame[3], yaw, pitch,
    }));
  });
}

// 同一机位复用至各版。分辨率成倍改变时仅画布像素数变化。
export function portraitCamera({ target, span, yaw, pitch }, aspect = 1, distance = 4) {
  if (![aspect, distance].every(n => Number.isFinite(n) && n > 0)) throw new RangeError('相机尺寸无效');
  const w = span * aspect / 2;
  const camera = new OrthographicCamera(-w, w, span / 2, -span / 2, 0, 2 * distance);
  camera.rotation.set(-pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ');
  camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion).add(new Vector3(...target));
  camera.updateMatrixWorld();
  return camera;
}
