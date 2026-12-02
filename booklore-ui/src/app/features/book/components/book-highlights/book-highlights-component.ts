import {Component, DestroyRef, inject, Input, OnChanges, SimpleChanges} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Button} from 'primeng/button';
import {ConfirmDialog} from 'primeng/confirmdialog';
import {ProgressSpinner} from 'primeng/progressspinner';
import {Tooltip} from 'primeng/tooltip';
import {ConfirmationService, MessageService} from 'primeng/api';
import {TranslocoDirective, TranslocoService} from '@jsverse/transloco';
import {Annotation, AnnotationService} from '../../../../shared/service/annotation.service';

@Component({
  selector: 'app-book-highlights-component',
  standalone: true,
  imports: [
    Button,
    ConfirmDialog,
    ProgressSpinner,
    Tooltip,
    TranslocoDirective
  ],
  templateUrl: './book-highlights-component.html',
  styleUrl: './book-highlights-component.scss'
})
export class BookHighlightsComponent implements OnChanges {
  @Input() bookId!: number;

  private annotationService = inject(AnnotationService);
  private confirmationService = inject(ConfirmationService);
  private messageService = inject(MessageService);
  private destroyRef = inject(DestroyRef);
  private readonly t = inject(TranslocoService);

  private static readonly DEFAULT_COLOR = '#FACC15';

  highlights: Annotation[] = [];
  loading = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['bookId'] && changes['bookId'].currentValue) {
      this.loadHighlights();
    }
  }

  loadHighlights(): void {
    if (!this.bookId) return;

    this.loading = true;
    this.annotationService.getAnnotationsForBook(this.bookId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (highlights) => {
          this.highlights = highlights
            .filter(h => !!h.text?.trim())
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          this.loading = false;
        },
        error: (error) => {
          console.error('Failed to load highlights:', error);
          this.loading = false;
          this.messageService.add({
            severity: 'error',
            summary: this.t.translate('common.error'),
            detail: this.t.translate('book.highlights.toast.loadFailedDetail')
          });
        }
      });
  }

  deleteHighlight(highlight: Annotation): void {
    this.confirmationService.confirm({
      key: 'deleteHighlight',
      message: this.t.translate('book.highlights.confirm.deleteMessage'),
      header: this.t.translate('book.highlights.confirm.deleteHeader'),
      icon: 'pi pi-exclamation-triangle',
      acceptIcon: 'pi pi-trash',
      rejectIcon: 'pi pi-times',
      acceptButtonStyleClass: 'p-button-outlined p-button-danger',
      rejectButtonStyleClass: 'p-button-outlined p-button-info',
      accept: () => this.performDelete(highlight.id)
    });
  }

  private performDelete(highlightId: number): void {
    this.annotationService.deleteAnnotation(highlightId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.highlights = this.highlights.filter(h => h.id !== highlightId);
          this.messageService.add({
            severity: 'success',
            summary: this.t.translate('common.success'),
            detail: this.t.translate('book.highlights.toast.deleteSuccessDetail')
          });
        },
        error: (error) => {
          console.error('Failed to delete highlight:', error);
          this.messageService.add({
            severity: 'error',
            summary: this.t.translate('common.error'),
            detail: this.t.translate('book.highlights.toast.deleteFailedDetail')
          });
        }
      });
  }

  getColor(highlight: Annotation): string {
    return highlight.color || BookHighlightsComponent.DEFAULT_COLOR;
  }

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString(this.t.getActiveLang() || 'en', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}
