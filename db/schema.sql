PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS user (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  emailVerified INTEGER NOT NULL DEFAULT 0, image TEXT, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL,
  role TEXT NOT NULL DEFAULT 'STUDENT' CHECK(role IN ('ADMIN','TEACHER','STUDENT')),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1))
);
CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY, expiresAt DATETIME NOT NULL, token TEXT NOT NULL UNIQUE,
  createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL, ipAddress TEXT, userAgent TEXT,
  userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS sessions_user ON session(userId);
CREATE INDEX IF NOT EXISTS session_expires ON session(expiresAt);
CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY, accountId TEXT NOT NULL, providerId TEXT NOT NULL,
  userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  accessToken TEXT, refreshToken TEXT, idToken TEXT, accessTokenExpiresAt DATETIME, refreshTokenExpiresAt DATETIME,
  scope TEXT, password TEXT, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL
);
CREATE INDEX IF NOT EXISTS account_user ON account(userId);
CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY, identifier TEXT NOT NULL, value TEXT NOT NULL,
  expiresAt DATETIME NOT NULL, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL
);
CREATE TABLE IF NOT EXISTS course (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, teacherId TEXT NOT NULL REFERENCES user(id),
  title TEXT NOT NULL, category TEXT NOT NULL, summary TEXT NOT NULL, tone TEXT NOT NULL CHECK(tone IN ('blue','sage','gold')),
  published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)), blocked INTEGER NOT NULL DEFAULT 0 CHECK(blocked IN (0,1)),
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS course_teacher ON course(teacherId);
CREATE TABLE IF NOT EXISTS chapter (
  id TEXT PRIMARY KEY, courseId TEXT NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chapter_course ON chapter(courseId, position);
CREATE TABLE IF NOT EXISTS resource (
  id TEXT PRIMARY KEY, chapterId TEXT NOT NULL REFERENCES chapter(id) ON DELETE CASCADE,
  title TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('TEXT','PDF','VIDEO','YOUTUBE')),
  body TEXT NOT NULL DEFAULT '', storageKey TEXT UNIQUE, fileName TEXT, mime TEXT,
  position INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS resource_chapter ON resource(chapterId, position);
CREATE TABLE IF NOT EXISTS resource_chunk (
  id TEXT PRIMARY KEY,
  resourceId TEXT NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  courseId TEXT NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  chunkIndex INTEGER NOT NULL,
  page INTEGER,
  contentHash TEXT NOT NULL,
  content TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chunk_course ON resource_chunk(courseId, resourceId, chunkIndex);
CREATE TABLE IF NOT EXISTS enrollment (
  courseId TEXT NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  studentId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('PENDING','APPROVED','REJECTED')),
  requestedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decidedAt TEXT, PRIMARY KEY (courseId, studentId)
);
CREATE INDEX IF NOT EXISTS enrollment_student ON enrollment(studentId, status);
CREATE TABLE IF NOT EXISTS progress (
  studentId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  resourceId TEXT NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  completedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (studentId, resourceId)
);
CREATE INDEX IF NOT EXISTS progress_resource ON progress(resourceId);
CREATE TABLE IF NOT EXISTS message (
  id TEXT PRIMARY KEY, courseId TEXT NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  authorId TEXT NOT NULL REFERENCES user(id), body TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS message_course ON message(courseId, createdAt);
