-- Hand-written notes (stylus ink) on EPUB books, from the BookLore app.
-- One row per user and book; `data` is the app's JSON list of ink items, each
-- anchored to the text by a CFI, so it is independent of screen size.
CREATE TABLE IF NOT EXISTS epub_ink
(
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT   NOT NULL,
    book_id    BIGINT   NOT NULL,
    data       LONGTEXT NOT NULL,
    version    BIGINT   NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    UNIQUE (user_id, book_id)
);

CREATE INDEX IF NOT EXISTS idx_epub_ink_user_id ON epub_ink (user_id);
CREATE INDEX IF NOT EXISTS idx_epub_ink_book_id ON epub_ink (book_id);

ALTER TABLE epub_ink
    ADD CONSTRAINT fk_epub_ink_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;

ALTER TABLE epub_ink
    ADD CONSTRAINT fk_epub_ink_book
        FOREIGN KEY (book_id) REFERENCES book (id) ON DELETE CASCADE;
