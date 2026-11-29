import {Component, inject, Input, OnDestroy, OnInit} from '@angular/core';
import {CommonModule} from '@angular/common';
import {Tooltip} from 'primeng/tooltip';
import {of, Subject} from 'rxjs';
import {catchError, takeUntil} from 'rxjs/operators';
import {
  CompletedBookCalendarResponse,
  UserStatsService
} from '../../../../../settings/user-management/user-stats.service';
import {UrlHelperService} from '../../../../../../shared/service/url-helper.service';
import {TranslocoDirective, TranslocoService} from '@jsverse/transloco';

interface MonthRow {
  monthIndex: number;
  label: string;
  books: CompletedBookCalendarResponse[];
  readingTime: string;
  isFuture: boolean;
}

@Component({
  selector: 'app-completed-books-by-month-chart',
  standalone: true,
  imports: [CommonModule, Tooltip, TranslocoDirective],
  templateUrl: './completed-books-by-month-chart.component.html',
  styleUrls: ['./completed-books-by-month-chart.component.scss']
})
export class CompletedBooksByMonthChartComponent implements OnInit, OnDestroy {
  @Input() initialYear: number = new Date().getFullYear();

  private readonly userStatsService = inject(UserStatsService);
  private readonly urlHelperService = inject(UrlHelperService);
  private readonly t = inject(TranslocoService);
  private readonly destroy$ = new Subject<void>();
  private readonly booksByYear = new Map<number, CompletedBookCalendarResponse[]>();

  public currentYear = new Date().getFullYear();
  public rows: MonthRow[] = [];
  public yearFinished = 0;
  public bestMonthLabel = '-';
  public monthlyAverage = '0';
  public loading = true;

  ngOnInit(): void {
    this.currentYear = this.initialYear;
    this.loadYear(this.currentYear);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public changeYear(delta: number): void {
    this.currentYear += delta;
    if (this.booksByYear.has(this.currentYear)) {
      this.loading = false;
      this.rebuildRows();
    } else {
      this.loadYear(this.currentYear);
    }
  }

  public coverUrl(bookId: number): string {
    return this.urlHelperService.getDirectThumbnailUrl(bookId);
  }

  public bookTooltip(book: CompletedBookCalendarResponse): string {
    return this.t.translate('statsUser.completedBooksByMonth.bookTooltip', {
      title: book.bookTitle || this.t.translate('statsUser.completedBooksByMonth.unknownBook'),
      date: book.finishedDate?.substring(0, 10) ?? '',
      time: this.formatDuration(book.totalDurationSeconds ?? 0)
    });
  }

  private loadYear(year: number): void {
    this.loading = true;
    this.userStatsService.getCompletedBooksForCalendar(year)
      .pipe(
        takeUntil(this.destroy$),
        catchError((error) => {
          console.error('Error loading completed books by month:', error);
          return of([]);
        })
      )
      .subscribe(data => {
        this.booksByYear.set(year, data);
        if (this.currentYear === year) {
          this.loading = false;
          this.rebuildRows();
        }
      });
  }

  private rebuildRows(): void {
    const year = this.currentYear;
    const allBooks = this.booksByYear.get(year) ?? [];
    const byMonth: CompletedBookCalendarResponse[][] = Array.from({length: 12}, () => []);

    for (const book of allBooks) {
      const month = Number(book.finishedDate?.substring(5, 7));
      if (month >= 1 && month <= 12) {
        byMonth[month - 1].push(book);
      }
    }

    const now = new Date();
    this.rows = byMonth.map((books, monthIndex) => {
      books.sort((a, b) => (a.finishedDate ?? '').localeCompare(b.finishedDate ?? ''));
      return {
        monthIndex,
        label: new Date(year, monthIndex, 1).toLocaleDateString(undefined, {month: 'long'}),
        books,
        readingTime: books.length
          ? this.formatDuration(books.reduce((sum, b) => sum + (b.totalDurationSeconds ?? 0), 0))
          : '-',
        isFuture: year > now.getFullYear() || (year === now.getFullYear() && monthIndex > now.getMonth())
      };
    });

    this.yearFinished = allBooks.length;

    const best = this.rows.reduce((max, row) => row.books.length > max.books.length ? row : max, this.rows[0]);
    this.bestMonthLabel = best && best.books.length > 0 ? `${best.label} (${best.books.length})` : '-';

    const elapsedMonths = year < now.getFullYear() ? 12 : year === now.getFullYear() ? now.getMonth() + 1 : 0;
    this.monthlyAverage = elapsedMonths > 0 ? (allBooks.length / elapsedMonths).toFixed(1) : '0';
  }

  private formatDuration(seconds: number): string {
    const totalMinutes = Math.round(seconds / 60);
    if (totalMinutes < 1) return this.t.translate('statsUser.completedBooksByMonth.lessThanMinute');
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  }
}
