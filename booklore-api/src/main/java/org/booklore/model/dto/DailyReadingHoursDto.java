package org.booklore.model.dto;

import java.time.LocalDate;

public interface DailyReadingHoursDto {
    LocalDate getDate();
    Long getBookId();
    String getBookTitle();
    Long getDurationSeconds();
}
