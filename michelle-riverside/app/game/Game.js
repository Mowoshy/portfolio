'use client'
import { useEffect } from 'react'

// Starts the riverside scene and fishing once the landing markup is on the page.
export default function Game() {
  useEffect(() => { import('./river.js'); import('./nav.js'); import('./music.js') }, [])
  return null
}
