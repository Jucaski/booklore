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
public class CompletedBookCalendarResponse {
    private Long bookId;
    private String bookTitle;
    private LocalDate finishedDate;
    private Long totalDurationSeconds;
}
