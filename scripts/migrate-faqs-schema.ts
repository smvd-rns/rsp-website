import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

const sql = `
ALTER TABLE prod.faqs
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source_date date,
  ADD COLUMN IF NOT EXISTS source_file text,
  ADD COLUMN IF NOT EXISTS source_drive_id text,
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS like_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS embedding real[],
  ADD COLUMN IF NOT EXISTS auto_categorized_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'prod' AND table_name = 'faqs' AND column_name = 'search_vector'
  ) THEN
    ALTER TABLE prod.faqs
      ADD COLUMN search_vector tsvector
      GENERATED ALWAYS AS (
        to_tsvector(
          'english',
          coalesce(question, '') || ' ' || coalesce(answer, '') || ' ' || coalesce(source_file, '')
        )
      ) STORED;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_faqs_tags ON prod.faqs USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_faqs_search_vector ON prod.faqs USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_faqs_source_drive_id ON prod.faqs (source_drive_id);
CREATE INDEX IF NOT EXISTS idx_faqs_published_order ON prod.faqs (is_published, order_ind, id);

CREATE TABLE IF NOT EXISTS prod.faq_likes (
  id bigserial PRIMARY KEY,
  faq_id integer NOT NULL REFERENCES prod.faqs(id) ON DELETE CASCADE,
  voter_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (faq_id, voter_key)
);

CREATE INDEX IF NOT EXISTS idx_faq_likes_faq_id ON prod.faq_likes (faq_id);

CREATE TABLE IF NOT EXISTS prod.faq_bookmarks (
  id bigserial PRIMARY KEY,
  faq_id integer NOT NULL REFERENCES prod.faqs(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (faq_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_faq_bookmarks_user_id ON prod.faq_bookmarks (user_id);

CREATE TABLE IF NOT EXISTS prod.faq_category_links (
  faq_id integer NOT NULL REFERENCES prod.faqs(id) ON DELETE CASCADE,
  category_id integer NOT NULL REFERENCES prod.faq_categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (faq_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_faq_category_links_category_id ON prod.faq_category_links (category_id);

INSERT INTO prod.faq_category_links (faq_id, category_id)
SELECT id, category_id
FROM prod.faqs
WHERE category_id IS NOT NULL
ON CONFLICT DO NOTHING;
`;

try {
  await pool.query(sql);
  console.log("FAQ schema migration completed successfully.");
} finally {
  await pool.end();
}
