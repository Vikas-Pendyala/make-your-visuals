"use client";
import { Environment, Lightformer } from "@react-three/drei";

/**
 * The room's light, made of soft boxes instead of a downloaded sky (so nothing has to be fetched): a warm one on the side the
 * projector throws its light, a teal one high on the other side, a cool ring overhead and a warm bounce at the back. The brass
 * and the glass rims reflect these, which is where their gold and teal come from.
 */
export default function Lights({ lite }: { lite: boolean }) {
  return (
    <>
      <Environment frames={1} resolution={lite ? 128 : 256}>
        <Lightformer form="rect" intensity={3.4} color="#ffb259" position={[-7, 1.2, 1.5]} scale={[8, 5, 1]} rotation-y={Math.PI / 2.3} />
        <Lightformer form="rect" intensity={3.0} color="#3bd7e6" position={[7, 4.5, 1]} scale={[9, 3, 1]} rotation-y={-Math.PI / 2.2} />
        <Lightformer form="rect" intensity={1.6} color="#7fe9ff" position={[8, 1, -3]} scale={[3, 6, 1]} rotation-y={-Math.PI / 2.1} />
        <Lightformer form="ring" intensity={1.4} color="#9ec9ff" position={[0, 7, -2]} scale={5} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.6} color="#ff9a3c" position={[-5, 0.5, -6]} scale={[6, 2.5, 1]} />
        <Lightformer form="rect" intensity={7} color="#ffd9a0" position={[-2.5, 4, 3]} scale={[0.5, 7, 1]} rotation-y={Math.PI / 5} />
        <Lightformer form="rect" intensity={6} color="#ffe6bd" position={[2.5, 2, 4]} scale={[0.4, 6, 1]} rotation-y={-Math.PI / 5} />
        <Lightformer form="rect" intensity={5} color="#79e6ff" position={[6, 3, -1]} scale={[0.5, 7, 1]} rotation-y={-Math.PI / 2.4} />
        <Lightformer form="rect" intensity={1.1} color="#52b7d9" position={[3, 3, -8]} scale={[10, 2, 1]} />
      </Environment>
      <directionalLight position={[6, 4, -6]} intensity={0.7} color="#53d4e6" />
    </>
  );
}
