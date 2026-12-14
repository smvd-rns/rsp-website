ALTER TABLE lms.quiz_questions DROP CONSTRAINT IF EXISTS quiz_questions_type_check;
ALTER TABLE lms.quiz_questions ADD CONSTRAINT quiz_questions_type_check CHECK (type IN ('mcq', 'mcq_multi', 'subjective'));
