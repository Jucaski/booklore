package org.booklore.service.book;

import org.booklore.config.security.service.AuthenticationService;
import org.booklore.model.entity.BookEntity;
import org.booklore.model.entity.BookLoreUserEntity;
import org.booklore.model.entity.EpubInkEntity;
import org.booklore.repository.BookRepository;
import org.booklore.repository.EpubInkRepository;
import org.booklore.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class EpubInkService {

    private final EpubInkRepository epubInkRepository;
    private final BookRepository bookRepository;
    private final UserRepository userRepository;
    private final AuthenticationService authenticationService;

    @Transactional(readOnly = true)
    public Optional<String> getInk(Long bookId) {
        Long userId = getCurrentUserId();
        return epubInkRepository.findByBookIdAndUserId(bookId, userId)
                .map(EpubInkEntity::getData);
    }

    @Transactional
    public void saveInk(Long bookId, String data) {
        Long userId = getCurrentUserId();
        Optional<EpubInkEntity> existing = epubInkRepository.findByBookIdAndUserId(bookId, userId);

        if (existing.isPresent()) {
            EpubInkEntity entity = existing.get();
            entity.setData(data);
            epubInkRepository.save(entity);
            log.info("Updated EPUB hand notes for book {} by user {}", bookId, userId);
        } else {
            EpubInkEntity entity = EpubInkEntity.builder()
                    .book(findBook(bookId))
                    .user(findUser(userId))
                    .data(data)
                    .build();
            epubInkRepository.save(entity);
            log.info("Created EPUB hand notes for book {} by user {}", bookId, userId);
        }
    }

    @Transactional
    public void deleteInk(Long bookId) {
        Long userId = getCurrentUserId();
        epubInkRepository.deleteByBookIdAndUserId(bookId, userId);
        log.info("Deleted EPUB hand notes for book {} by user {}", bookId, userId);
    }

    private Long getCurrentUserId() {
        return authenticationService.getAuthenticatedUser().getId();
    }

    private BookEntity findBook(Long bookId) {
        return bookRepository.findById(bookId)
                .orElseThrow(() -> new EntityNotFoundException("Book not found: " + bookId));
    }

    private BookLoreUserEntity findUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new EntityNotFoundException("User not found: " + userId));
    }
}
