import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PROJECT_STAGES } from '@/content/platform/projects'
import { DIMENSIONS, STAGE_DIMENSION, journeyOf } from '@/lib/project-dimensions'

describe('the engineering journey of a project', () => {
  it('places every recorded stage in exactly one dimension, in the same order as the stages', () => {
    const order = PROJECT_STAGES.map((s) => DIMENSIONS.indexOf(STAGE_DIMENSION[s]))
    assert.ok(order.every((i) => i >= 0))
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'a later stage never sits in an earlier dimension')
    assert.deepEqual(new Set(order.map((i) => DIMENSIONS[i])), new Set(DIMENSIONS), 'every dimension can be reached')
  })

  it('groups the stages as the hero describes them', () => {
    assert.deepEqual(STAGE_DIMENSION, {
      idea: 'idea',
      research: 'idea',
      development: 'design',
      prototype: 'prototype',
      testing: 'analysis',
      'competition-ready': 'reality',
      completed: 'reality',
    })
  })

  it('marks the steps behind the current one done and the steps after it ahead', () => {
    assert.deepEqual(journeyOf('testing'), {
      current: 'analysis',
      step: 4,
      states: ['done', 'done', 'done', 'current', 'ahead'],
    })
    assert.deepEqual(journeyOf('idea').states, ['current', 'ahead', 'ahead', 'ahead', 'ahead'])
    assert.deepEqual(journeyOf('completed').states, ['done', 'done', 'done', 'done', 'current'])
  })
})
