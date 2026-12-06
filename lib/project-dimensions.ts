import type { ProjectStage } from '@/content/platform/projects'

/**
 * The five dimensions an engineering project passes through on its way from an idea to the real
 * world. The Projects hero shows the featured project through all five, and highlights the one
 * its recorded stage belongs to.
 */
export const DIMENSIONS = ['idea', 'design', 'prototype', 'analysis', 'reality'] as const
export type Dimension = (typeof DIMENSIONS)[number]

/**
 * Where each recorded stage sits among the dimensions. The seven stages keep their own names on
 * every page (the hero shows the exact one too); the journey only groups them: research is part of
 * shaping the idea, development is design, testing is analysis, and a project that is ready for
 * competition or completed has become reality.
 */
export const STAGE_DIMENSION = {
  idea: 'idea',
  research: 'idea',
  development: 'design',
  prototype: 'prototype',
  testing: 'analysis',
  'competition-ready': 'reality',
  completed: 'reality',
} as const satisfies Record<ProjectStage, Dimension>

export type DimensionState = 'done' | 'current' | 'ahead'

/** A project's place on the journey: its dimension, its position (1 to 5) and each step's state. */
export function journeyOf(stage: ProjectStage): { current: Dimension; step: number; states: DimensionState[] } {
  const current = STAGE_DIMENSION[stage]
  const at = DIMENSIONS.indexOf(current)
  return {
    current,
    step: at + 1,
    states: DIMENSIONS.map((_, i) => (i < at ? 'done' : i === at ? 'current' : 'ahead')),
  }
}
