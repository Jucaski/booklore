-- Page-based reading progress for physical books (tracked manually with the reading timer)
ALTER TABLE user_book_progress
    ADD COLUMN physical_progress INT NULL;

ALTER TABLE user_book_progress
    ADD COLUMN physical_progress_percent FLOAT NULL;

-- Sessions of physical books have no file format
ALTER TABLE reading_sessions
    MODIFY COLUMN book_type VARCHAR(10) NULL;
