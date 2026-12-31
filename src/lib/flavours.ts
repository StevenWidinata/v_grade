/** One flat page colour per semester, all light enough for navy text. After the eighth they go round again. */
const SEMESTERS = ['#ffd12e', '#54d9ee', '#5fe0a0', '#ff9f7d', '#c9b5ff', '#c3e54b', '#8fc2ff', '#f7b77a']

/** The mix of every semester. */
export const MIXED = '#ff9ccb'

export const flavourOf = (semester: number) => SEMESTERS[(semester - 1) % SEMESTERS.length]
