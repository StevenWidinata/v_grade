export type Component = {
  id: string
  kind: string
  label: string
  /** Percent of the course total, 0 to 100. */
  weight: number
}

export type Course = {
  code: string
  name: string
  scu: number
  components: Component[]
}

/** A course someone added on the site. Its subject only sets its colour. */
export type CustomCourse = Course & { semester: number; subject: string | null }

export type Semester = { number: number; courses: Course[] }

/** Component id to score. A missing id means the score is not out yet. */
export type Scores = Record<string, number>
