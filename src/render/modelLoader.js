import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Share the same decoder and loader cache across the workshop and workbench.
export const modelLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
