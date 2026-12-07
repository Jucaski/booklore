package org.booklore.model.dto.progress;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Page-based progress of a physical book. The percentage is derived from the book's page count when known.
 */
@Builder
@Data
@AllArgsConstructor
@NoArgsConstructor
public class PhysicalProgress {
    @NotNull
    @Min(0)
    Integer page;
    Float percentage;
}
