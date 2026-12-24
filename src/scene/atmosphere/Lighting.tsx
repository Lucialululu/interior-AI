import { Environment, Lightformer } from '@react-three/drei'
import { config } from '../scene.config'

/**
 * Generated environment (no downloaded HDRI): a dark room with a few coloured
 * light strips. The glossy bone and iridescent film get their colour from
 * these reflections; the directional lights add hard rims from behind.
 */
export function Lighting() {
  const l = config.lights
  return (
    <>
      <Environment resolution={256} frames={1} background={false}>
        <color attach="background" args={['#020205']} />
        {/* cool key strip, upper front-left */}
        <Lightformer form="rect" intensity={2.2} color="#9fb4ff" position={[-4, 5, 6]} rotation-y={-0.6} scale={[6, 1.2, 1]} />
        {/* teal strip from behind-left */}
        <Lightformer form="rect" intensity={5} color="#1fd3c6" position={[-7, 1, -4]} rotation-y={Math.PI / 3} scale={[2, 12, 1]} />
        {/* magenta strip from behind-right */}
        <Lightformer form="rect" intensity={5} color="#e33bc4" position={[7, -1, -4]} rotation-y={-Math.PI / 3} scale={[2, 12, 1]} />
        {/* violet wash overhead */}
        <Lightformer form="circle" intensity={1.6} color="#6b4bff" position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={8} />
        {/* thin horizontal bands: give the chrome readable banded reflections */}
        <Lightformer form="rect" intensity={1.4} color="#c9d6ff" position={[0, 2.5, 7]} scale={[14, 0.25, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#8b7bff" position={[0, -1.5, 7]} scale={[14, 0.18, 1]} />
        <Lightformer form="rect" intensity={2.5} color="#40f0e0" position={[-5, 0, 3]} rotation-y={Math.PI / 2.4} scale={[0.4, 10, 1]} />
        <Lightformer form="rect" intensity={2.5} color="#ff5ad0" position={[5, 0, 3]} rotation-y={-Math.PI / 2.4} scale={[0.4, 10, 1]} />
        {/* faint warm ring low, for the coral-yellow kick */}
        <Lightformer form="ring" intensity={1.2} color="#ffb070" position={[3, -7, 4]} scale={4} />
      </Environment>
      <directionalLight color={l.key} intensity={l.keyIntensity} position={[-3, 4, 6]} />
      <directionalLight color={l.rimA} intensity={l.rimAIntensity} position={[-6, 2, -5]} />
      <directionalLight color={l.rimB} intensity={l.rimBIntensity} position={[6, -1, -5]} />
      <hemisphereLight args={[l.fill, '#000000', l.fillIntensity]} />
    </>
  )
}
