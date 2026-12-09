import { describe, expect, test } from 'vitest'
import { readRowsOrEmpty } from '@/lib/read'

describe('readRowsOrEmpty', () => {
  test('devuelve las filas cuando la lectura funciona', () => {
    expect(readRowsOrEmpty({ data: [1, 2], error: null })).toEqual([1, 2])
    expect(readRowsOrEmpty({ data: null, error: null })).toEqual([])
  })
  test('una lectura fallida degrada a lista vacía sin lanzar', () => {
    expect(readRowsOrEmpty({ data: null, error: { message: 'boom' } })).toEqual([])
  })
})
