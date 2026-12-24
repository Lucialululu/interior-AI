import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { config } from '../scene.config'

const _white = new THREE.Color('#ffffff')
/** Blend an env light colour toward white by lights.envNeutral. */
function tint(hex: string) {
  return '#' + new THREE.Color(hex).lerp(_white, config.lights.envNeutral).getHexString()
}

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
        <Lightformer form="rect" intensity={2.2} color={tint("#9fb4ff")} position={[-4, 5, 6]} rotation-y={-0.6} scale={[6, 1.2, 1]} />
        {/* teal strip from behind-left */}
        <Lightformer form="rect" intensity={3.2} color={tint("#1fd3c6")} position={[-7, 1, -4]} rotation-y={Math.PI / 3} scale={[2, 12, 1]} />
        {/* magenta strip from behind-right */}
        <Lightformer form="rect" intensity={5} color={tint("#e33bc4")} position={[7, -1, -4]} rotation-y={-Math.PI / 3} scale={[2, 12, 1]} />
        {/* violet wash overhead */}
        <Lightformer form="circle" intensity={1.6} color={tint("#6b4bff")} position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={8} />
        <Lightformer form="rect" intensity={1.4} color={tint("#40f0e0")} position={[-5, 0, 3]} rotation-y={Math.PI / 2.4} scale={[0.4, 10, 1]} />
        <Lightformer form="rect" intensity={2.5} color={tint("#ff5ad0")} position={[5, 0, 3]} rotation-y={-Math.PI / 2.4} scale={[0.4, 10, 1]} />
        {/* faint warm ring low, for the coral-yellow kick */}
        <Lightformer form="rect" intensity={0.4} color={tint("#ff9a70")} position={[2, -8, 3]} rotation-x={-Math.PI / 2} scale={[6, 3, 1]} />
        {/* violet bounce from the front-right, so bodies read pink/violet rather than teal */}
        <Lightformer form="rect" intensity={2.4} color={tint("#9a4dff")} position={[6, 1, 6]} rotation-y={-Math.PI / 4} scale={[0.8, 14, 1]} />
      </Environment>
      <directionalLight color={l.key} intensity={l.keyIntensity} position={[-3, 4, 6]} />
      <directionalLight color={l.rimA} intensity={l.rimAIntensity} position={[-6, 2, -5]} />
      <directionalLight color={l.rimB} intensity={l.rimBIntensity} position={[6, -1, -5]} />
      <hemisphereLight args={[l.fill, '#000000', l.fillIntensity]} />
    </>
  )
}
