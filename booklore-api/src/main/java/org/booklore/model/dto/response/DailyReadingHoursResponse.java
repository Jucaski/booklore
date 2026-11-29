package org.booklore.model.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DailyReadingHoursResponse {
    private LocalDate date;
    private Long bookId;
    private String bookTitle;
    private Long durationSeconds;
}
