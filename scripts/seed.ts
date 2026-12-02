if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config()
}

import bcrypt from 'bcryptjs'
import { ObjectId } from 'mongodb'

import { Database, openDatabase } from 'database/db'
import { Question } from 'models/questiontypes'
import Quiz from 'models/quiz'
import User, { UserRole } from 'models/user'

/** Password shared by every seeded user. */
export const SEED_PASSWORD = 'password'

// bcrypt normally salts randomly; a fixed salt keeps the stored hash identical across runs.
const FIXED_SALT = '$2b$10$quizappseedsaltquizapp'

// Far enough out that seeded quizzes never expire during development.
const OPEN_EXPIRATION = '2099-12-31T23:59:59.000Z'
const EXPIRED_EXPIRATION = '2025-01-01T00:00:00.000Z'

const USERS_CREATED_AT = Date.parse('2026-01-01T00:00:00.000Z')
const QUIZZES_CREATED_AT = Date.parse('2026-02-01T00:00:00.000Z')
const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

const QUIZ_COUNT = 20
const QUESTION_COUNTS = [10, 20, 30]

/**
 * Builds an ObjectId whose embedded timestamp matches `time`.
 *
 * The API pages quizzes "newest first" by `_id`, so ids have to sort the same
 * way as the `date` field for seeded data to look realistic.
 */
function idAt(time: number): ObjectId {
  return ObjectId.createFromTime(Math.floor(time / 1000))
}

function seedUser(
  index: number,
  username: string,
  role: UserRole
): User & { _id: ObjectId } {
  const time = USERS_CREATED_AT + index * MINUTE
  return {
    _id: idAt(time),
    date: new Date(time).toISOString(),
    username,
    email: `${username}@example.com`,
    password: bcrypt.hashSync(SEED_PASSWORD, FIXED_SALT),
    role,
  }
}

/**
 * The seeded users. `teacher1` owns every seeded quiz, `teacher2` owns none.
 */
export const seedUsers = {
  teacher1: seedUser(0, 'teacher1', 'teacher'),
  teacher2: seedUser(1, 'teacher2', 'teacher'),
  student1: seedUser(2, 'student1', 'student'),
  student2: seedUser(3, 'student2', 'student'),
  student3: seedUser(4, 'student3', 'student'),
  student4: seedUser(5, 'student4', 'student'),
}

/**
 * Builds one arithmetic question. Operands come from the quiz and question
 * index so every run produces the same text and answers.
 */
function buildQuestion(
  quizIndex: number,
  questionIndex: number,
  type: Question['type']
): Question {
  const a = ((quizIndex * 7 + questionIndex * 3) % 20) + 1
  const b = ((quizIndex * 3 + questionIndex * 5) % 15) + 1
  const sum = a + b
  const text = `Q${questionIndex + 1}: What is ${a} + ${b}?`

  if (type === 'FillIn') {
    return { type, text, correctAnswer: String(sum) }
  }

  // 2 to 5 choices, with the correct one rotating position.
  const choiceCount = (questionIndex % 4) + 2
  const correctAnswer = (quizIndex + questionIndex) % choiceCount
  const answers = Array.from({ length: choiceCount }, (_, i) => ({
    text: String(sum + i - correctAnswer),
  }))
  return { type, text, correctAnswer, answers }
}

/**
 * Picks a question type. Quizzes cycle through four layouts: alternating,
 * all multiple choice, all fill-in, and every third question fill-in.
 */
function questionType(
  quizIndex: number,
  questionIndex: number
): Question['type'] {
  switch (quizIndex % 4) {
    case 0:
      return questionIndex % 2 === 0 ? 'MultipleChoice' : 'FillIn'
    case 1:
      return 'MultipleChoice'
    case 2:
      return 'FillIn'
    default:
      return questionIndex % 3 === 2 ? 'FillIn' : 'MultipleChoice'
  }
}

function seedQuiz(quizIndex: number): Quiz & { _id: ObjectId } {
  const time = QUIZZES_CREATED_AT + quizIndex * DAY
  const questionCount = QUESTION_COUNTS[quizIndex % QUESTION_COUNTS.length]
  // Every fifth quiz is private and restricted to the first two students.
  const isPublic = quizIndex % 5 !== 4
  // The last two quizzes are expired so the UI's expired state has data.
  const isExpired = quizIndex >= QUIZ_COUNT - 2

  return {
    _id: idAt(time),
    date: new Date(time).toISOString(),
    user: seedUsers.teacher1._id,
    title: `Arithmetic Quiz ${quizIndex + 1}`,
    expiration: isExpired ? EXPIRED_EXPIRATION : OPEN_EXPIRATION,
    isPublic,
    questions: Array.from({ length: questionCount }, (_, q) =>
      buildQuestion(quizIndex, q, questionType(quizIndex, q))
    ),
    allowedUsers: isPublic
      ? []
      : [seedUsers.student1._id, seedUsers.student2._id],
    showCorrectAnswers: true,
    allowMultipleResponses: false,
    publishResults: quizIndex % 2 === 0,
  }
}

/** The seeded quizzes, all owned by `teacher1`. */
export const seedQuizzes = Array.from({ length: QUIZ_COUNT }, (_, i) =>
  seedQuiz(i)
)

/**
 * Wipes all users, quizzes and results, then writes the seed data. Documents
 * are cleared rather than the collections dropped so the indexes
 * {@link openDatabase} created stay in place.
 */
export async function seed(database: Database): Promise<void> {
  await Promise.all([
    database.users.deleteMany({}),
    database.quizzes.deleteMany({}),
    database.results.deleteMany({}),
  ])

  await database.users.insertMany(Object.values(seedUsers))
  await database.quizzes.insertMany(seedQuizzes)
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed with NODE_ENV=production')
  }
  const url = process.env.DB_URL
  if (!url) {
    throw new Error('DB_URL is not set')
  }

  const database = await openDatabase({ url })
  try {
    await seed(database)
    console.log(
      `Seeded ${Object.keys(seedUsers).length} users and ${seedQuizzes.length} quizzes (password: "${SEED_PASSWORD}")`
    )
  } finally {
    await database.client.close()
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
