import {Component, inject} from '@angular/core';
import {AsyncPipe} from '@angular/common';
import {TranslocoDirective} from '@jsverse/transloco';
import {interval, map, of, startWith} from 'rxjs';
import {catchError} from 'rxjs/operators';
import {PhysicalReadingTimerService} from '../../../../shared/service/physical-reading-timer.service';
import {BookService} from '../../service/book.service';
import {BookDialogHelperService} from '../book-browser/book-dialog-helper.service';

/** Floating pill shown anywhere in the app while a physical book is being timed. */
@Component({
  selector: 'app-physical-reading-indicator',
  standalone: true,
  imports: [AsyncPipe, TranslocoDirective],
  template: `
    @if (session$ | async; as session) {
      <button type="button" class="physical-reading-indicator" [class.paused]="!session.runningSince"
              *transloco="let t; prefix: 'book.physicalReading'"
              [attr.aria-label]="t('indicatorLabel', {title: session.bookTitle})"
              (click)="open(session.bookId)">
        <i class="pi" [class.pi-stopwatch]="session.runningSince" [class.pi-pause]="!session.runningSince"></i>
        <span class="time">{{ clock$ | async }}</span>
        <span class="title">{{ session.bookTitle }}</span>
      </button>
    }
  `,
  styles: [`
    .physical-reading-indicator {
      position: fixed;
      right: 1.25rem;
      bottom: 1.25rem;
      z-index: 1000;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      max-width: 320px;
      padding: 0.5rem 0.9rem;
      border: 1px solid var(--border-color);
      border-radius: 999px;
      background: var(--card-background);
      color: var(--text-color);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
      cursor: pointer;
      font: inherit;

      .pi {
        color: var(--p-green-500, #22c55e);
      }

      &.paused .pi {
        color: var(--p-amber-500, #f59e0b);
      }

      .time {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      .title {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--text-secondary-color);
        font-size: 0.85rem;
      }
    }
  `]
})
export class PhysicalReadingIndicatorComponent {
  private readonly timer = inject(PhysicalReadingTimerService);
  private readonly bookService = inject(BookService);
  private readonly dialogHelper = inject(BookDialogHelperService);

  readonly session$ = this.timer.session$;
  readonly clock$ = interval(1000).pipe(
    startWith(0),
    map(() => PhysicalReadingTimerService.formatClock(this.timer.elapsedMs()))
  );

  open(bookId: number): void {
    const fromState = this.bookService.getBookByIdFromState(bookId);
    const book$ = fromState ? of(fromState) : this.bookService.getBookByIdFromAPI(bookId, false).pipe(catchError(() => of(null)));
    book$.subscribe(book => {
      if (book) {
        this.dialogHelper.openPhysicalReadingDialog(book, 'timer');
      } else {
        // The book is gone: drop the orphaned timer.
        this.timer.discard();
      }
    });
  }
}
