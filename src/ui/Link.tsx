import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { go, pathOf, type Route } from '../flow/route'

/** A real link that changes screen without loading a page. */
export function Link({ to, ...rest }: { to: Partial<Route> & { screen: Route['screen'] } } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const click = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault()
    go(to)
  }
  return <a href={pathOf(to) + location.search} draggable={false} onClick={click} {...rest} />
}
