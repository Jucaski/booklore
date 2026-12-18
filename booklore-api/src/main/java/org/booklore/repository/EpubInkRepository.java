package org.booklore.repository;

import org.booklore.model.entity.EpubInkEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface EpubInkRepository extends JpaRepository<EpubInkEntity, Long> {

    Optional<EpubInkEntity> findByBookIdAndUserId(Long bookId, Long userId);

    void deleteByBookIdAndUserId(Long bookId, Long userId);
}
