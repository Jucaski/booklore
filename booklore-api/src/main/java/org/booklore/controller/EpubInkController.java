package org.booklore.controller;

import org.booklore.config.security.annotation.CheckBookAccess;
import org.booklore.service.book.EpubInkService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/epub-ink")
@Tag(name = "EPUB Ink", description = "Endpoints for hand-written notes on EPUB books")
public class EpubInkController {

    private final EpubInkService epubInkService;

    @Operation(summary = "Get EPUB hand notes for a book", description = "Retrieve EPUB hand notes (JSON) for a specific book.")
    @ApiResponse(responseCode = "200", description = "Hand notes returned successfully")
    @ApiResponse(responseCode = "204", description = "No hand notes yet")
    @GetMapping("/book/{bookId}")
    @CheckBookAccess(bookIdParam = "bookId")
    public ResponseEntity<Map<String, String>> getInk(
            @Parameter(description = "ID of the book") @PathVariable Long bookId) {
        return epubInkService.getInk(bookId)
                .map(data -> ResponseEntity.ok(Map.of("data", data)))
                .orElse(ResponseEntity.noContent().build());
    }

    @Operation(summary = "Save EPUB hand notes for a book", description = "Save or update EPUB hand notes (JSON) for a specific book.")
    @ApiResponse(responseCode = "204", description = "Hand notes saved successfully")
    @PutMapping("/book/{bookId}")
    @CheckBookAccess(bookIdParam = "bookId")
    public ResponseEntity<Void> saveInk(
            @Parameter(description = "ID of the book") @PathVariable Long bookId,
            @RequestBody Map<String, String> body) {
        String data = body.get("data");
        if (data == null) return ResponseEntity.badRequest().build();
        epubInkService.saveInk(bookId, data);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Delete EPUB hand notes for a book", description = "Delete all EPUB hand notes for a specific book.")
    @ApiResponse(responseCode = "204", description = "Hand notes deleted successfully")
    @DeleteMapping("/book/{bookId}")
    @CheckBookAccess(bookIdParam = "bookId")
    public ResponseEntity<Void> deleteInk(
            @Parameter(description = "ID of the book") @PathVariable Long bookId) {
        epubInkService.deleteInk(bookId);
        return ResponseEntity.noContent().build();
    }
}
