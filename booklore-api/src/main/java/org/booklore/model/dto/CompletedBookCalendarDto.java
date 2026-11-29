package org.booklore.model.dto;

import java.time.LocalDate;

public interface CompletedBookCalendarDto {
    LocalDate getFinishedDate();
    Long getBookId();
    String getBookTitle();
    Long getTotalDurationSeconds();
}
