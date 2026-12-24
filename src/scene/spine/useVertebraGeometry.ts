import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import vertebraUrl from '../../../assets/vertebra.glb?url'

/** Loads the generated vertebra and renames its colour attribute to aBone. */
export function useVertebraGeometry() {
  const gltf = useGLTF(vertebraUrl)
  return useMemo(() => {
    let src: THREE.BufferGeometry | null = null
    gltf.scene.traverse((o) => {
      if (!src && (o as THREE.Mesh).isMesh) src = (o as THREE.Mesh).geometry
    })
    if (!src) throw new Error('vertebra.glb has no mesh')
    const g = (src as THREE.BufferGeometry).clone()
    const col = g.getAttribute('color')
    if (col) {
      g.setAttribute('aBone', col)
      g.deleteAttribute('color')
    }
    g.computeBoundingSphere()
    return g
  }, [gltf])
}
useGLTF.preload(vertebraUrl)
