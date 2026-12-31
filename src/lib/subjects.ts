import { isCustom } from './courses'
import type { Course } from './types'

/** One colour per course-code prefix. ink is the text colour that passes 4.5:1 on it. */
const SUBJECTS: Record<string, { name: string; fill: string; ink: string }> = {
  COMP: { name: 'Computer science', fill: '#1d63d8', ink: '#ffffff' },
  MATH: { name: 'Mathematics', fill: '#d92b40', ink: '#ffffff' },
  CHAR: { name: 'Character building', fill: '#c92480', ink: '#ffffff' },
  STAT: { name: 'Statistics', fill: '#7440c9', ink: '#ffffff' },
  LANG: { name: 'Language', fill: '#ffc02e', ink: '#14195c' },
  ENPR: { name: 'Entrepreneurship', fill: '#ff8a2b', ink: '#14195c' },
  CPEN: { name: 'Computer engineering', fill: '#0b7a8a', ink: '#ffffff' },
  SCIE: { name: 'Science', fill: '#b9dc33', ink: '#14195c' },
}
const OTHER = { name: 'Other', fill: '#4b5b54', ink: '#ffffff' }

export const SUBJECT_CHOICES = [...Object.entries(SUBJECTS).map(([code, s]) => ({ code, ...s })), { code: null, ...OTHER }]

export function subjectOf(course: Course) {
  const code = isCustom(course) ? course.subject : course.code.slice(0, 4)
  return (code && SUBJECTS[code]) || OTHER
}
