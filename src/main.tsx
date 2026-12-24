import { useStore } from './store';
import { createRoot } from 'react-dom/client';
import { Vector3 } from 'three';
import { App } from './App';
import { HOME } from './home';
import { canDraw } from './three/slow';
import { stage } from './three/stage';
import './styles.css';

if (import.meta.env.DEV) {
  (window as any).roomlab = useStore;
  (window as any).roomlabReady = () => { const s = useStore.getState(); return s.loaded && (!HOME.connector || !!s.remote); };
  (window as any).roomlabAt = (x: number, y: number, z: number) => {
    const { camera, gl } = stage.get!(), v = new Vector3(x, y, z).project(camera), r = gl.domElement.getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  };
}
createRoot(document.getElementById('root')!).render(canDraw() ? <App /> : <p className="opening" role="alert">Roomlab draws the room in 3D, and this browser can’t. Turn on hardware acceleration, or open it in another browser.</p>);
