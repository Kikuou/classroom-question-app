import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  password: text("password").notNull(),
  isVisible: boolean("is_visible").default(true).notNull(),
  questionsOpen: boolean("questions_open").default(true).notNull(),
  // ── 年度・アーカイブ（後から追加した列。既存行は ensureSchema で補完）
  academicYear: integer("academic_year"), // 西暦の年度（例: 2026 = 令和8年度）
  isArchived: boolean("is_archived").default(false).notNull(),
  archivedAt: timestamp("archived_at"),
  copiedFromId: integer("copied_from_id"), // 年度コピー元の授業ID（記録用）
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id")
    .notNull()
    .references(() => courses.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  isOpen: boolean("is_open").default(true).notNull(),
  discussionOpen: boolean("discussion_open").default(true).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  isDeleted: boolean("is_deleted").default(false).notNull(),
  promptDescription: text("prompt_description"),
  isVisible: boolean("is_visible").default(true).notNull(),
  publishAt: timestamp("publish_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id")
    .references(() => courses.id, { onDelete: "cascade" }),
  sessionId: integer("session_id")
    .references(() => sessions.id, { onDelete: "set null" }),
  content: text("content").notNull(),
  authorName: text("author_name"),
  clientId: text("client_id").notNull(),
  status: text("status").default("pending").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  isDeleted: boolean("is_deleted").default(false).notNull(),
  isHighlighted: boolean("is_highlighted").default(false).notNull(), // 「いま回答中」ピン留め
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const replies = pgTable("replies", {
  id: serial("id").primaryKey(),
  questionId: integer("question_id")
    .notNull()
    .references(() => questions.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const likes = pgTable(
  "likes",
  {
    id: serial("id").primaryKey(),
    questionId: integer("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    sessionId: integer("session_id")
      .references(() => sessions.id, { onDelete: "set null" }),
    clientId: text("client_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    uniqueLike: unique().on(t.questionId, t.clientId),
  })
);

export const prompts = pgTable("prompts", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  isResultsVisible: boolean("is_results_visible").default(false).notNull(),
  isDeleted: boolean("is_deleted").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const promptResponses = pgTable(
  "prompt_responses",
  {
    id: serial("id").primaryKey(),
    promptId: integer("prompt_id")
      .notNull()
      .references(() => prompts.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    answer: text("answer").notNull(),
    groupLabel: text("group_label"), // 班名（任意）
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    uniqueResponse: unique().on(t.promptId, t.clientId),
  })
);

export type Course = typeof courses.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Question = typeof questions.$inferSelect;
export type Reply = typeof replies.$inferSelect;
export type Like = typeof likes.$inferSelect;
export type Prompt = typeof prompts.$inferSelect;
export type PromptResponse = typeof promptResponses.$inferSelect;
