import { PerspectiveCamera, Vector3 } from 'three';
import { arrayAt, photo } from './navigation.js';

// The prop and its optics share an axis aimed at a model on the white sweep.
const body = new Vector3(photo.x, 1.24, photo.z + 1.11);
const focus = new Vector3(photo.x, 0.96, photo.z);
const axis = focus.clone().sub(body).normalize();
const along = distance => body.clone().addScaledVector(axis, distance).toArray();
const barrelLength = 0.2, barrelCenter = 0.16;

export const tripod = {
  body: body.toArray(), screen: along(-0.098),
  barrel: along(barrelCenter), barrelLength,
  pitch: Math.asin(axis.y),
};

export function tripodCamera(entry) {
  const lens = new PerspectiveCamera(43, 3 / 2, 0.01, 34);
  lens.position.set(...arrayAt('photo', entry, along(barrelCenter + barrelLength / 2)));
  lens.lookAt(...arrayAt('photo', entry, focus.toArray()));
  lens.updateMatrixWorld();
  return lens;
}
