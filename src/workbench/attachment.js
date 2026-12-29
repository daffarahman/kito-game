import { Triangle, Vector3 } from 'three';

// Aim at the supporting surface. A wing's own pivot, for example, is out in empty space.
export function attachmentPoint(center, supports) {
  const result = center.clone();
  const triangle = new Triangle();
  const point = new Vector3();
  let closest = Infinity;
  for (const { geometry, position } of supports) {
    const local = center.clone().sub(position);
    const { index, attributes } = geometry;
    for (let i = 0; i < index.count; i += 3) {
      triangle.setFromAttributeAndIndices(attributes.position, index.getX(i), index.getX(i + 1), index.getX(i + 2));
      triangle.closestPointToPoint(local, point);
      const distance = point.distanceToSquared(local);
      if (distance < closest) {
        closest = distance;
        result.copy(point).add(position);
      }
    }
  }
  return result;
}
